package `in`.firststore.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.location.*
import android.os.Bundle
import android.os.IBinder
import android.os.PowerManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import coil.compose.AsyncImage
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

    var tab by rememberSaveable { mutableIntStateOf(0) }
    var showKyc by rememberSaveable { mutableStateOf(false) }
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
    val riderStatus = rider?.get("status")?.asString ?: "pending_kyc"
    val hasActiveDelivery = activeDelivery?.get("order")?.let { !it.isJsonNull } == true

    BackHandler {
        when {
            showKyc -> showKyc = false
            tab != 0 -> tab = 0
            else -> onHome()
        }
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
                    onClick = { showKyc = false; tab = 3 },
                    icon = { Icon(Icons.Outlined.Person, contentDescription = "Profile") },
                    label = { Text("Profile") },
                )
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            if (showKyc) {
                RiderKycScreen(
                    session = session,
                    rider = rider,
                    onBack = { showKyc = false },
                    onSubmitted = {
                        showKyc = false
                        scope.launch { refreshAll() }
                    },
                )
            } else {
                when (tab) {
                    0 -> RiderDispatchTab(
                        session = session,
                        isOnline = isOnline,
                        riderStatus = riderStatus,
                        position = position,
                        activeData = activeDelivery,
                        offers = offers,
                        statusMessage = statusMessage,
                        onStatusMessage = { statusMessage = it },
                        onOpenKyc = { showKyc = true },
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

                    2 -> RiderEarningsAndCodTab(
                        session = session,
                        onRefresh = { scope.launch { refreshAll() } },
                    )

                    3 -> RiderProfileTab(
                        session = session,
                        rider = rider,
                        hasActiveDelivery = hasActiveDelivery,
                        onOpenKyc = { showKyc = true },
                        onStopTracking = { stopTracking() },
                        onRefresh = { scope.launch { refreshAll() } },
                    )
                }
            }
        }
    }
}

@Composable
private fun MainActivity.RiderDispatchTab(
    session: RoleSession,
    isOnline: Boolean,
    riderStatus: String,
    position: GeoPoint?,
    activeData: JsonObject?,
    offers: List<JsonObject>,
    statusMessage: String?,
    onStatusMessage: (String?) -> Unit,
    onOpenKyc: () -> Unit,
    onRefresh: () -> Unit,
    onAccepted: () -> Unit,
) {
    val isApproved = riderStatus == "approved" || riderStatus == "active"
    val scope = rememberCoroutineScope()
    var userPanning by remember { mutableStateOf(false) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        if (it[Manifest.permission.ACCESS_FINE_LOCATION] == true || it[Manifest.permission.ACCESS_COARSE_LOCATION] == true) {
            startForegroundService(Intent(this, TrackingService::class.java))
            onStatusMessage("GPS sharing started")
        } else {
            onStatusMessage("Location permission is required to go online and share live delivery location.")
        }
    }

    val activeOrder = activeData?.get("order")?.takeIf { !it.isJsonNull }?.asJsonObject
    val activeStep = activeData?.get("step")?.asString ?: "go_to_store"
    val storeCoords = activeOrder?.getAsJsonObject("storeId")?.getAsJsonObject("location")?.getAsJsonArray("coordinates")
    val dropAddr = activeOrder?.getAsJsonObject("deliveryAddress")

    val riderPins = buildList {
        position?.let { pt ->
            add(MapPin("rider", pt.latitude, pt.longitude, "You", colorHex = android.graphics.Color.parseColor("#2563EB")))
        }
        if (storeCoords != null && storeCoords.size() >= 2) {
            add(MapPin("store", storeCoords[1].asDouble, storeCoords[0].asDouble, "Pickup Store", colorHex = android.graphics.Color.parseColor("#1F7A4D")))
        }
        val dLat = dropAddr?.get("lat")?.asDouble
        val dLng = dropAddr?.get("lng")?.asDouble
        if (dLat != null && dLng != null && !isFallbackCoords(dLat, dLng)) {
            add(MapPin("drop", dLat, dLng, "Customer Drop", colorHex = android.graphics.Color.parseColor("#F5A623")))
        }
    }

    val navTarget = when {
        activeOrder != null && (activeStep == "go_to_store" || activeStep == "enter_handover") && storeCoords != null && storeCoords.size() >= 2 ->
            GeoPoint(storeCoords[1].asDouble, storeCoords[0].asDouble) to (activeOrder.getAsJsonObject("storeId")?.get("name")?.asString ?: "Store")
        activeOrder != null && dropAddr?.get("lat")?.asDouble != null && dropAddr.get("lng")?.asDouble != null ->
            GeoPoint(dropAddr.get("lat").asDouble, dropAddr.get("lng").asDouble) to "Customer Drop"
        else -> null
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Duty Status", fontWeight = FontWeight.Bold)
                        Text(
                            when {
                                !isApproved -> "Complete KYC approval ($riderStatus) to go online"
                                isOnline -> "Receiving order offers"
                                else -> "Go online to receive offers"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = FirstStoreColors.TextSecondary,
                        )
                    }
                    Switch(
                        checked = isOnline,
                        enabled = isApproved || isOnline,
                        onCheckedChange = { target ->
                            scope.launch {
                                if (!target) {
                                    val body = JsonObject().apply { addProperty("online", false) }
                                    runCatching {
                                        session.post("availability", body)
                                        stopTracking()
                                        onStatusMessage("You are now Offline (GPS stopped)")
                                        onRefresh()
                                    }.onFailure { onStatusMessage(it.friendlyMessage("Could not go offline")) }
                                    return@launch
                                }

                                val pt = position ?: fetchCurrentLocation(this@RiderDispatchTab)
                                if (pt == null) {
                                    onStatusMessage("GPS location is required to go online. Grant Location permission and turn on GPS.")
                                    permission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
                                    return@launch
                                }
                                startForegroundService(Intent(this@RiderDispatchTab, TrackingService::class.java))
                                val body = JsonObject().apply {
                                    addProperty("online", true)
                                    add("location", JsonObject().apply {
                                        addProperty("lat", pt.latitude)
                                        addProperty("lng", pt.longitude)
                                    })
                                }
                                runCatching {
                                    session.post("availability", body)
                                    onStatusMessage("You are now Online")
                                    onRefresh()
                                }.onFailure {
                                    onStatusMessage(it.friendlyMessage("Could not go online"))
                                }
                            }
                        },
                    )
                }

                if (!isApproved) {
                    FirstStoreOutlineButton(
                        text = if (riderStatus == "under_review") "View KYC Status (Under Review)" else "Complete KYC to Go Online",
                        onClick = onOpenKyc,
                        modifier = Modifier.fillMaxWidth(),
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

        OsmMapView(
            pins = riderPins,
            centerTarget = position,
            autoFitPins = riderPins.size >= 2,
            userPanning = userPanning,
            onUserPan = { userPanning = true },
            routePoints = riderPins.map { GeoPoint(it.lat, it.lng) },
            modifier = Modifier.fillMaxWidth().height(230.dp),
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            FirstStoreOutlineButton(
                text = "Recenter",
                onClick = { userPanning = false },
                modifier = Modifier.weight(1f),
            )
            if (navTarget != null) {
                FirstStorePrimaryButton(
                    text = "Navigate",
                    onClick = {
                        openExternalNavigation(this@RiderDispatchTab, navTarget.first.latitude, navTarget.first.longitude, navTarget.second)
                    },
                    modifier = Modifier.weight(1f),
                )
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
                val expiresAt = offer.get("expiresAt")?.asString
                        var secsLeft by remember(orderId, expiresAt) { mutableIntStateOf(20) }
                        LaunchedEffect(orderId, expiresAt) {
                            val targetMs = runCatching { java.time.Instant.parse(expiresAt).toEpochMilli() }.getOrDefault(System.currentTimeMillis() + 20_000L)
                            while (true) {
                                val rem = ((targetMs - System.currentTimeMillis()) / 1000L).toInt().coerceAtLeast(0)
                                secsLeft = rem
                                if (rem == 0) break
                                delay(1000L)
                            }
                        }

                        FirstStoreCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("#$orderNumber • $storeName", fontWeight = FontWeight.Bold)
                                StatusPill("Payout ₹${payout.toInt()} • ${secsLeft}s")
                            }
                            Spacer(Modifier.height(4.dp))
                            Text("Drop: $dropArea", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                            if (cod > 0) Text("Collect COD: ₹${cod.toInt()}", color = FirstStoreColors.Accent, fontWeight = FontWeight.SemiBold)
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                FirstStorePrimaryButton(
                                    text = "Accept",
                                    modifier = Modifier.weight(1f),
                                    onClick = {
                                        scope.launch {
                                            runCatching { session.post("orders/$orderId/accept"); onAccepted() }
                                                .onFailure { onStatusMessage(it.friendlyMessage("Could not accept offer")) }
                                        }
                                    },
                                )
                                OutlinedButton(
                                    onClick = {
                                        scope.launch {
                                            runCatching { session.post("orders/$orderId/reject"); onRefresh() }
                                                .onFailure { onStatusMessage(it.friendlyMessage("Could not reject offer")) }
                                        }
                                    },
                                    modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                                ) { Text("Reject", color = FirstStoreColors.Error) }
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
    val storeObj = order.getAsJsonObject("storeId")
    val storeName = storeObj?.get("name")?.asString ?: "Store"
    val storePhone = storeObj?.get("phone")?.asString
    val customerPhone = order.get("customerPhone")?.asString
    val addr = order.getAsJsonObject("deliveryAddress")
    val dropText = listOfNotNull(addr?.get("house")?.asString, addr?.get("street")?.asString, addr?.get("city")?.asString).joinToString(", ")

    var handoverCode by remember { mutableStateOf("") }
    var deliveryOtp by remember { mutableStateOf("") }
    var overrideReason by remember { mutableStateOf("") }
    var showOverride by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Delivery step indicator
        val stageIdx = when (step) {
            "go_to_store" -> 0
            "enter_handover" -> 1
            "go_to_customer" -> 2
            else -> 3
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("1. Store", "2. Handover", "3. Customer", "4. OTP").forEachIndexed { idx, label ->
                Box(
                    Modifier
                        .weight(1f)
                        .clip(FirstStoreShapes.Pill)
                        .background(if (stageIdx >= idx) FirstStoreColors.Primary else FirstStoreColors.Mint)
                        .padding(vertical = 6.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(label, style = MaterialTheme.typography.labelSmall, color = if (stageIdx >= idx) Color.White else FirstStoreColors.Pressed)
                }
            }
        }

        FirstStoreCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Order #$orderNumber", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                StatusPill(step.replace('_', ' ').uppercase())
            }
            Spacer(Modifier.height(4.dp))
            Text("Pickup: $storeName", color = FirstStoreColors.Secondary)
            Text("Drop: $dropText", color = FirstStoreColors.Secondary)
            if (codDue > 0) {
                Spacer(Modifier.height(4.dp))
                Text("Collect COD: ₹${codDue.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Accent)
            }
            val dialPhone = if (stageIdx <= 1) storePhone else customerPhone
            if (!dialPhone.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                val dialCtx = androidx.compose.ui.platform.LocalContext.current
                FirstStoreOutlineButton(
                    text = if (stageIdx <= 1) "Call Store" else "Call Customer",
                    onClick = { dialCtx.startActivity(Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:$dialPhone"))) },
                    modifier = Modifier.fillMaxWidth(),
                )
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
                val context = androidx.compose.ui.platform.LocalContext.current
                val dLat = addr?.get("lat")?.asDouble
                val dLng = addr?.get("lng")?.asDouble
                if (dLat != null && dLng != null && !isFallbackCoords(dLat, dLng)) {
                    FirstStoreOutlineButton(
                        text = "Navigate to Customer",
                        onClick = { openExternalNavigation(context, dLat, dLng, "Customer Drop") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Button(
                    onClick = {
                        scope.launch {
                            error = null
                            val pt = position ?: fetchCurrentLocation(context)
                            if (pt == null) {
                                error = "Waiting for real GPS lock. Enable Location and try again."
                                return@launch
                            }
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
                                val pt = position ?: fetchCurrentLocation(context)
                                if (pt == null) {
                                    error = "Waiting for real GPS lock. Enable Location and try again."
                                    return@launch
                                }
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
private fun RiderEarningsAndCodTab(
    session: RoleSession,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var range by rememberSaveable { mutableStateOf("today") }
    var data by remember { mutableStateOf<JsonObject?>(null) }
    var ledger by remember { mutableStateOf<JsonObject?>(null) }
    var amount by remember { mutableStateOf("") }
    var depositedTo by remember { mutableStateOf("") }
    var ref by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(range) {
        runCatching { data = session.get("earnings?range=$range") }
    }
    LaunchedEffect(Unit) {
        runCatching { ledger = session.get("cod-ledger") }
    }

    val totals = data?.getAsJsonObject("totals")
    val items = data?.getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()
    val cashHeld = ledger?.get("cashHeld")?.asDouble ?: 0.0
    val codLimit = ledger?.get("codLimit")?.asDouble ?: 5000.0
    val entries = ledger?.getAsJsonArray("entries")?.map { it.asJsonObject } ?: emptyList()

    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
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

        FirstStoreCard {
            Text("COD Cash Held", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text("₹${cashHeld.toInt()} / ₹${codLimit.toInt()}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = FirstStoreColors.Primary)
            Spacer(Modifier.height(6.dp))
            LinearProgressIndicator(progress = { (cashHeld / codLimit).toFloat().coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))

            FirstStoreInput(amount, { amount = it }, "Deposit amount (₹)")
            Spacer(Modifier.height(6.dp))
            FirstStoreInput(depositedTo, { depositedTo = it }, "Deposited to (Hub / Bank)")
            Spacer(Modifier.height(6.dp))
            FirstStoreInput(ref, { ref = it }, "Reference / Receipt # (optional)")
            Spacer(Modifier.height(8.dp))
            FirstStorePrimaryButton(
                text = "Record COD Deposit",
                enabled = (amount.toDoubleOrNull() ?: 0.0) > 0 && depositedTo.trim().length >= 2,
                modifier = Modifier.fillMaxWidth(),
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
            )
            if (msg != null) {
                Spacer(Modifier.height(6.dp))
                Text(msg!!, color = FirstStoreColors.Pressed, style = MaterialTheme.typography.bodySmall)
            }
        }

        if (entries.isNotEmpty()) {
            Text("COD Ledger", style = MaterialTheme.typography.titleMedium)
            entries.take(10).forEach { entry ->
                val eType = entry.get("type")?.asString ?: "entry"
                val eAmt = entry.get("amount")?.asDouble ?: 0.0
                FirstStoreCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(eType.replace('_', ' ').uppercase(), style = MaterialTheme.typography.labelSmall)
                        Text("₹${eAmt.toInt()}", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        if (items.isNotEmpty()) {
            Text("Recent Trips", style = MaterialTheme.typography.titleMedium)
            items.take(15).forEach { item ->
                val ordNum = item.getAsJsonObject("orderId")?.get("orderNumber")?.asString ?: "Trip"
                val total = item.get("total")?.asDouble ?: 0.0
                FirstStoreCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("#$ordNum", fontWeight = FontWeight.SemiBold)
                        Text("₹${total.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Primary)
                    }
                }
            }
        }
    }
}

@Composable
private fun RiderProfileTab(
    session: RoleSession,
    rider: JsonObject?,
    hasActiveDelivery: Boolean,
    onOpenKyc: () -> Unit,
    onStopTracking: () -> Unit,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val name = rider?.get("name")?.asString ?: "Rider"
    val riderCode = rider?.get("riderCode")?.asString ?: ""
    val phone = rider?.get("phone")?.asString ?: ""
    val email = rider?.get("email")?.asString ?: ""
    val photoUrl = rider?.get("photoUrl")?.asString
    val rating = rider?.get("rating")?.asDouble ?: 4.8
    val status = rider?.get("status")?.asString ?: "pending_kyc"
    val vehicleType = rider?.get("vehicleType")?.asString ?: "bike"
    val vehicleNumber = rider?.get("vehicleNumber")?.asString ?: "Not set"
    val payout = rider?.getAsJsonObject("payout")
    val docs = rider?.getAsJsonArray("documents")?.map { it.asJsonObject } ?: emptyList()

    var city by remember(rider) { mutableStateOf(rider?.get("city")?.asString ?: "") }
    var upiId by remember(rider) { mutableStateOf(payout?.get("upiId")?.asString ?: "") }
    var bankAccount by remember { mutableStateOf("") }
    var bankIfsc by remember(rider) { mutableStateOf(payout?.get("bankIfsc")?.asString ?: "") }
    var saving by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }
    var infoDialogTitle by remember { mutableStateOf<String?>(null) }
    var infoDialogBody by remember { mutableStateOf<String?>(null) }
    var confirmLogout by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Profile Header
        FirstStoreCard {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(CircleShape)
                        .background(FirstStoreColors.Mint),
                    contentAlignment = Alignment.Center,
                ) {
                    if (!photoUrl.isNullOrBlank()) {
                        AsyncImage(model = photoUrl, contentDescription = "Rider photo", contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                    } else {
                        val initials = name.split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }.ifBlank { "R" }
                        Text(initials, style = MaterialTheme.typography.titleMedium, color = FirstStoreColors.Primary, fontWeight = FontWeight.Bold)
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(name, style = MaterialTheme.typography.titleMedium)
                        StatusPill(status.replace('_', ' ').uppercase())
                    }
                    Text("$riderCode • ★ $rating", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                    if (phone.isNotBlank()) Text(phone, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                    if (email.isNotBlank()) Text(email, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                }
            }
        }

        // Editable City & Payout Details (uses PATCH /v1/rider/profile)
        FirstStoreCard {
            Text("Personal & Payout Details", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            FirstStoreInput(city, { city = it }, "City", leadingIcon = Icons.Outlined.LocationCity)
            Spacer(Modifier.height(8.dp))
            FirstStoreInput(upiId, { upiId = it }, "UPI ID", leadingIcon = Icons.Outlined.AccountBalanceWallet)
            Spacer(Modifier.height(8.dp))
            val maskedAcc = payout?.get("bankAccount")?.asString ?: ""
            FirstStoreInput(
                value = bankAccount,
                onValueChange = { bankAccount = it },
                label = if (maskedAcc.isNotBlank()) "Bank Account ($maskedAcc)" else "Bank Account Number",
                leadingIcon = Icons.Outlined.AccountBalance,
            )
            Spacer(Modifier.height(8.dp))
            FirstStoreInput(bankIfsc, { bankIfsc = it.uppercase() }, "Bank IFSC", leadingIcon = Icons.Outlined.Numbers)
            Spacer(Modifier.height(10.dp))
            FirstStorePrimaryButton(
                text = "Save Profile & Payout",
                loading = saving,
                modifier = Modifier.fillMaxWidth(),
                onClick = {
                    scope.launch {
                        saving = true
                        msg = null
                        val body = JsonObject().apply {
                            if (city.trim().length >= 2) addProperty("city", city.trim())
                            addProperty("upiId", upiId.trim())
                            if (bankAccount.trim().length >= 6) addProperty("bankAccount", bankAccount.trim())
                            if (bankIfsc.trim().isNotBlank()) addProperty("bankIfsc", bankIfsc.trim().uppercase())
                        }
                        runCatching {
                            session.patch("profile", body)
                            bankAccount = ""
                            msg = "Profile updated"
                            onRefresh()
                        }.onFailure { msg = it.friendlyMessage("Could not update profile") }
                        saving = false
                    }
                },
            )
            if (msg != null) {
                Spacer(Modifier.height(6.dp))
                Text(msg!!, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Pressed)
            }
        }

        // Vehicle Section
        FirstStoreCard {
            Text("Vehicle", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text("Type: ${vehicleType.uppercase()} • Reg: $vehicleNumber", style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Changing vehicle type or documents requires KYC re-review.",
                style = MaterialTheme.typography.bodySmall,
                color = FirstStoreColors.Secondary,
            )
        }

        // KYC Documents Section
        FirstStoreCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("KYC Documents", style = MaterialTheme.typography.titleMedium)
                TextButton(onClick = onOpenKyc) { Text("Upload / Re-upload") }
            }
            if (docs.isEmpty()) {
                Text("No documents uploaded yet.", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
            } else {
                docs.forEach { d ->
                    val dType = d.get("type")?.asString ?: ""
                    val dStatus = d.get("status")?.asString ?: "pending"
                    val dReason = d.get("rejectReason")?.asString
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(dType.replace('_', ' ').uppercase(), style = MaterialTheme.typography.labelLarge)
                            if (!dReason.isNullOrBlank()) {
                                Text(dReason, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Error)
                            }
                        }
                        StatusPill(dStatus.uppercase())
                    }
                }
            }
        }

        // Support, Privacy & Sign out
        FirstStoreCard {
            ListItem(
                headlineContent = { Text("Notifications") },
                supportingContent = { Text("Live offer alerts and KYC status updates") },
                leadingContent = { Icon(Icons.Outlined.Notifications, null) },
                modifier = Modifier.clickable {
                    infoDialogTitle = "Notifications"
                    infoDialogBody = "Offer alerts and KYC updates are delivered via Socket.IO and push notifications."
                },
            )
            HorizontalDivider()
            ListItem(
                headlineContent = { Text("Help & Support") },
                leadingContent = { Icon(Icons.Outlined.HelpOutline, null) },
                modifier = Modifier.clickable {
                    infoDialogTitle = "Help & Support"
                    infoDialogBody = "Contact FirstStore Rider Support at support@firststore.cv or through your hub manager."
                },
            )
            HorizontalDivider()
            ListItem(
                headlineContent = { Text("Privacy Policy") },
                leadingContent = { Icon(Icons.Outlined.PrivacyTip, null) },
                modifier = Modifier.clickable {
                    infoDialogTitle = "Privacy Policy"
                    infoDialogBody = "FirstStore collects rider location only while online or on an active delivery, and encrypts KYC and payout details."
                },
            )
        }

        if (hasActiveDelivery) {
            Text(
                "Complete your active delivery before signing out.",
                style = MaterialTheme.typography.bodySmall,
                color = FirstStoreColors.Warning,
            )
        }

        OutlinedButton(
            onClick = { confirmLogout = true },
            enabled = !hasActiveDelivery,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text("Sign out", color = if (hasActiveDelivery) FirstStoreColors.Secondary else FirstStoreColors.Error) }

        var confirmDeleteAccount by remember { mutableStateOf(false) }
        TextButton(
            onClick = { confirmDeleteAccount = true },
            enabled = !hasActiveDelivery,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text("Delete account", color = if (hasActiveDelivery) FirstStoreColors.Secondary else FirstStoreColors.Error) }

        if (confirmDeleteAccount) {
            AlertDialog(
                onDismissRequest = { confirmDeleteAccount = false },
                title = { Text("Delete rider account?") },
                text = { Text("Go offline, complete active deliveries, and settle any COD cash before deleting. This cannot be undone.") },
                confirmButton = {
                    Button(
                        onClick = {
                            confirmDeleteAccount = false
                            scope.launch {
                                runCatching {
                                    session.post("delete-account")
                                    session.logout()
                                }.onFailure { msg = it.apiError()?.message ?: it.message ?: "Request failed" }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = FirstStoreColors.Error),
                    ) { Text("Delete") }
                },
                dismissButton = { TextButton(onClick = { confirmDeleteAccount = false }) { Text("Cancel") } },
            )
        }
    }

    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Sign out of Rider?") },
            text = { Text("Location sharing will stop and you won't receive offers until you sign in again.") },
            confirmButton = {
                Button(onClick = {
                    confirmLogout = false
                    scope.launch {
                        onStopTracking()
                        runCatching { session.logout() }
                    }
                }) { Text("Sign out") }
            },
            dismissButton = { TextButton(onClick = { confirmLogout = false }) { Text("Cancel") } },
        )
    }

    if (infoDialogTitle != null) {
        AlertDialog(
            onDismissRequest = { infoDialogTitle = null },
            title = { Text(infoDialogTitle!!) },
            text = { Text(infoDialogBody ?: "") },
            confirmButton = { TextButton(onClick = { infoDialogTitle = null }) { Text("OK") } },
        )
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
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("MissingPermission", "WakelockTimeout")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (wakeLock == null) {
            val pm = getSystemService(PowerManager::class.java)
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FirstStore:RiderTracking").apply {
                acquire()
            }
        }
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
        runCatching { if (wakeLock?.isHeld == true) wakeLock?.release() }
        wakeLock = null
        position.value = null
        scope.cancel()
        super.onDestroy()
    }
}
