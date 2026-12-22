package app.yaqeen.islamic

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class PrayerAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val triggerAtMs = intent.getLongExtra(AdhanPlaybackService.EXTRA_TRIGGER_AT_MS, 0L)
        // Ignore stale alarms delivered more than 3 minutes late (e.g. after device wake/doze)
        if (triggerAtMs > 0L && System.currentTimeMillis() - triggerAtMs > 3 * 60_000L) {
            return
        }
        val serviceIntent = Intent(context, AdhanPlaybackService::class.java).apply {
            action = AdhanPlaybackService.ACTION_PLAY
            putExtra(
                AdhanPlaybackService.EXTRA_KIND,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_KIND) ?: "adhan",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_PRAYER_LABEL,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_PRAYER_LABEL) ?: "الصلاة",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_TIME_TEXT,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_TIME_TEXT) ?: "",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_MODE,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_MODE) ?: "sound",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_VOICE,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_VOICE) ?: "haram",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_CUSTOM_TITLE,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_CUSTOM_TITLE) ?: "",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_CUSTOM_BODY,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_CUSTOM_BODY) ?: "",
            )
            putExtra(
                AdhanPlaybackService.EXTRA_OPEN_TARGET,
                intent.getStringExtra(AdhanPlaybackService.EXTRA_OPEN_TARGET) ?: "home",
            )
        }
        try {
            ContextCompat.startForegroundService(context, serviceIntent)
        } catch (_: Exception) {
        }
    }
}
