package app.yaqeen.islamic

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity(), SensorEventListener {

    companion object {
        private const val START_URL = "https://yaqeen-44xu.onrender.com/?source=pwa"
        private const val CHANNEL_ID = "yaqeen_prayer_alerts"
    }

    private lateinit var webView: WebView
    private var splashOverlay: android.widget.FrameLayout? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    @Volatile
    private var webAdhanActive: Boolean = false
    @Volatile
    private var isDownloadingUpdate: Boolean = false
    private var lastVolumeSilenceAtMs: Long = 0L

    private var sensorManager: SensorManager? = null
    private var rotationSensor: Sensor? = null
    private var compassListening = false
    private var compassDeclinationDeg = 0f
    private var lastCompassPushMs = 0L
    private val rotationMatrix = FloatArray(9)
    private val orientationAngles = FloatArray(3)

    private val nativeAdhanStateListener: (Boolean, String) -> Unit = { active, label ->
        runOnUiThread {
            pushNativeAdhanStateToWeb(active, label)
        }
    }

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val geoGranted =
                results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                    results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            pendingGeoCallback?.invoke(pendingGeoOrigin, geoGranted, false)
            pendingGeoCallback = null
            pendingGeoOrigin = null
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        // 1. Completely lock OS night mode & Xiaomi/MIUI/HyperOS Force-Dark OFF
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO)
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.decorView.isForceDarkAllowed = false
        }

        createNotificationChannel()
        applySystemBars(isLight = false)
        BackgroundLocationService.startIfEnabled(this)

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor("#061A15"))
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                isForceDarkAllowed = false
            }
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
        }

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.cacheMode = if (isNetworkAvailable()) {
            WebSettings.LOAD_DEFAULT
        } else {
            WebSettings.LOAD_CACHE_ELSE_NETWORK
        }
        settings.setGeolocationEnabled(true)
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.textZoom = 100
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.userAgentString = "${settings.userAgentString} YaqeenAndroidApp/2.3.9"

        // Explicitly disable Chromium WebView algorithmic darkening & force-dark
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false)
        }
        @Suppress("DEPRECATION")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF)
        }

        webView.addJavascriptInterface(YaqeenBridge(), "YaqeenNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
            ): Boolean {
                val uri = request?.url ?: return false
                val host = uri.host.orEmpty()
                if (host.endsWith("onrender.com") || host == "localhost" || host == "127.0.0.1") {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                hideNativeSplash()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                hideNativeSplash()
                if (AdhanPlaybackService.isAdhanActive) {
                    pushNativeAdhanStateToWeb(true, AdhanPlaybackService.activePrayerLabel)
                }
                pushFcmTokenToWeb()
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                if (request?.isForMainFrame == true) {
                    if (view != null && view.settings.cacheMode != WebSettings.LOAD_CACHE_ELSE_NETWORK) {
                        view.settings.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
                        view.loadUrl(request.url.toString())
                        return
                    }
                    val offlineHtml = """
                        <!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
                        <meta name="viewport" content="width=device-width,initial-scale=1">
                        <style>
                          body{margin:0;min-height:100vh;display:grid;place-items:center;background:#061A15;color:#F2F6F4;font-family:sans-serif;text-align:center;padding:24px;}
                          .box{max-width:340px;padding:28px 22px;border-radius:24px;background:#0F2E26;border:1px solid rgba(226,194,117,0.35);}
                          h1{margin:0 0 10px;color:#E2C275;font-size:24px;}
                          p{margin:0 0 20px;color:#93B2A7;font-size:14px;line-height:1.7;}
                          button{border:0;border-radius:14px;padding:12px 24px;background:#E2C275;color:#121008;font-weight:700;font-size:15px;}
                        </style></head><body><div class="box">
                          <h1>يقين</h1>
                          <p>تأكد من اتصالك بالإنترنت للمرة الأولى لتشغيل التطبيق، ثم سيعمل معك بسلاسة.</p>
                          <button onclick="location.href='$START_URL'">إعادة المحاولة</button>
                        </div></body></html>
                    """.trimIndent()
                    view?.loadDataWithBaseURL(START_URL, offlineHtml, "text/html", "UTF-8", null)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?,
            ) {
                if (hasLocationPermission()) {
                    callback?.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    requestRuntimePermissions()
                }
            }
        }

        webView.setOnLongClickListener { true }
        webView.isLongClickable = false
        webView.isHapticFeedbackEnabled = false

        val rootLayout = android.widget.FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor("#061A15"))
        }
        rootLayout.addView(webView)

        val splash = android.widget.FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor("#061A15"))
            val logo = android.widget.ImageView(this@MainActivity).apply {
                setImageResource(R.mipmap.ic_launcher)
                val size = (88 * resources.displayMetrics.density).toInt()
                layoutParams = android.widget.FrameLayout.LayoutParams(size, size, android.view.Gravity.CENTER)
            }
            addView(logo)
        }
        splashOverlay = splash
        rootLayout.addView(splash)
        setContentView(rootLayout)
        // Safety timeout: never keep native splash longer than 0.7s
        webView.postDelayed({ hideNativeSplash() }, 700L)
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        rotationSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
            ?: sensorManager?.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR)
        AdhanPlaybackService.addStateListener(nativeAdhanStateListener)
        YaqeenMessagingService.onTokenUpdated = { token ->
            runOnUiThread {
                pushFcmTokenValueToWeb(token)
            }
        }
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val token = task.result.orEmpty()
                    if (token.isNotBlank()) {
                        YaqeenMessagingService.saveToken(applicationContext, token)
                    }
                }
            }
        } catch (_: Exception) {
        }

        val initialTarget = intent?.getStringExtra("openTarget").orEmpty()
        val initialReceiptId = intent?.getStringExtra("receiptId").orEmpty()
        val queryParts = mutableListOf<String>()
        if (initialTarget.isNotBlank() && initialTarget != "home") {
            queryParts.add("open=${Uri.encode(initialTarget)}")
        }
        if (initialReceiptId.isNotBlank()) {
            queryParts.add("pr=${Uri.encode(initialReceiptId)}")
        }
        val launchUrl = if (queryParts.isNotEmpty()) {
            "$START_URL&${queryParts.joinToString("&")}"
        } else {
            START_URL
        }
        webView.loadUrl(launchUrl)
        requestNotificationPermissionIfNeeded()

        // Delegate Android Back button cleanly to Yaqeen's in-app handler & soft Exit modal
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    webView.evaluateJavascript(
                        "(function(){return typeof window.__yaqeenHandleNativeBack==='function'?window.__yaqeenHandleNativeBack():false;})()",
                    ) { result ->
                        if (result != "true") {
                            if (webView.canGoBack()) {
                                webView.goBack()
                            } else {
                                finishAffinity()
                            }
                        }
                    }
                }
            },
        )
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            pushNativeAdhanStateToWeb(
                AdhanPlaybackService.isAdhanActive,
                AdhanPlaybackService.activePrayerLabel,
            )
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (code == KeyEvent.KEYCODE_VOLUME_UP ||
            code == KeyEvent.KEYCODE_VOLUME_DOWN ||
            code == KeyEvent.KEYCODE_VOLUME_MUTE
        ) {
            val nowElapsed = SystemClock.elapsedRealtime()
            if (AdhanPlaybackService.isAdhanActive || webAdhanActive) {
                if (event.action == KeyEvent.ACTION_DOWN) {
                    lastVolumeSilenceAtMs = nowElapsed
                    stopAllAdhanPlayback()
                }
                return true
            }
            // Swallow the trailing ACTION_UP of the silencing press so volume doesn't jump
            if (nowElapsed - lastVolumeSilenceAtMs < 600L) {
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun hideNativeSplash() {
        val overlay = splashOverlay ?: return
        splashOverlay = null
        overlay.animate()
            .alpha(0f)
            .setDuration(100L)
            .withEndAction {
                (overlay.parent as? ViewGroup)?.removeView(overlay)
            }
            .start()
    }

    private fun stopAllAdhanPlayback() {
        webAdhanActive = false
        val stopIntent = Intent(applicationContext, AdhanPlaybackService::class.java).apply {
            action = AdhanPlaybackService.ACTION_STOP
        }
        try {
            startService(stopIntent)
        } catch (_: Exception) {
        }
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "if(typeof window.__yaqeenStopAdhan==='function'){window.__yaqeenStopAdhan();}",
                null,
            )
        }
    }

    private fun pushNativeAdhanStateToWeb(active: Boolean, prayerLabel: String) {
        if (!::webView.isInitialized) return
        val safeLabel = JSONObject.quote(prayerLabel)
        webView.evaluateJavascript(
            "if(typeof window.__yaqeenSyncNativeAdhan==='function'){window.__yaqeenSyncNativeAdhan($active,$safeLabel);}",
            null,
        )
    }

    private fun pushFcmTokenToWeb() {
        val saved = YaqeenMessagingService.getSavedToken(applicationContext)
        if (saved.isNotBlank()) {
            pushFcmTokenValueToWeb(saved)
        }
    }

    private fun pushFcmTokenValueToWeb(token: String) {
        if (!::webView.isInitialized || token.isBlank()) return
        val safeToken = JSONObject.quote(token)
        webView.evaluateJavascript(
            "if(typeof window.__yaqeenRegisterFcmToken==='function'){window.__yaqeenRegisterFcmToken($safeToken);}",
            null,
        )
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val network = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(network) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } else {
            @Suppress("DEPRECATION")
            cm.activeNetworkInfo?.isConnected == true
        }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
        return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
    }

    private fun requestRuntimePermissions() {
        val toRequest = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            toRequest.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(toRequest.toTypedArray())
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted =
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED
            if (!granted) {
                permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
            }
        }
    }

    private fun applySystemBars(isLight: Boolean) {
        val barColor = Color.parseColor(if (isLight) "#F4F1E8" else "#061A15")
        window.statusBarColor = barColor
        window.navigationBarColor = barColor
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = isLight
        controller.isAppearanceLightNavigationBars = isLight
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "تنبيهات الصلاة والأذان والورد",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "إشعارات الأذان، تنبيه ربع الساعة، الورد اليومي، وآية الكرسي"
                enableVibration(true)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun triggerVibration(strong: Boolean) {
        val pattern = if (strong) longArrayOf(0, 300, 150, 300, 150, 300) else longArrayOf(0, 110)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
            } else {
                @Suppress("DEPRECATION")
                val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createWaveform(pattern, -1))
                } else {
                    @Suppress("DEPRECATION")
                    v.vibrate(pattern, -1)
                }
            }
        } catch (_: Exception) {
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra("openTarget").orEmpty()
        val receiptId = intent.getStringExtra("receiptId").orEmpty()
        if (receiptId.isNotBlank() && ::webView.isInitialized) {
            val safeReceipt = JSONObject.quote(receiptId)
            webView.evaluateJavascript(
                "if(typeof window.__yaqeenPushOpened==='function'){window.__yaqeenPushOpened($safeReceipt);}",
                null,
            )
        }
        if (target.isNotBlank() && ::webView.isInitialized) {
            val safeTarget = JSONObject.quote(target)
            webView.evaluateJavascript(
                "if(typeof window.__yaqeenOpenTarget==='function'){window.__yaqeenOpenTarget($safeTarget);}",
                null,
            )
        }
        if (::webView.isInitialized) {
            pushNativeAdhanStateToWeb(
                AdhanPlaybackService.isAdhanActive,
                AdhanPlaybackService.activePrayerLabel,
            )
        }
    }

    override fun onPause() {
        stopNativeCompass()
        super.onPause()
    }

    override fun onDestroy() {
        stopNativeCompass()
        AdhanPlaybackService.removeStateListener(nativeAdhanStateListener)
        webView.destroy()
        super.onDestroy()
    }

    private fun startNativeCompass(lat: Double, lon: Double) {
        val sm = sensorManager ?: return
        val sensor = rotationSensor ?: return
        compassDeclinationDeg = try {
            GeomagneticField(lat.toFloat(), lon.toFloat(), 0f, System.currentTimeMillis()).declination
        } catch (_: Exception) {
            0f
        }
        if (!compassListening) {
            compassListening = sm.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
        }
    }

    private fun stopNativeCompass() {
        if (compassListening) {
            sensorManager?.unregisterListener(this)
            compassListening = false
        }
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (!compassListening) return
        val type = event.sensor.type
        if (type != Sensor.TYPE_ROTATION_VECTOR && type != Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR) return
        val nowMs = SystemClock.elapsedRealtime()
        if (nowMs - lastCompassPushMs < 32L) return
        lastCompassPushMs = nowMs

        SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)
        SensorManager.getOrientation(rotationMatrix, orientationAngles)
        val magneticAzimuth = Math.toDegrees(orientationAngles[0].toDouble()).toFloat()
        val trueHeading = ((magneticAzimuth + compassDeclinationDeg) % 360f + 360f) % 360f

        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "if(typeof window.__yaqeenNativeCompass==='function'){window.__yaqeenNativeCompass(${trueHeading});}",
                    null,
                )
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    inner class YaqeenBridge {
        @JavascriptInterface
        fun setStatusBar(mode: String) {
            runOnUiThread {
                applySystemBars(isLight = mode == "light")
            }
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                finishAffinity()
            }
        }

        @JavascriptInterface
        fun shareText(title: String, text: String) {
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, text)
                    }
                    startActivity(Intent.createChooser(intent, title))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun shareImageToWhatsApp(base64DataUrl: String, title: String, text: String) {
            Thread {
                try {
                    val base64 = base64DataUrl.substringAfter("base64,", base64DataUrl)
                    val bytes = Base64.decode(base64, Base64.DEFAULT)
                    val dir = File(cacheDir, "shared").apply { mkdirs() }
                    val imageFile = File(dir, "yaqeen-card.png")
                    imageFile.writeBytes(bytes)

                    val uri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        imageFile,
                    )

                    runOnUiThread {
                        val whatsappPkg = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { pkg ->
                            try {
                                packageManager.getPackageInfo(pkg, 0)
                                true
                            } catch (_: Exception) {
                                false
                            }
                        }

                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "image/png"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_TEXT, text)
                            putExtra(Intent.EXTRA_SUBJECT, title)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            if (whatsappPkg != null) {
                                setPackage(whatsappPkg)
                            }
                        }

                        try {
                            if (whatsappPkg != null) {
                                startActivity(sendIntent)
                            } else {
                                startActivity(Intent.createChooser(sendIntent, title))
                            }
                        } catch (_: Exception) {
                            sendIntent.setPackage(null)
                            startActivity(Intent.createChooser(sendIntent, title))
                        }
                    }
                } catch (_: Exception) {
                }
            }.start()
        }

        @JavascriptInterface
        fun notify(title: String, body: String, strongVibrate: Boolean) {
            runOnUiThread {
                triggerVibration(strongVibrate)
                try {
                    val openIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    }
                    val pi = PendingIntent.getActivity(
                        this@MainActivity,
                        0,
                        openIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                    )
                    val largeIcon = BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)
                    val notification = NotificationCompat.Builder(this@MainActivity, CHANNEL_ID)
                        .setSmallIcon(R.mipmap.ic_launcher)
                        .setLargeIcon(largeIcon)
                        .setColor(Color.parseColor("#0D5B46"))
                        .setContentTitle(title)
                        .setContentText(body)
                        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setAutoCancel(true)
                        .setContentIntent(pi)
                        .build()
                    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    manager.notify(if (strongVibrate) 1001 else 1002, notification)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun requestPermissions() {
            runOnUiThread {
                requestRuntimePermissions()
            }
        }

        @JavascriptInterface
        fun saveImageToGallery(base64DataUrl: String, fileName: String): Boolean {
            return try {
                val base64 = base64DataUrl.substringAfter("base64,", base64DataUrl)
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val safeName = if (fileName.endsWith(".png")) fileName else "$fileName.png"
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, safeName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Yaqeen")
                        put(MediaStore.Images.Media.IS_PENDING, 1)
                    }
                }
                val uri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: return false
                contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(bytes)
                } ?: return false
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.clear()
                    values.put(MediaStore.Images.Media.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun getLastKnownLocationJson(): String {
            if (!hasLocationPermission()) return ""
            return try {
                val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return ""
                val providers = listOf(
                    LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER,
                    LocationManager.PASSIVE_PROVIDER,
                )
                var best: Location? = null
                val nowMs = System.currentTimeMillis()
                for (p in providers) {
                    val loc = try {
                        lm.getLastKnownLocation(p)
                    } catch (_: SecurityException) {
                        null
                    }
                    if (loc == null) continue
                    val ageMs = (nowMs - loc.time).coerceAtLeast(0L)
                    if (best == null) {
                        best = loc
                        continue
                    }
                    val bestAgeMs = (nowMs - best.time).coerceAtLeast(0L)
                    // Never replace a reasonably fresh accurate GPS fix with a very coarse cell/Wi-Fi reading
                    val locIsCoarse = loc.accuracy > 500f
                    val bestIsAccurateAndFresh = best.accuracy <= 150f && bestAgeMs < 30 * 60_000L
                    if (locIsCoarse && bestIsAccurateAndFresh) {
                        continue
                    }
                    val isMoreAccurate = loc.accuracy < best.accuracy - 15f
                    val isMuchNewerAndDecent = ageMs + 120_000L < bestAgeMs && loc.accuracy <= best.accuracy * 2f + 100f
                    if (isMoreAccurate || isMuchNewerAndDecent) {
                        best = loc
                    }
                }
                if (best != null) {
                    JSONObject()
                        .put("lat", best.latitude)
                        .put("lon", best.longitude)
                        .put("accuracy", best.accuracy.toDouble())
                        .put("ts", best.time)
                        .toString()
                } else {
                    ""
                }
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun getAppVersionCode(): Int {
            return try {
                val pInfo = packageManager.getPackageInfo(packageName, 0)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    pInfo.longVersionCode.toInt()
                } else {
                    @Suppress("DEPRECATION")
                    pInfo.versionCode
                }
            } catch (_: Exception) {
                16
            }
        }

        @JavascriptInterface
        fun schedulePrayerAlarms(payloadJson: String) {
            AlarmScheduler.saveAndSchedule(applicationContext, payloadJson)
        }

        @JavascriptInterface
        fun stopAdhan() {
            webAdhanActive = false
            val stopIntent = Intent(applicationContext, AdhanPlaybackService::class.java).apply {
                action = AdhanPlaybackService.ACTION_STOP
            }
            try {
                startService(stopIntent)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun setWebAdhanActive(active: Boolean) {
            webAdhanActive = active
        }

        @JavascriptInterface
        fun isAdhanPlaying(): Boolean = AdhanPlaybackService.isAdhanActive

        @JavascriptInterface
        fun getActiveAdhanLabel(): String = AdhanPlaybackService.activePrayerLabel

        @JavascriptInterface
        fun getAudioStateJson(): String {
            return try {
                val am = getSystemService(Context.AUDIO_SERVICE) as? android.media.AudioManager
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                val ringerMode = am?.ringerMode ?: android.media.AudioManager.RINGER_MODE_NORMAL
                val notifVol = am?.getStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION) ?: 0
                val notifMax = (am?.getStreamMaxVolume(android.media.AudioManager.STREAM_NOTIFICATION) ?: 1).coerceAtLeast(1)
                val ringVol = am?.getStreamVolume(android.media.AudioManager.STREAM_RING) ?: 0
                val ringMax = (am?.getStreamMaxVolume(android.media.AudioManager.STREAM_RING) ?: 1).coerceAtLeast(1)
                val isDndBlocked = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null) {
                    val filter = nm.currentInterruptionFilter
                    filter == NotificationManager.INTERRUPTION_FILTER_NONE ||
                        filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
                        filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY
                } else {
                    false
                }
                val effectiveVol = if (notifVol > 0) notifVol else ringVol
                val effectiveMax = if (notifVol > 0) notifMax else ringMax
                val ratio = (effectiveVol.toDouble() / effectiveMax.toDouble()).coerceIn(0.0, 1.0)
                val canPlaySound = ringerMode == android.media.AudioManager.RINGER_MODE_NORMAL && !isDndBlocked && effectiveVol > 0
                val canVibrate = ringerMode != android.media.AudioManager.RINGER_MODE_SILENT &&
                    !(Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null && nm.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_NONE)
                val modeStr = when (ringerMode) {
                    android.media.AudioManager.RINGER_MODE_SILENT -> "silent"
                    android.media.AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
                    else -> "normal"
                }
                JSONObject()
                    .put("ringerMode", modeStr)
                    .put("canPlaySound", canPlaySound)
                    .put("canVibrate", canVibrate)
                    .put("volumeRatio", ratio)
                    .toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun startCompass(lat: Double, lon: Double) {
            runOnUiThread {
                startNativeCompass(lat, lon)
            }
        }

        @JavascriptInterface
        fun stopCompass() {
            runOnUiThread {
                stopNativeCompass()
            }
        }

        @JavascriptInterface
        fun testBackgroundAlarm(kind: String, voice: String, prayerLabel: String) {
            AlarmScheduler.scheduleTestAlarm(applicationContext, kind, voice, prayerLabel)
        }

        private fun isTrustedApkUrl(rawUrl: String): Boolean {
            return try {
                val parsed = Uri.parse(rawUrl)
                val host = parsed.host?.lowercase().orEmpty()
                parsed.scheme.equals("https", ignoreCase = true) && (
                    host == "github.com" ||
                        host.endsWith(".githubusercontent.com") ||
                        host == "yaqeen-44xu.onrender.com"
                    )
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun isBgTrackingEnabled(): Boolean {
            return BackgroundLocationService.isEnabled(this@MainActivity)
        }

        @JavascriptInterface
        fun hasBackgroundLocationPermission(): Boolean {
            val hasFine = ContextCompat.checkSelfPermission(
                this@MainActivity,
                Manifest.permission.ACCESS_FINE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
            if (!hasFine) return false
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                ) == PackageManager.PERMISSION_GRANTED
            } else {
                true
            }
        }

        @JavascriptInterface
        fun requestBackgroundLocationPermission() {
            runOnUiThread {
                val hasFine = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                ) == PackageManager.PERMISSION_GRANTED
                if (!hasFine) {
                    requestPermissions(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        ),
                        3098,
                    )
                    return@runOnUiThread
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val hasBg = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (!hasBg) {
                        requestPermissions(
                            arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION),
                            3099,
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun setBgTrackingEnabled(enabled: Boolean, userJson: String): Boolean {
            BackgroundLocationService.saveConfig(this@MainActivity, enabled, userJson)
            if (enabled) {
                val hasFine = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                ) == PackageManager.PERMISSION_GRANTED
                if (!hasFine) {
                    requestBackgroundLocationPermission()
                    return false
                }
                BackgroundLocationService.startIfEnabled(this@MainActivity)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val hasBg = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (!hasBg) {
                        requestBackgroundLocationPermission()
                    }
                }
                return true
            } else {
                BackgroundLocationService.stop(this@MainActivity)
                return true
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(url: String) {
            if (!isTrustedApkUrl(url)) {
                return
            }
            if (isDownloadingUpdate) {
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "جارٍ تنزيل التحديث بالفعل، يرجى الانتظار قليلاً…",
                        Toast.LENGTH_SHORT,
                    ).show()
                }
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "اسمح بتثبيت التحديثات من يقين ثم أعد المحاولة",
                        Toast.LENGTH_LONG,
                    ).show()
                    try {
                        val settingsIntent = Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:$packageName"),
                        ).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(settingsIntent)
                    } catch (_: Exception) {
                    }
                }
                return
            }
            isDownloadingUpdate = true
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val updateChannelId = "yaqeen_updates"
            val updateNotifId = 9001
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(
                    updateChannelId,
                    "تحديثات تطبيق يقين",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = "شريط تقدم تنزيل تحديث تطبيق يقين"
                    setSound(null, null)
                    enableVibration(false)
                }
                nm.createNotificationChannel(ch)
            }
            fun postProgress(pct: Int, title: String, text: String, ongoing: Boolean, contentIntent: PendingIntent? = null) {
                try {
                    val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        Notification.Builder(this@MainActivity, updateChannelId)
                    } else {
                        @Suppress("DEPRECATION")
                        Notification.Builder(this@MainActivity)
                    }
                    b.setSmallIcon(android.R.drawable.stat_sys_download)
                        .setContentTitle(title)
                        .setContentText(text)
                        .setOngoing(ongoing)
                        .setOnlyAlertOnce(true)
                        .setAutoCancel(!ongoing)
                    if (ongoing) {
                        if (pct >= 0) {
                            b.setProgress(100, pct.coerceIn(0, 100), false)
                        } else {
                            b.setProgress(0, 0, true)
                        }
                    } else {
                        b.setSmallIcon(android.R.drawable.stat_sys_download_done)
                        b.setProgress(0, 0, false)
                    }
                    if (contentIntent != null) {
                        b.setContentIntent(contentIntent)
                    }
                    nm.notify(updateNotifId, b.build())
                } catch (_: Exception) {
                }
            }
            postProgress(-1, "جارٍ تنزيل تحديث يقين…", "سيستمر التحميل في الخلفية", true)
            runOnUiThread {
                Toast.makeText(this@MainActivity, "بدأ تنزيل التحديث — يمكنك المتابعة بأعلى الشاشة", Toast.LENGTH_SHORT).show()
            }
            Thread {
                try {
                    val dir = File(cacheDir, "updates").apply { mkdirs() }
                    val apkFile = File(dir, "yaqeen-update.apk")
                    val tempFile = File(dir, "yaqeen-update.apk.part")
                    if (tempFile.exists()) tempFile.delete()
                    var currentUrl = url
                    var conn: HttpURLConnection
                    var redirects = 0
                    while (true) {
                        conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 15_000
                            readTimeout = 30_000
                            setRequestProperty("User-Agent", "YaqeenAndroidApp/2.3.11")
                        }
                        val code = conn.responseCode
                        if (code in 300..399 && redirects < 5) {
                            val next = conn.getHeaderField("Location") ?: break
                            conn.disconnect()
                            currentUrl = next
                            redirects++
                        } else {
                            break
                        }
                    }
                    if (conn.responseCode !in 200..299) {
                        conn.disconnect()
                        throw IllegalStateException("HTTP ${conn.responseCode}")
                    }
                    val totalBytes = conn.contentLengthLong
                    var downloadedBytes = 0L
                    var lastPct = -1
                    var lastNotifyMs = 0L
                    conn.inputStream.use { input ->
                        tempFile.outputStream().use { output ->
                            val buf = ByteArray(32_768)
                            while (true) {
                                val read = input.read(buf)
                                if (read <= 0) break
                                output.write(buf, 0, read)
                                downloadedBytes += read
                                val nowMs = SystemClock.elapsedRealtime()
                                if (totalBytes > 0) {
                                    val pct = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                    if (pct != lastPct && (pct - lastPct >= 3 || nowMs - lastNotifyMs >= 700L || pct == 100)) {
                                        lastPct = pct
                                        lastNotifyMs = nowMs
                                        val mbDone = String.format("%.1f", downloadedBytes / 1_048_576.0)
                                        val mbTotal = String.format("%.1f", totalBytes / 1_048_576.0)
                                        postProgress(pct, "جارٍ تنزيل تحديث يقين ($pct%)", "$mbDone / $mbTotal MB", true)
                                    }
                                } else if (nowMs - lastNotifyMs >= 900L) {
                                    lastNotifyMs = nowMs
                                    val mbDone = String.format("%.1f", downloadedBytes / 1_048_576.0)
                                    postProgress(-1, "جارٍ تنزيل تحديث يقين…", "$mbDone MB", true)
                                }
                            }
                        }
                    }
                    conn.disconnect()
                    if (tempFile.length() < 100_000L) {
                        tempFile.delete()
                        throw IllegalStateException("Invalid APK size")
                    }
                    if (apkFile.exists()) apkFile.delete()
                    if (!tempFile.renameTo(apkFile)) {
                        tempFile.copyTo(apkFile, overwrite = true)
                        tempFile.delete()
                    }

                    // Guard against update loops if GitHub Releases is still finishing the new build
                    val archiveInfo = packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
                    val downloadedCode = if (archiveInfo != null) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            archiveInfo.longVersionCode.toInt()
                        } else {
                            @Suppress("DEPRECATION")
                            archiveInfo.versionCode
                        }
                    } else {
                        0
                    }
                    if (downloadedCode > 0 && downloadedCode <= getAppVersionCode()) {
                        apkFile.delete()
                        nm.cancel(updateNotifId)
                        runOnUiThread {
                            Toast.makeText(
                                this@MainActivity,
                                "التطبيق محدث بالفعل إلى آخر إصدار ✓",
                                Toast.LENGTH_LONG,
                            ).show()
                        }
                        return@Thread
                    }

                    val apkUri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        apkFile,
                    )
                    val installIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(apkUri, "application/vnd.android.package-archive")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    val pi = PendingIntent.getActivity(
                        this@MainActivity,
                        9002,
                        installIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                    )
                    postProgress(100, "✅ اكتمل تنزيل تحديث يقين", "اضغط هنا لتثبيت التحديث الآن", false, pi)
                    runOnUiThread {
                        try {
                            startActivity(installIntent)
                        } catch (_: Exception) {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        }
                    }
                } catch (_: Exception) {
                    nm.cancel(updateNotifId)
                    runOnUiThread {
                        Toast.makeText(
                            this@MainActivity,
                            "تعذر تنزيل التحديث الآن، يرجى التحقق من الإنترنت والمحاولة لاحقاً",
                            Toast.LENGTH_LONG,
                        ).show()
                    }
                } finally {
                    isDownloadingUpdate = false
                }
            }.start()
        }
    }
}
