package `in`.firststore.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.location.*
import android.os.Bundle
import android.os.IBinder
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.google.gson.JsonObject
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.*
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import javax.inject.Inject

fun MainActivity.stopTracking() {
    stopService(Intent(this, TrackingService::class.java))
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainActivity.RiderApp(session: RoleSession, onHome: () -> Unit) {
    val signedIn by session.connected.collectAsState()
    val latestSocket by session.latestSocket.collectAsState()
    val position by TrackingService.position.collectAsState()
    val scope = rememberCoroutineScope()

    if (!signedIn) {
        BackHandler { onHome() }
        Scaffold(
            containerColor = FirstStoreColors.Background,
            topBar = {
                TopAppBar(
                    navigationIcon = {
                        IconButton(onClick = onHome) {
                            Icon(Icons.Outlined.Apps, contentDescription = "Switch Portal", tint = Color.White)
                        }
                    },
                    title = { Text("FirstStore Rider", fontWeight = FontWeight.Bold, color = Color.White) },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Brand600),
                )
            },
        ) { padding ->
            Box(Modifier.fillMaxSize().padding(padding)) {
                SignInCard(
                    title = "Rider Sign In",
                    subtitle = "Go online, accept live delivery offers, and track earnings.",
                    session = session,
                )
            }
        }
        return
    }

    var tab by remember { mutableIntStateOf(0) }
    var rider by remember { mutableStateOf<JsonObject?>(null) }
    var offers by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var activeDelivery by remember { mutableStateOf<JsonObject?>(null) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    suspend fun refreshAll() {
        runCatching { rider = session.profile().getAsJsonObject("rider") }
        runCatching { offers = session.get("offers").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
        runCatching { activeDelivery = session.get("active-delivery") }
    }

    LaunchedEffect(Unit) {
        session.listen()
        refreshAll()
    }
    LaunchedEffect(latestSocket) {
        if (latestSocket != null) refreshAll()
    }

    val isOnline = rider?.get("isOnline")?.asBoolean ?: false

    BackHandler {
        if (tab != 0) tab = 0 else onHome()
    }

    Scaffold(
        containerColor = FirstStoreColors.Background,
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onHome) {
                        Icon(Icons.Outlined.Apps, contentDescription = "Switch Portal", tint = Color.White)
                    }
                },
                title = {
                    Column {
                        Text("FirstStore Rider", fontWeight = FontWeight.Bold, color = Color.White)
                        Text(
                            rider?.get("name")?.asString ?: "Rider",
                            style = MaterialTheme.typography.labelSmall,
                            color = FirstStoreColors.Brand100,
                        )
                    }
                },
                actions = {
                    StatusPill(
                        text = if (isOnline) "ONLINE" else "OFFLINE",
                        containerColor = if (isOnline) FirstStoreColors.Brand100 else Color(0xFFF3F4F6),
                        contentColor = if (isOnline) FirstStoreColors.Brand700 else FirstStoreColors.TextSecondary,
                    )
                    Spacer(Modifier.width(12.dp))
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Brand600),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = FirstStoreColors.Surface) {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0; scope.launch { refreshAll() } },
                    icon = {
                        BadgedBox(badge = { if (offers.isNotEmpty()) Badge { Text("${offers.size}") } }) {
                            Icon(Icons.Outlined.TwoWheeler, contentDescription = "Dispatch")
                        }
                    },
                    label = { Text("Dispatch") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1; scope.launch { refreshAll() } },
                    icon = { Icon(Icons.Outlined.LocalShipping, contentDescription = "Delivery") },
                    label = { Text("Delivery") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Outlined.AccountBalanceWallet, contentDescription = "Earnings") },
                    label = { Text("Earnings") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = { Icon(Icons.Outlined.Person, contentDescription = "COD & Me") },
                    label = { Text("COD & Me") },
                )
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (tab) {
                0 -> RiderDispatchTab(
                    session = session,
                    isOnline = isOnline,
                    position = position,
                    offers = offers,
                    statusMessage = statusMessage,
                    onStatusMessage = { statusMessage = it },
                    onRefresh = { scope.launch { refreshAll() } },
                    onAccepted = {
                        tab = 1
                        scope.launch { refreshAll() }
                    },
                )

                1 -> RiderActiveDeliveryTab(
                    session = session,
                    activeData = activeDelivery,
                    position = position,
                    onRefresh = { scope.launch { refreshAll() } },
                )

                2 -> RiderEarningsTab(session = session)

                3 -> RiderCodAndProfileTab(
                    session = session,
                    rider = rider,
                    onStopTracking = { stopTracking() },
                    onRefresh = { scope.launch { refreshAll() } },
                )
            }
        }
    }
}

@Composable
private fun MainActivity.RiderDispatchTab(
    session: RoleSession,
    isOnline: Boolean,
    position: GeoPoint?,
    offers: List<JsonObject>,
    statusMessage: String?,
    onStatusMessage: (String?) -> Unit,
    onRefresh: () -> Unit,
    onAccepted: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        if (it[Manifest.permission.ACCESS_FINE_LOCATION] == true) {
            startForegroundService(Intent(this, TrackingService::class.java))
            onStatusMessage("GPS sharing started")
        } else {
            onStatusMessage("Precise location permission is required")
        }
    }

    val map = remember {
        org.osmdroid.config.Configuration.getInstance().userAgentValue = packageName
        MapView(this).apply { setMultiTouchControls(true); controller.setZoom(15.0) }
    }
    DisposableEffect(map) { onDispose { map.onDetach() } }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("Duty Status", fontWeight = FontWeight.Bold)
                        Text(if (isOnline) "Receiving order offers" else "Go online to receive offers", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                    }
                    Switch(
                        checked = isOnline,
                        onCheckedChange = { target ->
                            scope.launch {
                                val body = JsonObject().apply {
                                    addProperty("online", target)
                                    val pt = position ?: GeoPoint(28.5355, 77.2100)
                                    add("location", JsonObject().apply {
                                        addProperty("lat", pt.latitude)
                                        addProperty("lng", pt.longitude)
                                    })
                                }
                                runCatching {
                                    session.post("availability", body)
                                    onStatusMessage(if (target) "You are now Online" else "You are now Offline")
                                    onRefresh()
                                }.onFailure {
                                    onStatusMessage(it.friendlyMessage("Could not update availability"))
                                }
                            }
                        },
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            permission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
                        },
                        modifier = Modifier.weight(1f),
                    ) { Text("Start GPS") }
                    OutlinedButton(
                        onClick = { stopTracking(); onStatusMessage("GPS stopped") },
                        modifier = Modifier.weight(1f),
                    ) { Text("Stop GPS") }
                }
            }
        }

        Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface)) {
            Column {
                AndroidView(factory = { map }, modifier = Modifier.fillMaxWidth().height(200.dp)) {
                    position?.let { point -> it.controller.setCenter(point) }
                }
                Text("© OpenStreetMap contributors", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.TextSecondary, modifier = Modifier.padding(8.dp))
            }
        }

        if (statusMessage != null) {
            Text(statusMessage, color = FirstStoreColors.Brand700, style = MaterialTheme.typography.bodySmall)
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Pending Offers (${offers.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }

        if (offers.isEmpty()) {
            Text("No pending offers right now.", color = FirstStoreColors.TextSecondary)
        } else {
            offers.forEach { offer ->
                val orderId = offer.get("orderId")?.asString ?: ""
                val orderNumber = offer.get("orderNumber")?.asString ?: orderId.takeLast(6)
                val storeName = offer.get("storeName")?.asString ?: "Store"
                val dropArea = offer.get("dropArea")?.asString ?: "Customer"
                val payout = offer.get("payoutEstimate")?.asDouble ?: 0.0
                val cod = offer.get("codAmount")?.asDouble ?: 0.0

                Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(14.dp)) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("#$orderNumber • $storeName", fontWeight = FontWeight.Bold)
                            StatusPill("Payout ₹${payout.toInt()}")
                        }
                        Text("Drop: $dropArea", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                        if (cod > 0) Text("Collect COD: ₹${cod.toInt()}", color = FirstStoreColors.Warning, fontWeight = FontWeight.SemiBold)

                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = {
                                    scope.launch {
                                        runCatching {
                                            session.post("orders/$orderId/accept")
                                            onAccepted()
                                        }.onFailure { onStatusMessage(it.friendlyMessage("Could not accept offer")) }
                                    }
                                },
                                modifier = Modifier.weight(1f),
                            ) { Text("Accept") }
                            OutlinedButton(
                                onClick = {
                                    scope.launch {
                                        runCatching {
                                            session.post("orders/$orderId/reject")
                                            onRefresh()
                                        }.onFailure { onStatusMessage(it.friendlyMessage("Could not reject offer")) }
                                    }
                                },
                                modifier = Modifier.weight(1f),
                            ) { Text("Reject") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RiderActiveDeliveryTab(
    session: RoleSession,
    activeData: JsonObject?,
    position: GeoPoint?,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val orderEl = activeData?.get("order")
    if (orderEl == null || orderEl.isJsonNull) {
        Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("No active delivery", fontWeight = FontWeight.Bold)
                Text("Accept an offer on the Dispatch tab to start.", color = FirstStoreColors.TextSecondary)
                TextButton(onClick = onRefresh) { Text("Refresh") }
            }
        }
        return
    }

    val order = orderEl.asJsonObject
    val orderId = order.get("_id")?.asString ?: ""
    val orderNumber = order.get("orderNumber")?.asString ?: orderId.takeLast(6)
    val step = activeData.get("step")?.asString ?: "go_to_store"
    val codDue = activeData.get("codAmountDue")?.asDouble ?: 0.0
    val storeName = order.getAsJsonObject("storeId")?.get("name")?.asString ?: "Store"
    val addr = order.getAsJsonObject("deliveryAddress")
    val dropText = listOfNotNull(addr?.get("house")?.asString, addr?.get("street")?.asString, addr?.get("city")?.asString).joinToString(", ")

    var handoverCode by remember { mutableStateOf("") }
    var deliveryOtp by remember { mutableStateOf("") }
    var overrideReason by remember { mutableStateOf("") }
    var showOverride by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Order #$orderNumber", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    StatusPill(step.replace('_', ' ').uppercase())
                }
                Text("Pickup: $storeName", color = FirstStoreColors.TextSecondary)
                Text("Drop: $dropText", color = FirstStoreColors.TextSecondary)
                if (codDue > 0) {
                    Text("Collect COD: ₹${codDue.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Warning)
                }
            }
        }

        when (step) {
            "go_to_store" -> {
                Button(
                    onClick = {
                        scope.launch {
                            error = null
                            runCatching { session.post("orders/$orderId/arrived-store"); onRefresh() }
                                .onFailure { error = it.friendlyMessage() }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) { Text("Arrived at Store") }
            }

            "enter_handover" -> {
                OutlinedTextField(handoverCode, { if (it.length <= 4) handoverCode = it }, label = { Text("4-digit Store Handover Code") }, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        scope.launch {
                            error = null
                            val body = JsonObject().apply { addProperty("handoverCode", handoverCode.trim()) }
                            runCatching { session.post("orders/$orderId/pickup", body); onRefresh() }
                                .onFailure { error = it.friendlyMessage() }
                        }
                    },
                    enabled = handoverCode.length == 4,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) { Text("Confirm Pickup") }
            }

            "go_to_customer" -> {
                Button(
                    onClick = {
                        scope.launch {
                            error = null
                            val pt = position ?: GeoPoint(addr?.get("lat")?.asDouble ?: 28.5355, addr?.get("lng")?.asDouble ?: 77.2100)
                            val body = JsonObject().apply {
                                addProperty("lat", pt.latitude)
                                addProperty("lng", pt.longitude)
                            }
                            runCatching { session.post("orders/$orderId/arrived-customer", body); onRefresh() }
                                .onFailure {
                                    error = it.friendlyMessage()
                                    showOverride = true
                                }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) { Text("Arrived at Customer") }

                if (showOverride) {
                    OutlinedTextField(overrideReason, { overrideReason = it }, label = { Text("Geofence override reason") }, modifier = Modifier.fillMaxWidth())
                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                val pt = position ?: GeoPoint(28.5355, 77.2100)
                                val body = JsonObject().apply {
                                    addProperty("lat", pt.latitude)
                                    addProperty("lng", pt.longitude)
                                    addProperty("override", true)
                                    addProperty("reason", overrideReason.trim().ifBlank { "Poor GPS signal" })
                                }
                                runCatching { session.post("orders/$orderId/arrived-customer", body); onRefresh() }
                                    .onFailure { error = it.friendlyMessage() }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Submit Geofence Override") }
                }
            }

            "enter_delivery_otp" -> {
                OutlinedTextField(deliveryOtp, { if (it.length <= 4) deliveryOtp = it }, label = { Text("4-digit Customer Delivery OTP") }, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        scope.launch {
                            error = null
                            val body = JsonObject().apply {
                                addProperty("deliveryOtp", deliveryOtp.trim())
                                if (codDue > 0) addProperty("codAmount", codDue)
                            }
                            runCatching { session.post("orders/$orderId/deliver", body); onRefresh() }
                                .onFailure { error = it.friendlyMessage() }
                        }
                    },
                    enabled = deliveryOtp.length == 4,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) { Text("Complete Delivery") }
            }
        }

        if (error != null) Text(error!!, color = FirstStoreColors.Danger)
    }
}

@Composable
private fun RiderEarningsTab(session: RoleSession) {
    var range by remember { mutableStateOf("today") }
    var data by remember { mutableStateOf<JsonObject?>(null) }

    LaunchedEffect(range) {
        runCatching { data = session.get("earnings?range=$range") }
    }

    val totals = data?.getAsJsonObject("totals")
    val items = data?.getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()

    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("today" to "Today", "week" to "This Week", "month" to "This Month").forEach { (key, label) ->
                FilterChip(selected = range == key, onClick = { range = key }, label = { Text(label) })
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Total Earned", "₹${totals?.get("total")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Trips", "${totals?.get("tripCount")?.asInt ?: 0}", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Delivery Fees", "₹${totals?.get("deliveryFee")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Tips", "₹${totals?.get("tip")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
        }

        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(items) { item ->
                val ordNum = item.getAsJsonObject("orderId")?.get("orderNumber")?.asString ?: "Trip"
                val total = item.get("total")?.asDouble ?: 0.0
                Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(12.dp)) {
                    Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("#$ordNum", fontWeight = FontWeight.SemiBold)
                        Text("₹${total.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Brand700)
                    }
                }
            }
        }
    }
}

@Composable
private fun RiderCodAndProfileTab(
    session: RoleSession,
    rider: JsonObject?,
    onStopTracking: () -> Unit,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var ledger by remember { mutableStateOf<JsonObject?>(null) }
    var amount by remember { mutableStateOf("") }
    var depositedTo by remember { mutableStateOf("Malviya Nagar Hub") }
    var ref by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        runCatching { ledger = session.get("cod-ledger") }
    }

    val cashHeld = ledger?.get("cashHeld")?.asDouble ?: 0.0
    val codLimit = ledger?.get("codLimit")?.asDouble ?: 5000.0

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(rider?.get("name")?.asString ?: "Rider", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("${rider?.get("phone")?.asString ?: ""} • ${rider?.get("vehicleNumber")?.asString ?: ""}", color = FirstStoreColors.TextSecondary)
                Text("Status: ${rider?.get("status")?.asString ?: ""} • Rating: ${rider?.get("rating")?.asDouble ?: 5.0}", style = MaterialTheme.typography.bodySmall)
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("COD Cash Held", fontWeight = FontWeight.Bold)
                Text("₹${cashHeld.toInt()} / ₹${codLimit.toInt()}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = FirstStoreColors.Brand700)
                LinearProgressIndicator(progress = { (cashHeld / codLimit).toFloat().coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())

                OutlinedTextField(amount, { amount = it }, label = { Text("Deposit amount (₹)") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(depositedTo, { depositedTo = it }, label = { Text("Deposited to") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(ref, { ref = it }, label = { Text("Reference / Receipt #") }, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        scope.launch {
                            msg = null
                            val amt = amount.toDoubleOrNull() ?: 0.0
                            val body = JsonObject().apply {
                                addProperty("amount", amt)
                                addProperty("depositedTo", depositedTo.trim())
                                if (ref.isNotBlank()) addProperty("reference", ref.trim())
                            }
                            runCatching {
                                session.post("cod-deposit", body, idempotent = true)
                                amount = ""
                                ref = ""
                                msg = "COD deposit recorded"
                                ledger = session.get("cod-ledger")
                                onRefresh()
                            }.onFailure { msg = it.friendlyMessage("Deposit failed") }
                        }
                    },
                    enabled = (amount.toDoubleOrNull() ?: 0.0) > 0,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Record COD Deposit") }
                if (msg != null) Text(msg!!, color = FirstStoreColors.Brand700, style = MaterialTheme.typography.bodySmall)
            }
        }

        OutlinedButton(
            onClick = {
                scope.launch {
                    onStopTracking()
                    runCatching { session.logout() }
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Sign out", color = FirstStoreColors.Danger) }
    }
}

@AndroidEntryPoint
class TrackingService : Service(), LocationListener {
    companion object {
        val position = kotlinx.coroutines.flow.MutableStateFlow<GeoPoint?>(null)
    }

    @Inject lateinit var sessions: SessionManager
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val manager by lazy { getSystemService(LocationManager::class.java) }

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val channel = NotificationChannel("gps", "Location sharing", NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        startForeground(
            1,
            Notification.Builder(this, "gps")
                .setContentTitle("FirstStore is sharing your location")
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentIntent(
                    PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
                )
                .build(),
        )
        try {
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000L, 0f, this)
        } catch (_: SecurityException) {
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onLocationChanged(location: Location) {
        val riderSession = sessions.rider
        if (!riderSession.connected.value) {
            stopSelf()
            return
        }
        position.value = GeoPoint(location)
        scope.launch {
            runCatching { riderSession.ping(location.latitude, location.longitude) }
                .onFailure { riderSession.event.value = "Location update failed" }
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
