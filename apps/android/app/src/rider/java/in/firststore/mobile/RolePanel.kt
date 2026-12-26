package `in`.firststore.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.location.*
import android.os.Bundle
import android.os.IBinder
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.*
import org.osmdroid.views.MapView
import org.osmdroid.util.GeoPoint
import javax.inject.Inject

fun MainActivity.stopTracking() { stopService(Intent(this, TrackingService::class.java)) }

@Composable
fun MainActivity.RolePanel(session: Session) {
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        if (it[Manifest.permission.ACCESS_FINE_LOCATION] == true)
            startForegroundService(Intent(this, TrackingService::class.java))
        else session.event.value = "Precise location is required"
    }
    val map = remember {
        org.osmdroid.config.Configuration.getInstance().userAgentValue = packageName
        MapView(this).apply { setMultiTouchControls(true); controller.setZoom(15.0) }
    }
    DisposableEffect(map) { onDispose { map.onDetach() } }
    val position by TrackingService.position.collectAsState()
    AndroidView(factory = { map }, modifier = Modifier.fillMaxWidth().height(260.dp)) {
        position?.let { point -> it.controller.setCenter(point) }
    }
    Text("© OpenStreetMap contributors")
    Button(onClick = { permission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION,
        Manifest.permission.ACCESS_FINE_LOCATION)) }) { Text("Start sharing location") }
    TextButton(onClick = { stopTracking() }) { Text("Stop sharing") }
}

@AndroidEntryPoint
class TrackingService : Service(), LocationListener {
    companion object { val position = kotlinx.coroutines.flow.MutableStateFlow<GeoPoint?>(null) }
    @Inject lateinit var session: Session
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val manager by lazy { getSystemService(LocationManager::class.java) }
    override fun onBind(intent: Intent?): IBinder? = null
    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val channel = NotificationChannel("gps","Location sharing",NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        startForeground(1, Notification.Builder(this,"gps").setContentTitle("FirstStore is sharing your location")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentIntent(PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)).build())
        try { manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000L, 0f, this) }
        catch (_: SecurityException) { stopSelf() }
        return START_NOT_STICKY
    }
    override fun onLocationChanged(location: Location) {
        if (!session.connected.value) { stopSelf(); return }
        position.value = GeoPoint(location)
        scope.launch {
            runCatching { session.ping(location.latitude,location.longitude) }
                .onFailure { session.event.value = "Location update failed" }
        }
    }
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    override fun onDestroy() {
        manager.removeUpdates(this)
        position.value = null
        scope.cancel()
        super.onDestroy()
    }
}
