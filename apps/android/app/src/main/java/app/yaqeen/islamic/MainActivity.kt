package app.yaqeen.islamic

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.ViewGroup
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
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    companion object {
        private const val START_URL = "https://yaqeen-44xu.onrender.com/?source=pwa"
        private const val CHANNEL_ID = "yaqeen_prayer_alerts"
    }

    private lateinit var webView: WebView
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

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
        }

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.setGeolocationEnabled(true)
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.userAgentString = "${settings.userAgentString} YaqeenAndroidApp/1.0"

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

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                if (request?.isForMainFrame == true) {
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

        setContentView(webView)
        val initialTarget = intent?.getStringExtra("openTarget").orEmpty()
        val launchUrl = if (initialTarget.isNotBlank() && initialTarget != "home") {
            "$START_URL&open=$initialTarget"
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
                "تنبيهات الصلاة والأذان",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "إشعارات دخول وقت الصلاة والتنبيه قبل الأذان بربع ساعة"
                enableVibration(true)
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
        if (target.isNotBlank() && ::webView.isInitialized) {
            webView.evaluateJavascript(
                "if(typeof window.__yaqeenOpenTarget==='function'){window.__yaqeenOpenTarget('$target');}",
                null,
            )
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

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
        fun getAppVersionCode(): Int = 3

        @JavascriptInterface
        fun schedulePrayerAlarms(payloadJson: String) {
            AlarmScheduler.saveAndSchedule(applicationContext, payloadJson)
        }

        @JavascriptInterface
        fun stopAdhan() {
            val stopIntent = Intent(applicationContext, AdhanPlaybackService::class.java).apply {
                action = AdhanPlaybackService.ACTION_STOP
            }
            try {
                startService(stopIntent)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun testBackgroundAlarm(kind: String, voice: String, prayerLabel: String) {
            AlarmScheduler.scheduleTestAlarm(applicationContext, kind, voice, prayerLabel)
        }

        @JavascriptInterface
        fun downloadAndInstallApk(url: String) {
            Thread {
                try {
                    val dir = File(cacheDir, "updates").apply { mkdirs() }
                    val apkFile = File(dir, "yaqeen-update.apk")
                    var currentUrl = url
                    var conn: HttpURLConnection
                    var redirects = 0
                    while (true) {
                        conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 20_000
                            readTimeout = 30_000
                            setRequestProperty("User-Agent", "YaqeenAndroidApp/2.0")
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
                    conn.inputStream.use { input ->
                        apkFile.outputStream().use { output ->
                            input.copyTo(output)
                        }
                    }
                    conn.disconnect()

                    val apkUri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        apkFile,
                    )
                    runOnUiThread {
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(apkUri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        try {
                            startActivity(installIntent)
                        } catch (_: Exception) {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        }
                    }
                } catch (_: Exception) {
                    runOnUiThread {
                        try {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        } catch (_: Exception) {
                        }
                    }
                }
            }.start()
        }
    }
}
