package `in`.firststore.mobile

import android.media.RingtoneManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.gson.JsonObject
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartnerApp(session: RoleSession, onHome: () -> Unit) {
    val context = LocalContext.current
    val signedIn by session.connected.collectAsState()
    val latestSocket by session.latestSocket.collectAsState()
    val scope = rememberCoroutineScope()

    if (!signedIn) {
        BackHandler { onHome() }
        Scaffold(
            containerColor = FirstStoreColors.Background,
            topBar = { FirstStoreTopBar(title = "FirstStore Partner", onSwitchPortal = onHome) },
        ) { padding ->
            Box(Modifier.fillMaxSize().padding(padding)) {
                SignInCard(
                    title = "Partner Sign In",
                    subtitle = "Manage store orders, packing, inventory, and earnings.",
                    session = session,
                )
            }
        }
        return
    }

    var tab by rememberSaveable { mutableIntStateOf(0) }
    var staff by remember { mutableStateOf<JsonObject?>(null) }
    var selectedStoreId by rememberSaveable { mutableStateOf<String?>(null) }
    var summary by remember { mutableStateOf<JsonObject?>(null) }
    var newOrderAlertCount by remember { mutableIntStateOf(0) }

    val stores = staff?.getAsJsonArray("stores")?.map { it.asJsonObject } ?: emptyList()
    val activeStore = stores.firstOrNull { (it.get("_id")?.asString ?: "") == selectedStoreId } ?: stores.firstOrNull()
    val storeId = activeStore?.get("_id")?.asString ?: ""

    suspend fun loadPartner() {
        runCatching {
            val me = session.profile().getAsJsonObject("staff")
            staff = me
            val list = me?.getAsJsonArray("stores")?.map { it.asJsonObject } ?: emptyList()
            if (selectedStoreId == null && list.isNotEmpty()) {
                val firstId = list.first().get("_id")?.asString
                selectedStoreId = firstId
                if (firstId != null) session.listen(storeId = firstId)
            }
        }
        if (storeId.isNotEmpty()) {
            runCatching {
                val sum = session.get("stores/$storeId/summary")
                summary = sum
                val kpis = sum.getAsJsonObject("kpis") ?: sum
                newOrderAlertCount = kpis.get("newOrders")?.asInt ?: kpis.get("placed")?.asInt ?: 0
            }
        }
    }

    // Loud repeating alert while new orders are waiting
    LaunchedEffect(newOrderAlertCount) {
        if (newOrderAlertCount > 0) {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val ringtone = runCatching { RingtoneManager.getRingtone(context, uri) }.getOrNull()
            while (newOrderAlertCount > 0) {
                runCatching { ringtone?.play() }
                delay(3500L)
            }
            runCatching { ringtone?.stop() }
        }
    }

    LaunchedEffect(Unit) { loadPartner() }
    LaunchedEffect(storeId) {
        if (storeId.isNotEmpty()) {
            session.listen(storeId = storeId)
            runCatching { summary = session.get("stores/$storeId/summary") }
        }
    }
    LaunchedEffect(latestSocket) {
        if (latestSocket != null && storeId.isNotEmpty()) loadPartner()
    }

    BackHandler {
        if (tab != 0) tab = 0 else onHome()
    }

    Scaffold(
        containerColor = FirstStoreColors.Background,
        topBar = {
            FirstStoreTopBar(
                title = "FirstStore Partner",
                subtitle = activeStore?.get("name")?.asString ?: staff?.get("name")?.asString ?: "Store",
                onSwitchPortal = onHome,
            )
        },
        bottomBar = {
            NavigationBar(containerColor = FirstStoreColors.Surface) {
                NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Icon(Icons.Outlined.Dashboard, null) }, label = { Text("Home") })
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = {
                        BadgedBox(badge = { if (newOrderAlertCount > 0) Badge { Text("$newOrderAlertCount") } }) {
                            Icon(Icons.AutoMirrored.Outlined.ReceiptLong, null)
                        }
                    },
                    label = { Text("Orders") },
                )
                NavigationBarItem(selected = tab == 2, onClick = { tab = 2 }, icon = { Icon(Icons.Outlined.Inventory2, null) }, label = { Text("Stock") })
                NavigationBarItem(selected = tab == 3, onClick = { tab = 3 }, icon = { Icon(Icons.Outlined.AccountBalanceWallet, null) }, label = { Text("Earnings") })
            }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            if (newOrderAlertCount > 0) {
                Surface(color = FirstStoreColors.Accent) {
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            "$newOrderAlertCount new order(s) waiting for acceptance!",
                            fontWeight = FontWeight.Bold,
                            color = FirstStoreColors.Text,
                        )
                        TextButton(onClick = { tab = 1 }) { Text("View", fontWeight = FontWeight.Bold) }
                    }
                }
            }

            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (tab) {
                    0 -> PartnerHomeTab(
                        session = session,
                        staff = staff,
                        stores = stores,
                        activeStore = activeStore,
                        summary = summary,
                        onSelectStore = { selectedStoreId = it },
                        onRefresh = { scope.launch { loadPartner() } },
                    )
                    1 -> PartnerOrdersTab(session = session, storeId = storeId, onOrdersChanged = { scope.launch { loadPartner() } })
                    2 -> PartnerInventoryTab(session = session, storeId = storeId)
                    3 -> PartnerEarningsTab(session = session, staff = staff, storeId = storeId)
                }
            }
        }
    }
}

@Composable
private fun PartnerHomeTab(
    session: RoleSession,
    staff: JsonObject?,
    stores: List<JsonObject>,
    activeStore: JsonObject?,
    summary: JsonObject?,
    onSelectStore: (String) -> Unit,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val storeId = activeStore?.get("_id")?.asString ?: ""
    val onDuty = staff?.get("onDuty")?.asBoolean ?: false
    val storeStatus = activeStore?.get("status")?.asString ?: "open"
    var statusMsg by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (stores.size > 1) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                stores.forEach { s ->
                    val id = s.get("_id")?.asString ?: return@forEach
                    FilterChip(selected = id == storeId, onClick = { onSelectStore(id) }, label = { Text(s.get("name")?.asString ?: "Store") })
                }
            }
        }

        FirstStoreCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("Shift Status", fontWeight = FontWeight.Bold)
                    Text(if (onDuty) "On Duty" else "Off Shift", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                }
                Switch(checked = onDuty, onCheckedChange = {
                    scope.launch {
                        runCatching { session.post("shift"); onRefresh() }
                            .onFailure { statusMsg = it.friendlyMessage() }
                    }
                })
            }

            if (storeId.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Text("Store Availability", style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("open", "busy", "closed").forEach { st ->
                        FilterChip(
                            selected = storeStatus == st,
                            onClick = {
                                scope.launch {
                                    val body = JsonObject().apply { addProperty("status", st) }
                                    runCatching { session.patch("stores/$storeId/status", body); onRefresh() }
                                        .onFailure { statusMsg = it.friendlyMessage() }
                                }
                            },
                            label = { Text(st.uppercase()) },
                        )
                    }
                }
            }
        }

        val kpis = summary?.getAsJsonObject("kpis") ?: summary
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("New Orders", "${kpis?.get("newOrders")?.asInt ?: kpis?.get("placed")?.asInt ?: 0}", Modifier.weight(1f))
            StatTile("Packing", "${kpis?.get("packing")?.asInt ?: 0}", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Low Stock", "${kpis?.get("lowStockCount")?.asInt ?: 0}", Modifier.weight(1f))
            StatTile("Today Sales", "₹${kpis?.get("todayRevenue")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
        }

        if (statusMsg != null) ErrorBanner(statusMsg!!)
    }
}

@Composable
private fun PartnerOrdersTab(session: RoleSession, storeId: String, onOrdersChanged: () -> Unit) {
    val scope = rememberCoroutineScope()
    val latestSocket by session.latestSocket.collectAsState()
    var orderTab by rememberSaveable { mutableStateOf("new") }
    var orders by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<String?>(null) }
    var rejectOrderId by remember { mutableStateOf<String?>(null) }

    suspend fun loadOrders() {
        if (storeId.isBlank()) return
        loading = true
        error = null
        runCatching { orders = session.get("stores/$storeId/orders?tab=$orderTab").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
            .onFailure { error = it.friendlyMessage("Could not load orders") }
        loading = false
    }

    LaunchedEffect(storeId, orderTab, latestSocket) { loadOrders() }

    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("new" to "New", "packing" to "Packing", "ready" to "Ready", "completed" to "Done").forEach { (k, label) ->
                FilterChip(selected = orderTab == k, onClick = { orderTab = k }, label = { Text(label) })
            }
        }

        if (msg != null) StatusPill(msg!!)

        when {
            loading -> LoadingState("Loading $orderTab orders…")
            error != null && orders.isEmpty() -> ErrorState(error!!, onRetry = { scope.launch { loadOrders() } })
            orders.isEmpty() -> EmptyState("No $orderTab orders", "Orders in this stage will appear here.", Icons.AutoMirrored.Outlined.ReceiptLong)
            else -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(orders) { ord ->
                        val orderId = ord.get("_id")?.asString ?: ""
                        val orderNumber = ord.get("orderNumber")?.asString ?: orderId.takeLast(6)
                        val total = ord.getAsJsonObject("bill")?.get("grandTotal")?.asDouble ?: 0.0
                        val handover = ord.get("handoverCode")?.asString
                        val items = ord.getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()

                        FirstStoreCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("#$orderNumber", style = MaterialTheme.typography.titleMedium)
                                StatusPill("₹${total.toInt()}")
                            }
                            if (orderTab == "ready" && !handover.isNullOrBlank()) {
                                Spacer(Modifier.height(8.dp))
                                Box(Modifier.fillMaxWidth().clip(FirstStoreShapes.Input).background(FirstStoreColors.Mint).padding(12.dp)) {
                                    Column {
                                        Text("RIDER HANDOVER CODE", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Pressed)
                                        Text(handover, style = MaterialTheme.typography.headlineMedium.copy(letterSpacing = 6.sp), color = FirstStoreColors.Primary)
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            items.forEachIndexed { idx, item ->
                                val itemName = item.get("name")?.asString ?: "Item"
                                val qty = item.get("qty")?.asInt ?: 1
                                val itemStatus = item.get("status")?.asString ?: "pending"
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("$qty× $itemName ($itemStatus)", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                    if (orderTab == "packing" && itemStatus == "pending") {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Button(
                                                onClick = {
                                                    scope.launch {
                                                        val body = JsonObject().apply { addProperty("status", "picked") }
                                                        runCatching { session.patch("orders/$orderId/items/$idx", body); loadOrders() }
                                                            .onFailure { msg = it.friendlyMessage() }
                                                    }
                                                },
                                                modifier = Modifier.heightIn(min = 48.dp),
                                                shape = FirstStoreShapes.Button,
                                            ) { Text("Pick") }
                                            OutlinedButton(
                                                onClick = {
                                                    scope.launch {
                                                        val body = JsonObject().apply { addProperty("status", "removed") }
                                                        runCatching { session.patch("orders/$orderId/items/$idx", body); loadOrders() }
                                                            .onFailure { msg = it.friendlyMessage() }
                                                    }
                                                },
                                                modifier = Modifier.heightIn(min = 48.dp),
                                                shape = FirstStoreShapes.Button,
                                            ) { Text("Out", color = FirstStoreColors.Error) }
                                        }
                                    }
                                }
                            }

                            Spacer(Modifier.height(8.dp))
                            if (orderTab == "new") {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    FirstStorePrimaryButton(
                                        text = "Accept",
                                        modifier = Modifier.weight(1f),
                                        onClick = {
                                            scope.launch {
                                                runCatching { session.post("orders/$orderId/accept"); loadOrders(); onOrdersChanged() }
                                                    .onFailure { msg = it.friendlyMessage() }
                                            }
                                        },
                                    )
                                    OutlinedButton(
                                        onClick = { rejectOrderId = orderId },
                                        modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                                        shape = FirstStoreShapes.Button,
                                    ) { Text("Reject", color = FirstStoreColors.Error) }
                                }
                            } else if (orderTab == "packing") {
                                FirstStorePrimaryButton(
                                    text = "Mark Packed & Dispatch",
                                    modifier = Modifier.fillMaxWidth(),
                                    onClick = {
                                        scope.launch {
                                            runCatching { session.post("orders/$orderId/pack"); msg = "Marked packed & dispatched"; loadOrders(); onOrdersChanged() }
                                                .onFailure { msg = it.friendlyMessage() }
                                        }
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (rejectOrderId != null) {
        AlertDialog(
            onDismissRequest = { rejectOrderId = null },
            title = { Text("Reject this order?") },
            text = { Text("The customer will be notified and reserved stock will be released.") },
            confirmButton = {
                Button(onClick = {
                    val oid = rejectOrderId!!
                    rejectOrderId = null
                    scope.launch {
                        val body = JsonObject().apply { addProperty("reason", "out_of_stock") }
                        runCatching { session.post("orders/$oid/reject", body); loadOrders(); onOrdersChanged() }
                            .onFailure { msg = it.friendlyMessage() }
                    }
                }) { Text("Yes, Reject") }
            },
            dismissButton = { TextButton(onClick = { rejectOrderId = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun PartnerInventoryTab(session: RoleSession, storeId: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var filter by rememberSaveable { mutableStateOf("all") }
    var items by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var categories by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var showAddProduct by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }

    suspend fun loadInventory() {
        if (storeId.isBlank()) return
        loading = true
        error = null
        val q = if (filter == "all") "" else "?filter=$filter"
        runCatching { items = session.get("stores/$storeId/inventory$q").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
            .onFailure { error = it.friendlyMessage("Could not load inventory") }
        loading = false
    }

    LaunchedEffect(storeId, filter) {
        loadInventory()
        runCatching { categories = session.get("categories").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
    }

    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to "All", "low" to "Low", "zero" to "Out").forEach { (k, label) ->
                    FilterChip(selected = filter == k, onClick = { filter = k }, label = { Text(label) })
                }
            }
            FirstStorePrimaryButton(text = "+ Product", onClick = { showAddProduct = true })
        }

        if (msg != null) StatusPill(msg!!)

        when {
            loading -> LoadingState("Loading inventory…")
            error != null && items.isEmpty() -> ErrorState(error!!, onRetry = { scope.launch { loadInventory() } })
            items.isEmpty() -> EmptyState("No matching stock", "No products match this stock filter.", Icons.Outlined.Inventory2)
            else -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(items) { inv ->
                        val invId = inv.get("_id")?.asString ?: ""
                        val prod = inv.getAsJsonObject("productId")
                        val name = prod?.get("name")?.asString ?: "Product"
                        val price = prod?.get("sellingPrice")?.asDouble ?: 0.0
                        val onHand = inv.get("onHand")?.asInt ?: 0
                        val available = inv.get("isAvailable")?.asBoolean ?: false

                        FirstStoreCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(name, fontWeight = FontWeight.SemiBold)
                                    Text("₹${price.toInt()} • Stock: $onHand", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = {
                                        scope.launch {
                                            val body = JsonObject().apply { addProperty("action", "stock_in"); addProperty("quantity", 10) }
                                            runCatching { session.patch("inventory/$invId", body); loadInventory() }
                                                .onFailure { msg = it.friendlyMessage() }
                                        }
                                    }, modifier = Modifier.heightIn(min = 44.dp), contentPadding = PaddingValues(horizontal = 12.dp)) { Text("+10") }
                                    OutlinedButton(onClick = {
                                        scope.launch {
                                            val body = JsonObject().apply { addProperty("action", "toggle_availability") }
                                            runCatching { session.patch("inventory/$invId", body); loadInventory() }
                                                .onFailure { msg = it.friendlyMessage() }
                                        }
                                    }, modifier = Modifier.heightIn(min = 44.dp), contentPadding = PaddingValues(horizontal = 12.dp)) { Text(if (available) "Hide" else "Show") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddProduct) {
        var name by remember { mutableStateOf("") }
        var brand by remember { mutableStateOf("Local") }
        var packSize by remember { mutableStateOf("500 g") }
        var mrp by remember { mutableStateOf("") }
        var sellingPrice by remember { mutableStateOf("") }
        var stock by remember { mutableStateOf("20") }
        var pickedPhoto by remember { mutableStateOf<CompressedKycDoc?>(null) }
        var catId by remember { mutableStateOf(categories.firstOrNull()?.get("_id")?.asString ?: "") }

        val imgPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            if (uri != null) {
                scope.launch { pickedPhoto = compressImageToKycDoc(context, uri) }
            }
        }

        AlertDialog(
            onDismissRequest = { showAddProduct = false },
            title = { Text("List New Product") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (categories.isNotEmpty()) {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            categories.forEach { c ->
                                val id = c.get("_id")?.asString ?: return@forEach
                                FilterChip(selected = catId == id, onClick = { catId = id }, label = { Text(c.get("name")?.asString ?: "") })
                            }
                        }
                    }
                    FirstStoreInput(name, { name = it }, "Product name")
                    FirstStoreInput(brand, { brand = it }, "Brand")
                    FirstStoreInput(packSize, { packSize = it }, "Pack size (e.g. 500 g)")
                    FirstStoreInput(mrp, { mrp = it }, "MRP (₹)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                    FirstStoreInput(sellingPrice, { sellingPrice = it }, "Selling price (₹)", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                    FirstStoreInput(stock, { stock = it }, "Initial stock", keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                    if (pickedPhoto != null) {
                        Image(
                            bitmap = pickedPhoto!!.preview.asImageBitmap(),
                            contentDescription = "Product preview",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(100.dp).clip(FirstStoreShapes.Input),
                        )
                    }
                    FirstStoreOutlineButton(
                        text = if (pickedPhoto != null) "Change Product Image" else "Upload Product Image",
                        onClick = { imgPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        val body = JsonObject().apply {
                            addProperty("name", name.trim())
                            addProperty("brand", brand.trim().ifBlank { "Local" })
                            addProperty("categoryId", catId)
                            addProperty("packSize", packSize.trim())
                            addProperty("mrp", mrp.toDoubleOrNull() ?: 0.0)
                            addProperty("sellingPrice", sellingPrice.toDoubleOrNull() ?: 0.0)
                            addProperty("stock", stock.toIntOrNull() ?: 20)
                            pickedPhoto?.let { addProperty("imageDataUrl", it.dataUrl) }
                        }
                        runCatching {
                            session.post("stores/$storeId/products", body)
                            msg = "Product added to store"
                            showAddProduct = false
                            loadInventory()
                        }.onFailure { msg = it.friendlyMessage("Could not add product") }
                    }
                }, enabled = name.isNotBlank() && catId.isNotBlank() && (sellingPrice.toDoubleOrNull() ?: 0.0) > 0) {
                    Text("Save")
                }
            },
            dismissButton = { TextButton(onClick = { showAddProduct = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun PartnerEarningsTab(session: RoleSession, staff: JsonObject?, storeId: String) {
    val scope = rememberCoroutineScope()
    var earnings by remember { mutableStateOf<JsonObject?>(null) }
    var confirmLogout by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var accountErr by remember { mutableStateOf<String?>(null) }
    var infoTitle by remember { mutableStateOf<String?>(null) }
    var infoBody by remember { mutableStateOf("") }

    LaunchedEffect(storeId) {
        if (storeId.isNotBlank()) {
            runCatching { earnings = session.get("stores/$storeId/earnings") }
        }
    }

    val totals = earnings?.getAsJsonObject("totals")

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FirstStoreCard {
            Text(staff?.get("name")?.asString ?: "Partner", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text("Role: ${staff?.get("role")?.asString ?: "owner"} • ${staff?.get("phone")?.asString ?: ""}", color = FirstStoreColors.Secondary)
            val email = staff?.get("email")?.asString
            if (!email.isNullOrBlank()) Text(email, color = FirstStoreColors.Secondary)
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Gross Sales", "₹${totals?.get("grossSales")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Net Payable", "₹${totals?.get("netPayable")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Platform Fee", "₹${totals?.get("platformFee")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Orders", "${totals?.get("orderCount")?.asInt ?: 0}", Modifier.weight(1f))
        }

        FirstStoreCard {
            ListItem(
                headlineContent = { Text("Help & Support") },
                leadingContent = { Icon(Icons.Outlined.HelpOutline, null) },
                modifier = Modifier.clickable {
                    infoTitle = "Help & Support"
                    infoBody = "Contact FirstStore Partner Support at support@firststore.cv for store, payout, or inventory issues."
                },
            )
            HorizontalDivider()
            ListItem(
                headlineContent = { Text("Privacy Policy") },
                leadingContent = { Icon(Icons.Outlined.PrivacyTip, null) },
                modifier = Modifier.clickable {
                    infoTitle = "Privacy Policy"
                    infoBody = "FirstStore stores partner contact and store operational data securely to manage orders and settlements."
                },
            )
        }

        if (accountErr != null) {
            Text(accountErr!!, color = FirstStoreColors.Error, style = MaterialTheme.typography.bodySmall)
        }

        OutlinedButton(
            onClick = { confirmLogout = true },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text("Sign out", color = FirstStoreColors.Error) }

        TextButton(
            onClick = { confirmDelete = true },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text("Delete account", color = FirstStoreColors.Error) }
    }

    if (infoTitle != null) {
        AlertDialog(
            onDismissRequest = { infoTitle = null },
            title = { Text(infoTitle!!) },
            text = { Text(infoBody) },
            confirmButton = { TextButton(onClick = { infoTitle = null }) { Text("OK") } },
        )
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete partner account?") },
            text = { Text("End your active shift and complete any open store orders first. This action cannot be undone.") },
            confirmButton = {
                Button(
                    onClick = {
                        confirmDelete = false
                        scope.launch {
                            runCatching {
                                session.post("delete-account")
                                session.logout()
                            }.onFailure { accountErr = it.apiError()?.message ?: it.message ?: "Request failed" }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = FirstStoreColors.Error),
                ) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } },
        )
    }

    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Sign out of Partner?") },
            text = { Text("You will stop receiving new order alerts on this device.") },
            confirmButton = {
                Button(onClick = { confirmLogout = false; scope.launch { runCatching { session.logout() } } }) { Text("Sign out") }
            },
            dismissButton = { TextButton(onClick = { confirmLogout = false }) { Text("Cancel") } },
        )
    }
}
