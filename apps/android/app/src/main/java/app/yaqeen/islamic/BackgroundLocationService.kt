package app.yaqeen.islamic

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.graphics.Color
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class BackgroundLocationService : Service() {

    companion object {
        const val ACTION_START = "app.yaqeen.islamic.ACTION_START_BG_LOCATION"
        const val ACTION_STOP = "app.yaqeen.islamic.ACTION_STOP_BG_LOCATION"
        private const val PREFS_NAME = "yaqeen_bg_tracking"
        private const val KEY_ENABLED = "enabled"
        private const val KEY_USER_JSON = "user_json"
        private const val KEY_QUEUE_JSON = "offline_queue"
        private const val CHANNEL_ID = "yaqeen_bg_location"
        private const val NOTIF_ID = 3099
        private const val PRESENCE_ENDPOINT = "https://yaqeen-44xu.onrender.com/api/presence"
        private const val MIN_TIME_MS = 30_000L
        private const val MIN_DISTANCE_M = 25f
        private const val HEARTBEAT_INTERVAL_MS = 60_000L
        private const val MAX_OFFLINE_QUEUE = 200

        fun saveConfig(context: Context, enabled: Boolean, userJson: String?) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val editor = prefs.edit().putBoolean(KEY_ENABLED, enabled)
            if (!userJson.isNullOrBlank()) {
                editor.putString(KEY_USER_JSON, userJson)
            }
            editor.apply()
        }

        fun isEnabled(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_ENABLED, false)
        }

        fun startIfEnabled(context: Context) {
            if (!isEnabled(context)) return
            val hasFine = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACCESS_FINE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
            val hasCoarse = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
            if (!hasFine && !hasCoarse) return

            val intent = Intent(context, BackgroundLocationService::class.java).apply {
                action = ACTION_START
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (_: Exception) {
            }
        }

        fun stop(context: Context) {
            saveConfig(context, false, null)
            try {
                context.stopService(Intent(context, BackgroundLocationService::class.java))
            } catch (_: Exception) {
            }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private var locationManager: LocationManager? = null
    private var listenersRegistered = false
    private var lastSentAtMs = 0L
    private var lastSentLocation: Location? = null

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            handleLocation(location)
        }

        @Deprecated("Deprecated in API level 29")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    private val periodicRunnable = object : Runnable {
        override fun run() {
            if (!isEnabled(this@BackgroundLocationService)) {
                stopSelf()
                return
            }
            flushOfflineQueueAsync()
            val best = getBestLastKnownLocation()
            if (best != null && SystemClock.elapsedRealtime() - lastSentAtMs >= HEARTBEAT_INTERVAL_MS * 4) {
                handleLocation(best, forceSend = true)
            }
            mainHandler.postDelayed(this, HEARTBEAT_INTERVAL_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP || !isEnabled(this)) {
            stopSelf()
            return START_NOT_STICKY
        }

        ensureChannel()
        val notification = buildNotification()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIF_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION,
                )
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (_: SecurityException) {
            stopSelf()
            return START_NOT_STICKY
        }

        registerLocationListeners()
        getBestLastKnownLocation()?.let { handleLocation(it, forceSend = true) }
        mainHandler.removeCallbacks(periodicRunnable)
        mainHandler.postDelayed(periodicRunnable, HEARTBEAT_INTERVAL_MS)

        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (isEnabled(this)) {
            try {
                val restartIntent = Intent(applicationContext, BackgroundLocationService::class.java).apply {
                    action = ACTION_START
                }
                val pi = PendingIntent.getService(
                    applicationContext,
                    3099,
                    restartIntent,
                    PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE,
                )
                val am = getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                am?.set(
                    AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    SystemClock.elapsedRealtime() + 2_000L,
                    pi,
                )
            } catch (_: Exception) {
            }
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        unregisterLocationListeners()
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun registerLocationListeners() {
        if (listenersRegistered) return
        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return
        locationManager = lm
        try {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    MIN_TIME_MS,
                    MIN_DISTANCE_M,
                    locationListener,
                    Looper.getMainLooper(),
                )
            }
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    MIN_TIME_MS,
                    MIN_DISTANCE_M,
                    locationListener,
                    Looper.getMainLooper(),
                )
            }
            listenersRegistered = true
        } catch (_: SecurityException) {
            stopSelf()
        } catch (_: Exception) {
        }
    }

    private fun unregisterLocationListeners() {
        if (!listenersRegistered) return
        try {
            locationManager?.removeUpdates(locationListener)
        } catch (_: Exception) {
        }
        listenersRegistered = false
    }

    private fun getBestLastKnownLocation(): Location? {
        val lm = (getSystemService(Context.LOCATION_SERVICE) as? LocationManager) ?: return null
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER,
        )
        var best: Location? = null
        for (p in providers) {
            try {
                val loc = lm.getLastKnownLocation(p) ?: continue
                if (best == null || loc.time > best.time) {
                    best = loc
                }
            } catch (_: SecurityException) {
            } catch (_: Exception) {
            }
        }
        return best
    }

    private fun handleLocation(location: Location, forceSend: Boolean = false) {
        val nowElapsed = SystemClock.elapsedRealtime()
        val prev = lastSentLocation
        val movedMeters = prev?.distanceTo(location) ?: Float.MAX_VALUE
        val elapsedMs = nowElapsed - lastSentAtMs

        if (!forceSend && prev != null && elapsedMs < MIN_TIME_MS && movedMeters < MIN_DISTANCE_M) {
            return
        }

        lastSentAtMs = nowElapsed
        lastSentLocation = location

        val payload = buildPayload(location) ?: return
        ioExecutor.execute {
            if (!postJson(payload)) {
                enqueueOffline(payload)
            } else {
                flushOfflineQueueSync()
            }
        }
    }

    private fun buildPayload(location: Location): JSONObject? {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawUser = prefs.getString(KEY_USER_JSON, null) ?: return null
        return try {
            val u = JSONObject(rawUser)
            val id = u.optString("id", "").trim()
            val firstName = u.optString("firstName", "").trim()
            if (id.isEmpty() || firstName.isEmpty()) return null
            JSONObject().apply {
                put("id", id)
                put("firstName", firstName)
                put("lastName", u.optString("lastName", ""))
                put("zoneId", u.optString("zoneId", "damascus"))
                put("lat", location.latitude)
                put("lon", location.longitude)
                if (location.hasAccuracy()) {
                    put("accuracy", location.accuracy.toInt())
                }
                put("hasGps", true)
                put("isBgTracking", true)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun postJson(payload: JSONObject): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(PRESENCE_ENDPOINT).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Exception) {
            }
        }
    }

    private fun enqueueOffline(payload: JSONObject) {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        synchronized(this) {
            val arr = try {
                JSONArray(prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            arr.put(payload)
            val trimmed = JSONArray()
            val start = maxOf(0, arr.length() - MAX_OFFLINE_QUEUE)
            for (i in start until arr.length()) {
                trimmed.put(arr.get(i))
            }
            prefs.edit().putString(KEY_QUEUE_JSON, trimmed.toString()).apply()
        }
    }

    private fun flushOfflineQueueAsync() {
        ioExecutor.execute { flushOfflineQueueSync() }
    }

    private fun flushOfflineQueueSync() {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val arr = synchronized(this) {
            try {
                JSONArray(prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
        }
        if (arr.length() == 0) return

        val remaining = JSONArray()
        var failed = false
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            if (failed || !postJson(item)) {
                failed = true
                remaining.put(item)
            }
        }
        synchronized(this) {
            prefs.edit().putString(KEY_QUEUE_JSON, remaining.toString()).apply()
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "التتبع التاريخي للموقع",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "يعمل في الخلفية لحفظ خط السير عند تفعيله من الإعدادات"
                setSound(null, null)
                enableVibration(false)
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            3098,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setLargeIcon(BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher))
            .setColor(Color.parseColor("#0D3B2E"))
            .setContentTitle("يقين — العمل في الخلفية نشط")
            .setContentText("يتم تحديث سجل الموقع تلقائياً عند توفر الإنترنت")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPending)
            .build()
    }
}
