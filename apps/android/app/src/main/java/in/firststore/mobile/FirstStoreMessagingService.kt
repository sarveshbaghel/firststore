package `in`.firststore.mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.google.gson.JsonObject
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

object FirstStoreChannels {
    const val PARTNER_ORDERS = "partner_orders"
    const val RIDER_OFFERS = "rider_offers"
    const val CUSTOMER_UPDATES = "customer_updates"

    fun ensure(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channels = listOf(
            NotificationChannel(
                PARTNER_ORDERS,
                context.getString(R.string.channel_partner_orders),
                NotificationManager.IMPORTANCE_HIGH,
            ).apply { description = "Incoming orders requiring store acceptance" },
            NotificationChannel(
                RIDER_OFFERS,
                context.getString(R.string.channel_rider_offers),
                NotificationManager.IMPORTANCE_HIGH,
            ).apply { description = "New delivery dispatch offers for riders" },
            NotificationChannel(
                CUSTOMER_UPDATES,
                context.getString(R.string.channel_customer_updates),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply { description = "Live order packing, dispatch, and delivery updates" },
        )
        channels.forEach { nm.createNotificationChannel(it) }
    }
}

@AndroidEntryPoint
class FirstStoreMessagingService : FirebaseMessagingService() {
    @Inject lateinit var sessions: SessionManager
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        serviceScope.launch {
            val body = JsonObject().apply {
                addProperty("token", token)
                addProperty("platform", "android")
            }
            listOf(sessions.customer, sessions.partner, sessions.rider).forEach { s ->
                if (s.connected.value) {
                    runCatching { s.post("device-token", body) }
                }
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        FirstStoreChannels.ensure(this)

        val data = message.data
        val portal = data["portal"] ?: "customer"
        val orderId = data["orderId"] ?: ""
        val channelId = when (portal) {
            "partner" -> FirstStoreChannels.PARTNER_ORDERS
            "rider" -> FirstStoreChannels.RIDER_OFFERS
            else -> FirstStoreChannels.CUSTOMER_UPDATES
        }

        val title = message.notification?.title ?: data["title"] ?: "FirstStore"
        val body = message.notification?.body ?: data["body"] ?: "You have a new update"

        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("extra_portal", portal)
            if (orderId.isNotBlank()) putExtra("extra_order_id", orderId)
        }
        val pi = PendingIntent.getActivity(
            this,
            (portal + orderId).hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notif = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setPriority(
                if (channelId == FirstStoreChannels.CUSTOMER_UPDATES) {
                    NotificationCompat.PRIORITY_DEFAULT
                } else {
                    NotificationCompat.PRIORITY_HIGH
                }
            )
            .setContentIntent(pi)
            .build()

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notif)
    }
}
