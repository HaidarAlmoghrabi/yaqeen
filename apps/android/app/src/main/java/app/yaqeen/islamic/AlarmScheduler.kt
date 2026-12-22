package app.yaqeen.islamic

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray

object AlarmScheduler {
    private const val PREFS_NAME = "yaqeen_alarm_prefs"
    private const val KEY_EVENTS_JSON = "events_json"

    fun saveAndSchedule(context: Context, payloadJson: String) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val previousJson = prefs.getString(KEY_EVENTS_JSON, null)
        if (!previousJson.isNullOrBlank()) {
            cancelFromJson(context, previousJson)
        }
        prefs.edit().putString(KEY_EVENTS_JSON, payloadJson).apply()
        scheduleFromJson(context, payloadJson)
    }

    fun rescheduleSaved(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_EVENTS_JSON, null) ?: return
        scheduleFromJson(context, saved)
    }

    fun scheduleTestAlarm(context: Context, kind: String, voice: String, prayerLabel: String) {
        val triggerAt = System.currentTimeMillis() + 6_000L
        scheduleSingle(
            context = context,
            requestCode = 9991,
            triggerAtMs = triggerAt,
            kind = kind,
            prayerLabel = prayerLabel,
            timeText = "",
            mode = "sound",
            voice = voice,
            customTitle = "",
            customBody = "",
            openTarget = if (kind == "kursi") "kursi" else "home",
        )
    }

    private fun cancelFromJson(context: Context, json: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val id = obj.optInt("id", 2000 + i)
                val pi = buildPendingIntent(context, id, "", "", "", "", "", "", "", "", 0L)
                alarmManager.cancel(pi)
            }
        } catch (_: Exception) {
        }
    }

    private fun scheduleFromJson(context: Context, json: String) {
        val now = System.currentTimeMillis()
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                val triggerAtMs = obj.optLong("triggerAtMs", 0L)
                if (triggerAtMs <= now + 3_000L) continue
                scheduleSingle(
                    context = context,
                    requestCode = obj.optInt("id", 2000 + i),
                    triggerAtMs = triggerAtMs,
                    kind = obj.optString("kind", "adhan"),
                    prayerLabel = obj.optString("prayerLabel", "الصلاة"),
                    timeText = obj.optString("timeText", ""),
                    mode = obj.optString("mode", "sound"),
                    voice = obj.optString("voice", "haram"),
                    customTitle = obj.optString("customTitle", ""),
                    customBody = obj.optString("customBody", ""),
                    openTarget = obj.optString("openTarget", "home"),
                )
            }
        } catch (_: Exception) {
        }
    }

    private fun scheduleSingle(
        context: Context,
        requestCode: Int,
        triggerAtMs: Long,
        kind: String,
        prayerLabel: String,
        timeText: String,
        mode: String,
        voice: String,
        customTitle: String,
        customBody: String,
        openTarget: String,
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val operation = buildPendingIntent(
            context = context,
            requestCode = requestCode,
            kind = kind,
            prayerLabel = prayerLabel,
            timeText = timeText,
            mode = mode,
            voice = voice,
            customTitle = customTitle,
            customBody = customBody,
            openTarget = openTarget,
            triggerAtMs = triggerAtMs,
        )
        try {
            val showIntent = PendingIntent.getActivity(
                context,
                requestCode,
                Intent(context, MainActivity::class.java).apply {
                    putExtra("openTarget", openTarget)
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            alarmManager.setAlarmClock(
                AlarmManager.AlarmClockInfo(triggerAtMs, showIntent),
                operation,
            )
        } catch (_: SecurityException) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, operation)
            } else {
                alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, operation)
            }
        }
    }

    private fun buildPendingIntent(
        context: Context,
        requestCode: Int,
        kind: String,
        prayerLabel: String,
        timeText: String,
        mode: String,
        voice: String,
        customTitle: String,
        customBody: String,
        openTarget: String,
        triggerAtMs: Long,
    ): PendingIntent {
        val intent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            action = "app.yaqeen.islamic.PRAYER_ALARM_$requestCode"
            putExtra(AdhanPlaybackService.EXTRA_KIND, kind)
            putExtra(AdhanPlaybackService.EXTRA_PRAYER_LABEL, prayerLabel)
            putExtra(AdhanPlaybackService.EXTRA_TIME_TEXT, timeText)
            putExtra(AdhanPlaybackService.EXTRA_MODE, mode)
            putExtra(AdhanPlaybackService.EXTRA_VOICE, voice)
            putExtra(AdhanPlaybackService.EXTRA_CUSTOM_TITLE, customTitle)
            putExtra(AdhanPlaybackService.EXTRA_CUSTOM_BODY, customBody)
            putExtra(AdhanPlaybackService.EXTRA_OPEN_TARGET, openTarget)
            putExtra(AdhanPlaybackService.EXTRA_TRIGGER_AT_MS, triggerAtMs)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
