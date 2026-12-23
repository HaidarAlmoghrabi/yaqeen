package app.yaqeen.islamic

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class YaqeenMessagingService : FirebaseMessagingService() {

    companion object {
        private const val PREFS_NAME = "yaqeen_push_prefs"
        private const val KEY_FCM_TOKEN = "fcm_token"
        private const val CHANNEL_ID = "yaqeen_prayer_alerts"

        @Volatile
        var onTokenUpdated: ((String) -> Unit)? = null

        fun getSavedToken(context: Context): String {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_FCM_TOKEN, "")
                .orEmpty()
        }

        fun saveToken(context: Context, token: String) {
            if (token.isBlank()) return
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FCM_TOKEN, token)
                .apply()
            onTokenUpdated?.invoke(token)
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        saveToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: "🕌 تطبيق يقين"
        val body = message.notification?.body ?: message.data["body"] ?: return

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "تنبيهات الصلاة والأذان والورد",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "إشعارات تطبيق يقين وتنبيهات الصلاة"
                enableVibration(true)
            }
            manager.createNotificationChannel(channel)
        }

        val receiptId = message.data["receiptId"].orEmpty()
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (receiptId.isNotBlank()) {
                putExtra("receiptId", receiptId)
            }
        }
        val pi = PendingIntent.getActivity(
            this,
            5001,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val largeIcon = BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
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

        val notifId = (System.currentTimeMillis() and 0x7FFFFFFF).toInt()
        manager.notify(notifId, notification)
    }
}
