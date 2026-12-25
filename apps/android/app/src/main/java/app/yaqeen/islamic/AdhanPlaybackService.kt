package app.yaqeen.islamic

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.database.ContentObserver
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.VolumeProvider
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.CopyOnWriteArraySet

class AdhanPlaybackService : Service() {

    companion object {
        const val ACTION_PLAY = "app.yaqeen.islamic.ACTION_PLAY_ADHAN"
        const val ACTION_STOP = "app.yaqeen.islamic.ACTION_STOP_ADHAN"
        const val EXTRA_KIND = "kind"
        const val EXTRA_PRAYER_LABEL = "prayerLabel"
        const val EXTRA_TIME_TEXT = "timeText"
        const val EXTRA_MODE = "mode"
        const val EXTRA_VOICE = "voice"
        const val EXTRA_CUSTOM_TITLE = "customTitle"
        const val EXTRA_CUSTOM_BODY = "customBody"
        const val EXTRA_OPEN_TARGET = "openTarget"
        const val EXTRA_TRIGGER_AT_MS = "triggerAtMs"
        private const val CHANNEL_ID = "yaqeen_prayer_alerts"
        private const val NOTIF_ID_ADHAN = 3001
        private const val NOTIF_ID_REMINDER = 3002
        private const val VOLUME_CHANGED_ACTION = "android.media.VOLUME_CHANGED_ACTION"
        private const val EXTRA_VOLUME_STREAM_VALUE = "android.media.EXTRA_VOLUME_STREAM_VALUE"
        private const val EXTRA_PREV_VOLUME_STREAM_VALUE = "android.media.EXTRA_PREV_VOLUME_STREAM_VALUE"
        private const val VOLUME_GUARD_MS = 650L
        private const val ADHAN_MAX_DURATION_MS = 25_000L

        @Volatile
        var isAdhanActive: Boolean = false
            private set

        @Volatile
        var activePrayerLabel: String = ""
            private set

        private val stateListeners = CopyOnWriteArraySet<(Boolean, String) -> Unit>()

        fun addStateListener(listener: (Boolean, String) -> Unit) {
            stateListeners.add(listener)
        }

        fun removeStateListener(listener: (Boolean, String) -> Unit) {
            stateListeners.remove(listener)
        }

        private fun updateAdhanState(active: Boolean, label: String) {
            isAdhanActive = active
            activePrayerLabel = if (active) label else ""
            for (listener in stateListeners) {
                try {
                    listener(active, activePrayerLabel)
                } catch (_: Exception) {
                }
            }
        }
    }

    private var mediaPlayer: MediaPlayer? = null
    private var mediaSession: MediaSession? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var currentIsAdhan = false
    private var currentKind = ""
    private var playbackStartedAtMs = 0L
    private var volumeWatcherRegistered = false
    private var savedAlarmVolume: Int? = null
    private var baselineVolumes: Map<Int, Int> = emptyMap()
    private var audioFocusRequest: AudioFocusRequest? = null

    private val volumeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (!currentIsAdhan || !isAdhanActive) return
            if (SystemClock.elapsedRealtime() - playbackStartedAtMs < VOLUME_GUARD_MS) return
            if (intent?.action == VOLUME_CHANGED_ACTION) {
                val cur = intent.getIntExtra(EXTRA_VOLUME_STREAM_VALUE, -1)
                val prev = intent.getIntExtra(EXTRA_PREV_VOLUME_STREAM_VALUE, -1)
                if (cur != -1 && prev != -1 && cur != prev) {
                    stopPlaybackAndFinish(removeNotification = true)
                }
            }
        }
    }

    private val settingsVolumeObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) {
            if (!currentIsAdhan || !isAdhanActive) return
            if (SystemClock.elapsedRealtime() - playbackStartedAtMs < VOLUME_GUARD_MS) return
            val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
            for ((stream, initialVol) in baselineVolumes) {
                val nowVol = try {
                    am.getStreamVolume(stream)
                } catch (_: Exception) {
                    initialVol
                }
                if (nowVol != initialVol) {
                    stopPlaybackAndFinish(removeNotification = true)
                    return
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopPlaybackAndFinish(removeNotification = true)
            return START_NOT_STICKY
        }

        val kind = intent?.getStringExtra(EXTRA_KIND) ?: "adhan"
        val prayerLabel = intent?.getStringExtra(EXTRA_PRAYER_LABEL) ?: "الصلاة"
        val timeText = intent?.getStringExtra(EXTRA_TIME_TEXT) ?: ""
        val mode = intent?.getStringExtra(EXTRA_MODE) ?: "sound"
        val voice = intent?.getStringExtra(EXTRA_VOICE) ?: "haram"
        val customTitle = intent?.getStringExtra(EXTRA_CUSTOM_TITLE).orEmpty()
        val customBody = intent?.getStringExtra(EXTRA_CUSTOM_BODY).orEmpty()
        val openTarget = intent?.getStringExtra(EXTRA_OPEN_TARGET) ?: "home"

        ensureChannel()

        val isAdhan = kind == "adhan"
        val isPre = kind == "pre"

        // Guard against duplicate triggers for the same Adhan within 65s
        if (isAdhan && isAdhanActive && currentKind == kind && activePrayerLabel == prayerLabel &&
            (SystemClock.elapsedRealtime() - playbackStartedAtMs) < 65_000L
        ) {
            return START_NOT_STICKY
        }

        currentIsAdhan = isAdhan
        currentKind = kind

        val title = when {
            customTitle.isNotBlank() -> customTitle
            isPre -> "⏳ اقترب موعد صلاة $prayerLabel"
            else -> "🕌 حان الآن موعد أذان $prayerLabel"
        }
        val body = when {
            customBody.isNotBlank() -> customBody
            isPre -> {
                val suffix = if (timeText.isNotBlank()) " ($timeText)" else ""
                "بقي 15 دقيقة على أذان $prayerLabel$suffix — استعد للصلاة"
            }
            else -> "حيّ على الصلاة • اضغط «إيقاف الأذان» أو زر الصوت لإنهاء الأذان"
        }

        val openIntent = Intent(this, MainActivity::class.java).apply {
            this.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NEW_TASK
            putExtra("openTarget", openTarget)
        }
        val openPi = PendingIntent.getActivity(
            this,
            if (isAdhan) 10 else 12,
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

        val largeIcon = BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setLargeIcon(largeIcon)
            .setColor(Color.parseColor("#0D5B46"))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(if (isAdhan) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_REMINDER)
            .setOngoing(isAdhan)
            .setAutoCancel(!isAdhan)
            .setContentIntent(openPi)

        if (isAdhan) {
            builder.addAction(0, "إيقاف الأذان", stopPi)
        } else if (kind == "kursi") {
            builder.addAction(0, "اقرأ آية الكرسي الآن", openPi)
        } else if (kind == "wird") {
            builder.addAction(0, "افتح وردك اليومي", openPi)
        } else {
            builder.addAction(0, "إغلاق", stopPi)
        }

        val notifId = if (isAdhan) NOTIF_ID_ADHAN else NOTIF_ID_REMINDER
        val notification = builder.build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(notifId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(notifId, notification)
        }

        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val ringerMode = am?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL
        val notifVol = try {
            am?.getStreamVolume(AudioManager.STREAM_NOTIFICATION) ?: 0
        } catch (_: Exception) {
            0
        }
        val ringVol = try {
            am?.getStreamVolume(AudioManager.STREAM_RING) ?: 0
        } catch (_: Exception) {
            0
        }
        val effectiveVol = if (notifVol > 0) notifVol else ringVol
        val isDndBlocked = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null) {
            val filter = nm.currentInterruptionFilter
            filter == NotificationManager.INTERRUPTION_FILTER_NONE ||
                filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
                filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY
        } else {
            false
        }
        val isTotalSilenceDnd = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            nm != null &&
            nm.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_NONE

        val canPlaySound = ringerMode == AudioManager.RINGER_MODE_NORMAL && !isDndBlocked && effectiveVol > 0
        val canVibrate = ringerMode != AudioManager.RINGER_MODE_SILENT && !isTotalSilenceDnd

        if (canVibrate) {
            vibrate(strong = isAdhan)
        }

        if (isAdhan) {
            updateAdhanState(true, prayerLabel)
            registerVolumeButtonStopWatcher()
        }

        if (isAdhan && mode == "sound" && canPlaySound) {
            val rawRes = when (voice) {
                "nabawi" -> R.raw.adhan_nabawi
                "aqsa" -> R.raw.adhan_aqsa
                "basit" -> R.raw.adhan_basit
                else -> R.raw.adhan_haram
            }
            playRawAudio(rawRes, removeNotifOnComplete = true)
            mainHandler.postDelayed({ stopPlaybackAndFinish(removeNotification = true) }, ADHAN_MAX_DURATION_MS)
        } else if ((isPre || kind == "wird" || kind == "kursi") && canPlaySound) {
            playRawAudio(R.raw.pre_prayer_chime, removeNotifOnComplete = false)
            mainHandler.postDelayed({ stopPlaybackAndFinish(removeNotification = false) }, 1_400L)
        } else {
            mainHandler.postDelayed({ stopPlaybackAndFinish(removeNotification = isAdhan) }, 6_000L)
        }

        return START_NOT_STICKY
    }

    private fun registerVolumeButtonStopWatcher() {
        unregisterVolumeButtonStopWatcher()
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (am != null) {
            val streams = listOf(
                AudioManager.STREAM_MUSIC,
                AudioManager.STREAM_RING,
                AudioManager.STREAM_NOTIFICATION,
                AudioManager.STREAM_ALARM,
                AudioManager.STREAM_SYSTEM,
            )
            val snapshot = mutableMapOf<Int, Int>()
            for (stream in streams) {
                try {
                    snapshot[stream] = am.getStreamVolume(stream)
                } catch (_: Exception) {
                }
            }
            baselineVolumes = snapshot
        }

        playbackStartedAtMs = SystemClock.elapsedRealtime()

        try {
            ContextCompat.registerReceiver(
                this,
                volumeReceiver,
                IntentFilter(VOLUME_CHANGED_ACTION),
                ContextCompat.RECEIVER_EXPORTED,
            )
            contentResolver.registerContentObserver(
                Settings.System.CONTENT_URI,
                true,
                settingsVolumeObserver,
            )
            volumeWatcherRegistered = true
        } catch (_: Exception) {
            volumeWatcherRegistered = false
        }

        try {
            val session = MediaSession(this, "YaqeenAdhanSession")
            session.setCallback(object : MediaSession.Callback() {
                override fun onStop() {
                    if (currentIsAdhan && isAdhanActive) {
                        mainHandler.post { stopPlaybackAndFinish(removeNotification = true) }
                    }
                }

                override fun onPause() {
                    if (currentIsAdhan && isAdhanActive) {
                        mainHandler.post { stopPlaybackAndFinish(removeNotification = true) }
                    }
                }
            })
            session.setPlaybackState(
                PlaybackState.Builder()
                    .setActions(
                        PlaybackState.ACTION_STOP or
                            PlaybackState.ACTION_PAUSE or
                            PlaybackState.ACTION_PLAY_PAUSE,
                    )
                    .setState(PlaybackState.STATE_PLAYING, 0L, 1.0f)
                    .build(),
            )
            session.setPlaybackToRemote(
                object : VolumeProvider(VOLUME_CONTROL_RELATIVE, 100, 50) {
                    override fun onAdjustVolume(direction: Int) {
                        if (direction == 0) return
                        if (!currentIsAdhan || !isAdhanActive) return
                        if (SystemClock.elapsedRealtime() - playbackStartedAtMs < VOLUME_GUARD_MS) return
                        mainHandler.post { stopPlaybackAndFinish(removeNotification = true) }
                    }

                    override fun onSetVolumeTo(volume: Int) {
                        if (!currentIsAdhan || !isAdhanActive) return
                        if (SystemClock.elapsedRealtime() - playbackStartedAtMs < VOLUME_GUARD_MS) return
                        mainHandler.post { stopPlaybackAndFinish(removeNotification = true) }
                    }
                },
            )
            session.isActive = true
            mediaSession = session
        } catch (_: Exception) {
        }
    }

    private fun unregisterVolumeButtonStopWatcher() {
        try {
            mediaSession?.isActive = false
            mediaSession?.release()
        } catch (_: Exception) {
        }
        mediaSession = null
        if (volumeWatcherRegistered) {
            try {
                unregisterReceiver(volumeReceiver)
            } catch (_: Exception) {
            }
            try {
                contentResolver.unregisterContentObserver(settingsVolumeObserver)
            } catch (_: Exception) {
            }
            volumeWatcherRegistered = false
        }
        val toRestore = savedAlarmVolume
        savedAlarmVolume = null
        if (toRestore != null) {
            try {
                val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                am?.setStreamVolume(AudioManager.STREAM_ALARM, toRestore, 0)
            } catch (_: Exception) {
            }
        }
        baselineVolumes = emptyMap()
    }

    private fun requestAlarmAudioFocus() {
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .build()
                audioFocusRequest = req
                am.requestAudioFocus(req)
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(null, AudioManager.STREAM_NOTIFICATION, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            }
        } catch (_: Exception) {
        }
    }

    private fun abandonAlarmAudioFocus() {
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
                audioFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(null)
            }
        } catch (_: Exception) {
        }
    }

    private fun playRawAudio(rawResId: Int, removeNotifOnComplete: Boolean) {
        releasePlayer()
        requestAlarmAudioFocus()
        try {
            val afd = resources.openRawResourceFd(rawResId)
            val player = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                )
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                setOnCompletionListener { stopPlaybackAndFinish(removeNotification = removeNotifOnComplete) }
                setOnErrorListener { _, _, _ ->
                    stopPlaybackAndFinish(removeNotification = removeNotifOnComplete)
                    true
                }
                prepare()
                start()
            }
            afd.close()
            mediaPlayer = player
        } catch (_: Exception) {
            stopPlaybackAndFinish(removeNotification = removeNotifOnComplete)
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

    private fun cancelVibration() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator.cancel()
            } else {
                @Suppress("DEPRECATION")
                val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                v.cancel()
            }
        } catch (_: Exception) {
        }
    }

    private fun ensureChannel() {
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

    private fun releasePlayer() {
        abandonAlarmAudioFocus()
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

    private fun stopPlaybackAndFinish(removeNotification: Boolean) {
        mainHandler.removeCallbacksAndMessages(null)
        unregisterVolumeButtonStopWatcher()
        cancelVibration()
        releasePlayer()
        if (isAdhanActive) {
            updateAdhanState(false, "")
        }
        currentIsAdhan = false

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(if (removeNotification) STOP_FOREGROUND_REMOVE else STOP_FOREGROUND_DETACH)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(removeNotification)
        }
        if (removeNotification) {
            try {
                val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                manager.cancel(NOTIF_ID_ADHAN)
            } catch (_: Exception) {
            }
        }
        stopSelf()
    }

    override fun onDestroy() {
        unregisterVolumeButtonStopWatcher()
        cancelVibration()
        releasePlayer()
        if (isAdhanActive) {
            updateAdhanState(false, "")
        }
        super.onDestroy()
    }
}
