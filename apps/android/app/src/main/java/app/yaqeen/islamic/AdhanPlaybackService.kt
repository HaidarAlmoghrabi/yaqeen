package app.yaqeen.islamic

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat

class AdhanPlaybackService : Service() {

    companion object {
        const val ACTION_PLAY = "app.yaqeen.islamic.ACTION_PLAY_ADHAN"
        const val ACTION_STOP = "app.yaqeen.islamic.ACTION_STOP_ADHAN"
        const val EXTRA_KIND = "kind"
        const val EXTRA_PRAYER_LABEL = "prayerLabel"
        const val EXTRA_TIME_TEXT = "timeText"
        const val EXTRA_MODE = "mode"
        const val EXTRA_VOICE = "voice"
        private const val CHANNEL_ID = "yaqeen_prayer_alerts"
        private const val NOTIF_ID = 3001
    }

    private var mediaPlayer: MediaPlayer? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopPlaybackAndFinish()
            return START_NOT_STICKY
        }

        val kind = intent?.getStringExtra(EXTRA_KIND) ?: "adhan"
        val prayerLabel = intent?.getStringExtra(EXTRA_PRAYER_LABEL) ?: "الصلاة"
        val timeText = intent?.getStringExtra(EXTRA_TIME_TEXT) ?: ""
        val mode = intent?.getStringExtra(EXTRA_MODE) ?: "sound"
        val voice = intent?.getStringExtra(EXTRA_VOICE) ?: "haram"

        ensureChannel()

        val isPre = kind == "pre"
        val title = if (isPre) {
            "⏳ اقترب موعد صلاة $prayerLabel"
        } else {
            "🕌 حان الآن موعد أذان $prayerLabel"
        }
        val body = if (isPre) {
            val suffix = if (timeText.isNotBlank()) " ($timeText)" else ""
            "بقي 15 دقيقة على أذان $prayerLabel$suffix — استعد للصلاة"
        } else {
            "حيّ على الصلاة — تطبيق يقين"
        }

        val openIntent = Intent(this, MainActivity::class.java).apply {
            this.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPi = PendingIntent.getActivity(
            this,
            10,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val stopIntent = Intent(this, AdhanPlaybackService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPi = PendingIntent.getService(
            this,
            11,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setContentIntent(openPi)
            .addAction(0, if (isPre) "إغلاق" else "إيقاف الأذان", stopPi)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIF_ID, notification)
        }

        vibrate(strong = !isPre)

        if (mode == "sound" || isPre) {
            val rawRes = when {
                isPre -> R.raw.pre_prayer_chime
                voice == "nabawi" -> R.raw.adhan_nabawi
                else -> R.raw.adhan_haram
            }
            playRawAudio(rawRes)
        } else {
            mainHandler.postDelayed({ stopPlaybackAndFinish() }, 6_000L)
        }

        return START_NOT_STICKY
    }

    private fun playRawAudio(rawResId: Int) {
        releasePlayer()
        try {
            val afd = resources.openRawResourceFd(rawResId)
            val player = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                )
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                setOnCompletionListener { stopPlaybackAndFinish() }
                setOnErrorListener { _, _, _ ->
                    stopPlaybackAndFinish()
                    true
                }
                prepare()
                start()
            }
            afd.close()
            mediaPlayer = player
        } catch (_: Exception) {
            stopPlaybackAndFinish()
        }
    }

    private fun vibrate(strong: Boolean) {
        val pattern = if (strong) {
            longArrayOf(0, 350, 180, 350, 180, 350)
        } else {
            longArrayOf(0, 130, 350, 130)
        }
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

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "تنبيهات الصلاة والأذان",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "إشعارات الأذان والتنبيه قبل الصلاة بربع ساعة حتى عند إغلاق التطبيق"
                enableVibration(true)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun releasePlayer() {
        try {
            mediaPlayer?.stop()
        } catch (_: Exception) {
        }
        try {
            mediaPlayer?.release()
        } catch (_: Exception) {
        }
        mediaPlayer = null
    }

    private fun stopPlaybackAndFinish() {
        mainHandler.removeCallbacksAndMessages(null)
        releasePlayer()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_DETACH)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(false)
        }
        stopSelf()
    }

    override fun onDestroy() {
        releasePlayer()
        super.onDestroy()
    }
}
