package `in`.firststore.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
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
import com.google.gson.JsonObject
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartnerApp(session: RoleSession, onHome: () -> Unit) {
    val signedIn by session.connected.collectAsState()
    val latestSocket by session.latestSocket.collectAsState()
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
                    title = { Text("FirstStore Partner", fontWeight = FontWeight.Bold, color = Color.White) },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Brand600),
                )
            },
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

    var tab by remember { mutableIntStateOf(0) }
    var staff by remember { mutableStateOf<JsonObject?>(null) }
    var selectedStoreId by remember { mutableStateOf<String?>(null) }
    var summary by remember { mutableStateOf<JsonObject?>(null) }

    val stores = staff?.getAsJsonArray("stores")?.map { it.asJsonObject } ?: emptyList()

    BackHandler {
        if (tab != 0) tab = 0 else onHome()
    }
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
            runCatching { summary = session.get("stores/$storeId/summary") }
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
        if (latestSocket != null && storeId.isNotEmpty()) {
            runCatching { summary = session.get("stores/$storeId/summary") }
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
                        Text("FirstStore Partner", fontWeight = FontWeight.Bold, color = Color.White)
                        Text(
                            activeStore?.get("name")?.asString ?: staff?.get("name")?.asString ?: "Store",
                            style = MaterialTheme.typography.labelSmall,
                            color = FirstStoreColors.Brand100,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Brand600),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = FirstStoreColors.Surface) {
                NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Icon(Icons.Outlined.Dashboard, null) }, label = { Text("Home") })
                NavigationBarItem(selected = tab == 1, onClick = { tab = 1 }, icon = { Icon(Icons.Outlined.ReceiptLong, null) }, label = { Text("Orders") })
                NavigationBarItem(selected = tab == 2, onClick = { tab = 2 }, icon = { Icon(Icons.Outlined.Inventory2, null) }, label = { Text("Stock") })
                NavigationBarItem(selected = tab == 3, onClick = { tab = 3 }, icon = { Icon(Icons.Outlined.AccountBalanceWallet, null) }, label = { Text("Earnings") })
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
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

                1 -> PartnerOrdersTab(session = session, storeId = storeId)
                2 -> PartnerInventoryTab(session = session, storeId = storeId)
                3 -> PartnerEarningsTab(session = session, staff = staff, storeId = storeId)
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

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (stores.size > 1) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                stores.forEach { s ->
                    val id = s.get("_id")?.asString ?: return@forEach
                    FilterChip(selected = id == storeId, onClick = { onSelectStore(id) }, label = { Text(s.get("name")?.asString ?: "Store") })
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("Shift Status", fontWeight = FontWeight.Bold)
                        Text(if (onDuty) "On Duty" else "Off Shift", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                    }
                    Switch(checked = onDuty, onCheckedChange = {
                        scope.launch {
                            runCatching { session.post("shift"); onRefresh() }
                                .onFailure { statusMsg = it.friendlyMessage() }
                        }
                    })
                }

                if (storeId.isNotEmpty()) {
                    Text("Store Availability", style = MaterialTheme.typography.labelLarge)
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

        if (statusMsg != null) Text(statusMsg!!, color = FirstStoreColors.Danger)
    }
}

@Composable
private fun PartnerOrdersTab(session: RoleSession, storeId: String) {
    val scope = rememberCoroutineScope()
    val latestSocket by session.latestSocket.collectAsState()
    var orderTab by remember { mutableStateOf("new") }
    var orders by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var msg by remember { mutableStateOf<String?>(null) }

    suspend fun loadOrders() {
        if (storeId.isBlank()) return
        runCatching { orders = session.get("stores/$storeId/orders?tab=$orderTab").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
    }

    LaunchedEffect(storeId, orderTab, latestSocket) { loadOrders() }

    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("new" to "New", "packing" to "Packing", "ready" to "Ready", "completed" to "Done").forEach { (k, label) ->
                FilterChip(selected = orderTab == k, onClick = { orderTab = k }, label = { Text(label) })
            }
        }

        if (msg != null) Text(msg!!, color = FirstStoreColors.Brand700, style = MaterialTheme.typography.bodySmall)

        if (orders.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No orders in $orderTab.", color = FirstStoreColors.TextSecondary)
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(orders) { ord ->
                    val orderId = ord.get("_id")?.asString ?: ""
                    val orderNumber = ord.get("orderNumber")?.asString ?: orderId.takeLast(6)
                    val total = ord.getAsJsonObject("bill")?.get("grandTotal")?.asDouble ?: 0.0
                    val handover = ord.get("handoverCode")?.asString
                    val items = ord.getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()

                    Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(14.dp)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("#$orderNumber", fontWeight = FontWeight.Bold)
                                StatusPill("₹${total.toInt()}")
                            }
                            if (orderTab == "ready" && !handover.isNullOrBlank()) {
                                Text("Rider Handover Code: $handover", fontWeight = FontWeight.Bold, color = FirstStoreColors.Brand700)
                            }
                            items.forEachIndexed { idx, item ->
                                val itemName = item.get("name")?.asString ?: "Item"
                                val qty = item.get("qty")?.asInt ?: 1
                                val itemStatus = item.get("status")?.asString ?: "pending"
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("$qty× $itemName ($itemStatus)", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                                    if (orderTab == "packing" && itemStatus == "pending") {
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            TextButton(onClick = {
                                                scope.launch {
                                                    val body = JsonObject().apply { addProperty("status", "picked") }
                                                    runCatching { session.patch("orders/$orderId/items/$idx", body); loadOrders() }
                                                        .onFailure { msg = it.friendlyMessage() }
                                                }
                                            }) { Text("Pick") }
                                            TextButton(onClick = {
                                                scope.launch {
                                                    val body = JsonObject().apply { addProperty("status", "removed") }
                                                    runCatching { session.patch("orders/$orderId/items/$idx", body); loadOrders() }
                                                        .onFailure { msg = it.friendlyMessage() }
                                                }
                                            }) { Text("Out", color = FirstStoreColors.Danger) }
                                        }
                                    }
                                }
                            }

                            if (orderTab == "new") {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = {
                                        scope.launch {
                                            runCatching { session.post("orders/$orderId/accept"); loadOrders() }
                                                .onFailure { msg = it.friendlyMessage() }
                                        }
                                    }, modifier = Modifier.weight(1f)) { Text("Accept") }
                                    OutlinedButton(onClick = {
                                        scope.launch {
                                            val body = JsonObject().apply { addProperty("reason", "out_of_stock") }
                                            runCatching { session.post("orders/$orderId/reject", body); loadOrders() }
                                                .onFailure { msg = it.friendlyMessage() }
                                        }
                                    }, modifier = Modifier.weight(1f)) { Text("Reject", color = FirstStoreColors.Danger) }
                                }
                            } else if (orderTab == "packing") {
                                Button(onClick = {
                                    scope.launch {
                                        runCatching { session.post("orders/$orderId/pack"); msg = "Marked packed & dispatched"; loadOrders() }
                                            .onFailure { msg = it.friendlyMessage() }
                                    }
                                }, modifier = Modifier.fillMaxWidth()) { Text("Mark Packed") }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PartnerInventoryTab(session: RoleSession, storeId: String) {
    val scope = rememberCoroutineScope()
    var filter by remember { mutableStateOf("all") }
    var items by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var categories by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var showAddProduct by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }

    suspend fun loadInventory() {
        if (storeId.isBlank()) return
        val q = if (filter == "all") "" else "?filter=$filter"
        runCatching { items = session.get("stores/$storeId/inventory$q").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList() }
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
            Button(onClick = { showAddProduct = true }) { Text("+ Product") }
        }

        if (msg != null) Text(msg!!, color = FirstStoreColors.Brand700, style = MaterialTheme.typography.bodySmall)

        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(items) { inv ->
                val invId = inv.get("_id")?.asString ?: ""
                val prod = inv.getAsJsonObject("productId")
                val name = prod?.get("name")?.asString ?: "Product"
                val price = prod?.get("sellingPrice")?.asDouble ?: 0.0
                val onHand = inv.get("onHand")?.asInt ?: 0
                val available = inv.get("isAvailable")?.asBoolean ?: false

                Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(12.dp)) {
                    Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(name, fontWeight = FontWeight.SemiBold)
                            Text("₹${price.toInt()} • Stock: $onHand", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedButton(onClick = {
                                scope.launch {
                                    val body = JsonObject().apply { addProperty("action", "stock_in"); addProperty("quantity", 10) }
                                    runCatching { session.patch("inventory/$invId", body); loadInventory() }
                                        .onFailure { msg = it.friendlyMessage() }
                                }
                            }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) { Text("+10") }
                            OutlinedButton(onClick = {
                                scope.launch {
                                    val body = JsonObject().apply { addProperty("action", "toggle_availability") }
                                    runCatching { session.patch("inventory/$invId", body); loadInventory() }
                                        .onFailure { msg = it.friendlyMessage() }
                                }
                            }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) { Text(if (available) "Hide" else "Show") }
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
        var imageUrl by remember { mutableStateOf("") }
        var catId by remember { mutableStateOf(categories.firstOrNull()?.get("_id")?.asString ?: "") }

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
                    OutlinedTextField(name, { name = it }, label = { Text("Product name") })
                    OutlinedTextField(brand, { brand = it }, label = { Text("Brand") })
                    OutlinedTextField(packSize, { packSize = it }, label = { Text("Pack size (e.g. 500 g)") })
                    OutlinedTextField(mrp, { mrp = it }, label = { Text("MRP (₹)") })
                    OutlinedTextField(sellingPrice, { sellingPrice = it }, label = { Text("Selling price (₹)") })
                    OutlinedTextField(stock, { stock = it }, label = { Text("Initial stock") })
                    OutlinedTextField(imageUrl, { imageUrl = it }, label = { Text("Image URL (optional)") })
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
                            if (imageUrl.isNotBlank()) addProperty("imageUrl", imageUrl.trim())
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

    LaunchedEffect(storeId) {
        if (storeId.isNotBlank()) {
            runCatching { earnings = session.get("stores/$storeId/earnings") }
        }
    }

    val totals = earnings?.getAsJsonObject("totals")

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(staff?.get("name")?.asString ?: "Partner", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("Role: ${staff?.get("role")?.asString ?: "owner"} • ${staff?.get("phone")?.asString ?: ""}", color = FirstStoreColors.TextSecondary)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Gross Sales", "₹${totals?.get("grossSales")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Net Payable", "₹${totals?.get("netPayable")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            StatTile("Platform Fee", "₹${totals?.get("platformFee")?.asDouble?.toInt() ?: 0}", Modifier.weight(1f))
            StatTile("Orders", "${totals?.get("orderCount")?.asInt ?: 0}", Modifier.weight(1f))
        }

        OutlinedButton(
            onClick = { scope.launch { runCatching { session.logout() } } },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Sign out", color = FirstStoreColors.Danger) }
    }
}
