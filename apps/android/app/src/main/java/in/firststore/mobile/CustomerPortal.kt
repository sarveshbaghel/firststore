package `in`.firststore.mobile

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private data class CustomerProduct(
    val id: String,
    val name: String,
    val brand: String,
    val packSize: String,
    val mrp: Double,
    val sellingPrice: Double,
    val image: String?,
    val stockAvailable: Int,
)

private data class CartItem(val product: CustomerProduct, val qty: Int)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CustomerApp(session: RoleSession, onHome: () -> Unit) {
    val signedIn by session.connected.collectAsState()
    val latestSocket by session.latestSocket.collectAsState()
    val scope = rememberCoroutineScope()

    var tab by rememberSaveable { mutableIntStateOf(0) }
    var store by remember { mutableStateOf<JsonObject?>(null) }
    var categories by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var products by remember { mutableStateOf<List<CustomerProduct>>(emptyList()) }
    var coupons by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var selectedCategoryId by rememberSaveable { mutableStateOf<String?>(null) }
    var searchQuery by rememberSaveable { mutableStateOf("") }
    var homeLoading by remember { mutableStateOf(true) }
    var isRefreshing by remember { mutableStateOf(false) }
    var homeError by remember { mutableStateOf<String?>(null) }
    var cartSyncNotice by remember { mutableStateOf<String?>(null) }

    val cart = remember { mutableStateMapOf<String, CartItem>() }

    fun persistCart() {
        val arr = JsonArray()
        cart.values.forEach { ci ->
            arr.add(JsonObject().apply {
                addProperty("id", ci.product.id)
                addProperty("name", ci.product.name)
                addProperty("brand", ci.product.brand)
                addProperty("packSize", ci.product.packSize)
                addProperty("mrp", ci.product.mrp)
                addProperty("sellingPrice", ci.product.sellingPrice)
                if (ci.product.image != null) addProperty("image", ci.product.image)
                addProperty("stockAvailable", ci.product.stockAvailable)
                addProperty("qty", ci.qty)
            })
        }
        session.saveCartJson(arr.toString())
    }

    LaunchedEffect(Unit) {
        val raw = session.loadCartJson()
        if (!raw.isNullOrBlank()) {
            runCatching {
                val arr = JsonParser.parseString(raw).asJsonArray
                arr.forEach { el ->
                    val o = el.asJsonObject
                    val id = o.get("id")?.asString ?: return@forEach
                    val qty = o.get("qty")?.asInt ?: 1
                    if (qty > 0) {
                        cart[id] = CartItem(
                            CustomerProduct(
                                id = id,
                                name = o.get("name")?.asString ?: "Product",
                                brand = o.get("brand")?.asString ?: "",
                                packSize = o.get("packSize")?.asString ?: "",
                                mrp = o.get("mrp")?.asDouble ?: 0.0,
                                sellingPrice = o.get("sellingPrice")?.asDouble ?: 0.0,
                                image = o.get("image")?.asString,
                                stockAvailable = o.get("stockAvailable")?.asInt ?: 20,
                            ),
                            qty,
                        )
                    }
                }
            }
        }
    }

    var profile by remember { mutableStateOf<JsonObject?>(null) }
    var orders by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var ordersLoading by remember { mutableStateOf(false) }
    var ordersError by remember { mutableStateOf<String?>(null) }
    var selectedOrderId by rememberSaveable { mutableStateOf<String?>(null) }
    var placedOrderSuccess by remember { mutableStateOf<Pair<String, Double>?>(null) }

    fun parseProducts(arr: JsonArray?): List<CustomerProduct> {
        if (arr == null) return emptyList()
        return arr.mapNotNull { el ->
            val o = el.asJsonObject
            val id = o.get("_id")?.asString ?: o.get("id")?.asString ?: return@mapNotNull null
            val imgs = o.getAsJsonArray("images")
            val img = imgs?.firstOrNull()?.asString
            CustomerProduct(
                id = id,
                name = o.get("name")?.asString ?: "Product",
                brand = o.get("brand")?.asString ?: "",
                packSize = o.get("packSize")?.asString ?: "",
                mrp = o.get("mrp")?.asDouble ?: 0.0,
                sellingPrice = o.get("sellingPrice")?.asDouble ?: 0.0,
                image = resolveMediaUrl(img),
                stockAvailable = o.get("stockAvailable")?.asInt ?: 20,
            )
        }
    }

    suspend fun loadHome(pullRefresh: Boolean = false) {
        if (pullRefresh) isRefreshing = true else homeLoading = true
        homeError = null
        runCatching {
            val res = session.getPublic("home")
            store = res.getAsJsonObject("store")
            categories = res.getAsJsonArray("categories")?.map { it.asJsonObject } ?: emptyList()
            val rails = res.getAsJsonObject("rails")
            val loaded = parseProducts(rails?.getAsJsonArray("allProducts") ?: rails?.getAsJsonArray("trending"))
            products = loaded
            if (cart.isNotEmpty() && loaded.isNotEmpty()) {
                val byId = loaded.associateBy { it.id }
                var changed = false
                cart.keys.toList().forEach { id ->
                    val live = byId[id]
                    val current = cart[id] ?: return@forEach
                    if (live == null || live.stockAvailable <= 0) {
                        cart.remove(id)
                        changed = true
                    } else {
                        val clampedQty = current.qty.coerceAtMost(live.stockAvailable)
                        if (clampedQty != current.qty || live.sellingPrice != current.product.sellingPrice) changed = true
                        cart[id] = CartItem(live, clampedQty)
                    }
                }
                if (changed) {
                    persistCart()
                    cartSyncNotice = "Cart prices and stock were updated from the store."
                }
            }
            coupons = runCatching {
                session.getPublic("coupons").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()
            }.getOrDefault(emptyList())
        }.onFailure {
            homeError = it.friendlyMessage("Could not load store catalog")
        }
        homeLoading = false
        isRefreshing = false
    }

    suspend fun searchProducts(query: String, catId: String?) {
        homeLoading = true
        homeError = null
        runCatching {
            val storeId = store?.get("id")?.asString ?: ""
            val params = buildList {
                if (storeId.isNotEmpty()) add("storeId=$storeId")
                if (!catId.isNullOrBlank()) add("categoryId=$catId")
                if (query.isNotBlank()) add("search=${java.net.URLEncoder.encode(query, "UTF-8")}")
            }.joinToString("&")
            val res = session.getPublic("products?$params")
            products = parseProducts(res.getAsJsonArray("items"))
        }.onFailure {
            homeError = it.friendlyMessage("Search failed")
        }
        homeLoading = false
    }

    suspend fun loadAccountAndOrders() {
        if (!signedIn) return
        ordersLoading = true
        ordersError = null
        runCatching { profile = session.profile().getAsJsonObject("customer") }
        runCatching {
            orders = session.get("orders").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()
        }.onFailure {
            ordersError = it.friendlyMessage("Could not load orders")
        }
        ordersLoading = false
    }

    LaunchedEffect(Unit) { loadHome() }
    LaunchedEffect(signedIn) {
        if (signedIn) {
            session.listen()
            loadAccountAndOrders()
        } else {
            profile = null
            orders = emptyList()
        }
    }
    LaunchedEffect(latestSocket) {
        if (signedIn && latestSocket != null) loadAccountAndOrders()
    }
    // Search-as-you-type debounce
    LaunchedEffect(searchQuery) {
        delay(350L)
        if (searchQuery.isNotBlank() || selectedCategoryId != null) {
            searchProducts(searchQuery, selectedCategoryId)
        } else if (!homeLoading && products.isEmpty()) {
            loadHome()
        }
    }

    val totalCartCount = cart.values.sumOf { it.qty }

    BackHandler {
        when {
            placedOrderSuccess != null -> placedOrderSuccess = null
            tab == 2 && selectedOrderId != null -> selectedOrderId = null
            tab != 0 -> tab = 0
            else -> onHome()
        }
    }

    Scaffold(
        containerColor = FirstStoreColors.Background,
        topBar = {
            val storeName = store?.get("name")?.asString ?: "FirstStore"
            val cityName = store?.get("city")?.asString
            val eta = store?.get("etaMins")?.asInt ?: 12
            FirstStoreTopBar(
                title = "Delivery in $eta mins",
                subtitle = if (cityName != null) "$storeName, $cityName" else storeName,
                onSwitchPortal = onHome,
            )
        },
        bottomBar = {
            NavigationBar(containerColor = FirstStoreColors.Surface) {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { placedOrderSuccess = null; tab = 0 },
                    icon = { Icon(Icons.Outlined.Storefront, contentDescription = "Shop") },
                    label = { Text("Shop") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = {
                        BadgedBox(badge = { if (totalCartCount > 0) Badge { Text("$totalCartCount") } }) {
                            Icon(Icons.Outlined.ShoppingCart, contentDescription = "Cart")
                        }
                    },
                    label = { Text("Cart") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { placedOrderSuccess = null; tab = 2; scope.launch { loadAccountAndOrders() } },
                    icon = { Icon(Icons.AutoMirrored.Outlined.ReceiptLong, contentDescription = "Orders") },
                    label = { Text("Orders") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { placedOrderSuccess = null; tab = 3 },
                    icon = { Icon(Icons.Outlined.Person, contentDescription = "Account") },
                    label = { Text("Account") },
                )
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            if (placedOrderSuccess != null) {
                val (ordId, totalPaid) = placedOrderSuccess!!
                CustomerOrderSuccessScreen(
                    orderId = ordId,
                    total = totalPaid,
                    onTrackOrder = {
                        placedOrderSuccess = null
                        selectedOrderId = ordId
                        session.listen(orderId = ordId)
                        tab = 2
                        scope.launch { loadAccountAndOrders() }
                    },
                    onContinueShopping = {
                        placedOrderSuccess = null
                        tab = 0
                    },
                )
            } else {
                when (tab) {
                    0 -> CustomerHomeTab(
                        categories = categories,
                        products = products,
                        selectedCategoryId = selectedCategoryId,
                        searchQuery = searchQuery,
                        loading = homeLoading,
                        refreshing = isRefreshing,
                        error = homeError,
                        cart = cart,
                        onSearchChange = { searchQuery = it },
                        onSearchSubmit = { scope.launch { searchProducts(searchQuery, selectedCategoryId) } },
                        onSelectCategory = { catId ->
                            selectedCategoryId = catId
                            scope.launch {
                                if (catId == null && searchQuery.isBlank()) loadHome()
                                else searchProducts(searchQuery, catId)
                            }
                        },
                        onAdd = { p ->
                            val cur = cart[p.id]?.qty ?: 0
                            if (cur < p.stockAvailable) { cart[p.id] = CartItem(p, cur + 1); persistCart() }
                        },
                        onRemove = { p ->
                            val cur = cart[p.id]?.qty ?: 0
                            if (cur <= 1) cart.remove(p.id) else cart[p.id] = CartItem(p, cur - 1)
                            persistCart()
                        },
                        onRefresh = { scope.launch { loadHome(pullRefresh = true) } },
                        onRetry = { scope.launch { loadHome() } },
                        onGoToCart = { tab = 1 },
                    )

                    1 -> CustomerCheckoutFlow(
                        session = session,
                        signedIn = signedIn,
                        store = store,
                        profile = profile,
                        coupons = coupons,
                        cart = cart,
                        cartSyncNotice = cartSyncNotice,
                        onAdd = { p ->
                            val cur = cart[p.id]?.qty ?: 0
                            if (cur < p.stockAvailable) { cart[p.id] = CartItem(p, cur + 1); persistCart() }
                        },
                        onRemove = { p ->
                            val cur = cart[p.id]?.qty ?: 0
                            if (cur <= 1) cart.remove(p.id) else cart[p.id] = CartItem(p, cur - 1)
                            persistCart()
                        },
                        onOrderPlaced = { newOrderId, grandTotal ->
                            cart.clear()
                            persistCart()
                            cartSyncNotice = null
                            placedOrderSuccess = newOrderId to grandTotal
                            scope.launch { loadAccountAndOrders() }
                        },
                    )

                    2 -> CustomerOrdersTab(
                        session = session,
                        signedIn = signedIn,
                        orders = orders,
                        loading = ordersLoading,
                        error = ordersError,
                        selectedOrderId = selectedOrderId,
                        onSelectOrder = { id ->
                            selectedOrderId = id
                            if (id != null) session.listen(orderId = id)
                        },
                        onReorder = { ordItems ->
                            val byId = products.associateBy { it.id }
                            ordItems.forEach { itObj ->
                                val pid = itObj.get("productId")?.asString ?: return@forEach
                                val qty = itObj.get("qty")?.asInt ?: 1
                                val live = byId[pid]
                                if (live != null && live.stockAvailable > 0) {
                                    cart[pid] = CartItem(live, qty.coerceAtMost(live.stockAvailable))
                                }
                            }
                            persistCart()
                            tab = 1
                        },
                        onRefresh = { scope.launch { loadAccountAndOrders() } },
                    )

                    3 -> CustomerAccountTab(
                        session = session,
                        signedIn = signedIn,
                        profile = profile,
                        onRefresh = { scope.launch { loadAccountAndOrders() } },
                    )
                }
            }
        }
    }
}

@Composable
private fun CustomerOrderSuccessScreen(
    orderId: String,
    total: Double,
    onTrackOrder: () -> Unit,
    onContinueShopping: () -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier.size(72.dp).clip(CircleShape).background(FirstStoreColors.Mint),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.CheckCircle, contentDescription = "Order placed", tint = FirstStoreColors.Primary, modifier = Modifier.size(42.dp))
        }
        Spacer(Modifier.height(16.dp))
        Text("Order Placed!", style = MaterialTheme.typography.headlineMedium, color = FirstStoreColors.AuthHeading)
        Spacer(Modifier.height(6.dp))
        Text("Order #${orderId.takeLast(6)} • ₹${total.toInt()} (COD)", style = MaterialTheme.typography.bodyMedium, color = FirstStoreColors.Secondary)
        Spacer(Modifier.height(22.dp))
        FirstStorePrimaryButton(text = "Track Order Live", onClick = onTrackOrder, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        FirstStoreOutlineButton(text = "Continue Shopping", onClick = onContinueShopping, modifier = Modifier.fillMaxWidth())
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CustomerHomeTab(
    categories: List<JsonObject>,
    products: List<CustomerProduct>,
    selectedCategoryId: String?,
    searchQuery: String,
    loading: Boolean,
    refreshing: Boolean,
    error: String?,
    cart: Map<String, CartItem>,
    onSearchChange: (String) -> Unit,
    onSearchSubmit: () -> Unit,
    onSelectCategory: (String?) -> Unit,
    onAdd: (CustomerProduct) -> Unit,
    onRemove: (CustomerProduct) -> Unit,
    onRefresh: () -> Unit,
    onRetry: () -> Unit,
    onGoToCart: () -> Unit,
) {
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            FirstStoreInput(
                value = searchQuery,
                onValueChange = onSearchChange,
                label = "Search milk, bread, vegetables…",
                leadingIcon = Icons.Outlined.Search,
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { onSearchChange(""); onSearchSubmit() }) {
                            Icon(Icons.Outlined.Close, contentDescription = "Clear search")
                        }
                    }
                },
            )

            // Category tiles
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item {
                    val selected = selectedCategoryId == null
                    Surface(
                        modifier = Modifier.clickable { onSelectCategory(null) },
                        shape = FirstStoreShapes.Button,
                        color = if (selected) FirstStoreColors.Primary else FirstStoreColors.Surface,
                        border = BorderStroke(1.dp, if (selected) FirstStoreColors.Primary else FirstStoreColors.Border),
                    ) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Outlined.GridView, contentDescription = null, tint = if (selected) Color.White else FirstStoreColors.Primary, modifier = Modifier.size(16.dp))
                            Text("All", style = MaterialTheme.typography.labelLarge, color = if (selected) Color.White else FirstStoreColors.Text)
                        }
                    }
                }
                items(categories) { cat ->
                    val id = cat.get("_id")?.asString ?: return@items
                    val name = cat.get("name")?.asString ?: "Category"
                    val selected = selectedCategoryId == id
                    Surface(
                        modifier = Modifier.clickable { onSelectCategory(id) },
                        shape = FirstStoreShapes.Button,
                        color = if (selected) FirstStoreColors.Primary else FirstStoreColors.Surface,
                        border = BorderStroke(1.dp, if (selected) FirstStoreColors.Primary else FirstStoreColors.Border),
                    ) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Outlined.LocalOffer, contentDescription = null, tint = if (selected) Color.White else FirstStoreColors.Primary, modifier = Modifier.size(15.dp))
                            Text(name, style = MaterialTheme.typography.labelLarge, color = if (selected) Color.White else FirstStoreColors.Text)
                        }
                    }
                }
            }
        }

        PullToRefreshBox(
            isRefreshing = refreshing,
            onRefresh = onRefresh,
            modifier = Modifier.weight(1f).fillMaxWidth(),
        ) {
            when {
                loading -> ProductSkeletonGrid()
                error != null && products.isEmpty() -> ErrorState(message = error, onRetry = onRetry)
                products.isEmpty() -> EmptyState(
                    title = "No products available",
                    subtitle = "Try another category or search term.",
                    icon = Icons.Outlined.Inventory2,
                    actionText = "Reset filters",
                    onAction = { onSearchChange(""); onSelectCategory(null) },
                )
                else -> {
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        contentPadding = PaddingValues(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(products, key = { it.id }) { p ->
                            val qty = cart[p.id]?.qty ?: 0
                            val discount = if (p.mrp > p.sellingPrice && p.mrp > 0) {
                                (((p.mrp - p.sellingPrice) / p.mrp) * 100).toInt()
                            } else 0
                            Card(
                                shape = FirstStoreShapes.Card,
                                colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
                                border = BorderStroke(1.dp, FirstStoreColors.Border),
                                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
                            ) {
                                Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Box(
                                        Modifier
                                            .fillMaxWidth()
                                            .height(105.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(FirstStoreColors.Mint),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        if (p.image != null) {
                                            AsyncImage(model = p.image, contentDescription = p.name, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                                        } else {
                                            Icon(Icons.Outlined.Inventory2, contentDescription = null, tint = FirstStoreColors.Primary)
                                        }
                                        if (discount > 0) {
                                            Box(
                                                Modifier
                                                    .align(Alignment.TopStart)
                                                    .padding(6.dp)
                                                    .background(FirstStoreColors.Primary, RoundedCornerShape(6.dp))
                                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                                            ) {
                                                Text("$discount% OFF", style = MaterialTheme.typography.labelSmall, color = Color.White, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                    }
                                    Row(
                                        modifier = Modifier
                                            .background(Color(0xFFF3F4F6), RoundedCornerShape(6.dp))
                                            .padding(horizontal = 6.dp, vertical = 2.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                                    ) {
                                        Icon(Icons.Outlined.Schedule, contentDescription = null, tint = FirstStoreColors.Primary, modifier = Modifier.size(11.dp))
                                        Text("12 MINS", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Text)
                                    }
                                    Text(p.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    Text(p.packSize, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)

                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column {
                                            Text("₹${p.sellingPrice.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Text)
                                            if (p.mrp > p.sellingPrice) {
                                                Text(
                                                    "₹${p.mrp.toInt()}",
                                                    style = MaterialTheme.typography.labelSmall.copy(textDecoration = TextDecoration.LineThrough),
                                                    color = FirstStoreColors.Secondary,
                                                )
                                            }
                                        }
                                        if (qty == 0) {
                                            OutlinedButton(
                                                onClick = { onAdd(p) },
                                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                                                shape = FirstStoreShapes.Button,
                                                border = BorderStroke(1.dp, FirstStoreColors.Primary),
                                                modifier = Modifier.heightIn(min = 40.dp),
                                            ) { Text("ADD", fontWeight = FontWeight.Bold, color = FirstStoreColors.Primary) }
                                        } else {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier
                                                    .heightIn(min = 40.dp)
                                                    .background(FirstStoreColors.Primary, FirstStoreShapes.Button)
                                                    .padding(horizontal = 4.dp, vertical = 2.dp),
                                            ) {
                                                Text("−", color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onRemove(p) }.padding(horizontal = 10.dp, vertical = 6.dp))
                                                Text("$qty", color = Color.White, fontWeight = FontWeight.Bold)
                                                Text("+", color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onAdd(p) }.padding(horizontal = 10.dp, vertical = 6.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        val count = cart.values.sumOf { it.qty }
        val total = cart.values.sumOf { it.qty * it.product.sellingPrice }
        if (count > 0) {
            Surface(color = FirstStoreColors.Pressed, shadowElevation = 4.dp) {
                Row(
                    Modifier.fillMaxWidth().clickable { onGoToCart() }.padding(horizontal = 16.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("$count items • ₹${total.toInt()}", color = Color.White, fontWeight = FontWeight.Bold)
                    Text("View Cart →", color = Color.White, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun ProductSkeletonGrid() {
    val transition = rememberInfiniteTransition(label = "skeleton")
    val alpha by transition.animateFloat(
        initialValue = 0.35f,
        targetValue = 0.75f,
        animationSpec = infiniteRepeatable(tween(700), RepeatMode.Reverse),
        label = "skeletonAlpha",
    )
    LazyVerticalGrid(
        columns = GridCells.Fixed(2),
        contentPadding = PaddingValues(12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        items(6) {
            Card(shape = FirstStoreShapes.Card, colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface)) {
                Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.fillMaxWidth().height(105.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFFE5E7EB).copy(alpha = alpha)))
                    Box(Modifier.fillMaxWidth(0.75f).height(14.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xFFE5E7EB).copy(alpha = alpha)))
                    Box(Modifier.fillMaxWidth(0.45f).height(12.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xFFE5E7EB).copy(alpha = alpha)))
                }
            }
        }
    }
}

@Composable
private fun CustomerCheckoutFlow(
    session: RoleSession,
    signedIn: Boolean,
    store: JsonObject?,
    profile: JsonObject?,
    coupons: List<JsonObject>,
    cart: Map<String, CartItem>,
    cartSyncNotice: String?,
    onAdd: (CustomerProduct) -> Unit,
    onRemove: (CustomerProduct) -> Unit,
    onOrderPlaced: (String, Double) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var step by rememberSaveable { mutableIntStateOf(0) } // 0=Cart, 1=Address, 2=Payment
    var couponCode by rememberSaveable { mutableStateOf("") }
    var discountAmount by remember { mutableDoubleStateOf(0.0) }
    var couponMsg by remember { mutableStateOf<String?>(null) }

    val savedAddresses = profile?.getAsJsonArray("addresses")?.map { it.asJsonObject } ?: emptyList()
    var house by rememberSaveable { mutableStateOf("") }
    var street by rememberSaveable { mutableStateOf("") }
    var city by rememberSaveable { mutableStateOf("") }
    var selectedLat by remember { mutableStateOf<Double?>(null) }
    var selectedLng by remember { mutableStateOf<Double?>(null) }
    var showMapPicker by remember { mutableStateOf(false) }
    var instructions by rememberSaveable { mutableStateOf("") }
    var tip by rememberSaveable { mutableIntStateOf(0) }
    var placing by remember { mutableStateOf(false) }
    var checkoutError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(savedAddresses.size) {
        if (house.isBlank() && savedAddresses.isNotEmpty()) {
            val first = savedAddresses.first()
            house = first.get("house")?.asString ?: ""
            street = first.get("street")?.asString ?: ""
            city = first.get("city")?.asString ?: ""
            val lat = first.get("lat")?.asDouble
            val lng = first.get("lng")?.asDouble
            if (lat != null && lng != null && !isFallbackCoords(lat, lng)) {
                selectedLat = lat
                selectedLng = lng
            }
        }
    }

    if (cart.isEmpty()) {
        EmptyState(
            title = "Your cart is empty",
            subtitle = "Add groceries from Shop to start an order.",
            icon = Icons.Outlined.ShoppingCart,
        )
        return
    }

    val subtotal = cart.values.sumOf { it.qty * it.product.sellingPrice }
    val deliveryFeeBase = store?.get("deliveryFee")?.asDouble ?: 20.0
    val freeThreshold = store?.get("freeDeliveryThreshold")?.asDouble ?: 199.0
    val deliveryFee = if (subtotal >= freeThreshold) 0.0 else deliveryFeeBase
    val grandTotal = (subtotal + deliveryFee - discountAmount + tip).coerceAtLeast(0.0)

    Column(Modifier.fillMaxSize()) {
        // 3-step indicator
        Row(
            modifier = Modifier.fillMaxWidth().background(FirstStoreColors.Surface).padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf("1. Cart", "2. Address", "3. Payment").forEachIndexed { idx, label ->
                val active = step == idx
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(FirstStoreShapes.Pill)
                        .background(if (active) FirstStoreColors.Primary else FirstStoreColors.Mint)
                        .clickable { if (idx == 0 || signedIn) step = idx }
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(label, style = MaterialTheme.typography.labelSmall, color = if (active) Color.White else FirstStoreColors.Pressed)
                }
            }
        }

        Column(
            Modifier.weight(1f).imePadding().verticalScroll(rememberScrollState()).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (cartSyncNotice != null) StatusPill(cartSyncNotice)

            when (step) {
                0 -> {
                    cart.values.forEach { item ->
                        FirstStoreCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(item.product.name, fontWeight = FontWeight.SemiBold)
                                    Text("${item.product.packSize} • ₹${item.product.sellingPrice.toInt()}", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                                }
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(onClick = { onRemove(item.product) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(36.dp)) { Text("−") }
                                    Text("${item.qty}", fontWeight = FontWeight.Bold)
                                    OutlinedButton(onClick = { onAdd(item.product) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(36.dp)) { Text("+") }
                                }
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        FirstStoreInput(
                            value = couponCode,
                            onValueChange = { couponCode = it.uppercase() },
                            label = "Coupon code",
                            modifier = Modifier.weight(1f),
                        )
                        FirstStorePrimaryButton(
                            text = "Apply",
                            onClick = {
                                scope.launch {
                                    couponMsg = null
                                    val storeId = store?.get("id")?.asString ?: ""
                                    val body = JsonObject().apply {
                                        addProperty("storeId", storeId)
                                        addProperty("couponCode", couponCode.trim())
                                        add("items", JsonArray().apply {
                                            cart.values.forEach { ci ->
                                                add(JsonObject().apply {
                                                    addProperty("productId", ci.product.id)
                                                    addProperty("qty", ci.qty)
                                                })
                                            }
                                        })
                                    }
                                    runCatching {
                                        val res = session.post("cart/validate", body)
                                        discountAmount = res.get("discount")?.asDouble ?: 0.0
                                        couponMsg = if (discountAmount > 0) "Saved ₹${discountAmount.toInt()}" else "Coupon checked"
                                    }.onFailure { couponMsg = it.friendlyMessage("Invalid coupon") }
                                }
                            },
                        )
                    }
                    if (coupons.isNotEmpty()) {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            coupons.forEach { c ->
                                val code = c.get("code")?.asString ?: return@forEach
                                AssistChip(onClick = { couponCode = code }, label = { Text(code) })
                            }
                        }
                    }
                    if (couponMsg != null) Text(couponMsg!!, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Pressed)
                }

                1 -> {
                    if (!signedIn) {
                        SignInCard("Sign in to continue", "Sign in to select or save your delivery address.", session)
                    } else {
                        if (savedAddresses.isNotEmpty()) {
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                savedAddresses.forEach { addr ->
                                    val label = addr.get("label")?.asString ?: addr.get("house")?.asString ?: "Saved"
                                    val aLat = addr.get("lat")?.asDouble
                                    val aLng = addr.get("lng")?.asDouble
                                    val needsPin = aLat == null || aLng == null || isFallbackCoords(aLat, aLng)
                                    FilterChip(
                                        selected = house == (addr.get("house")?.asString ?: ""),
                                        onClick = {
                                            house = addr.get("house")?.asString ?: ""
                                            street = addr.get("street")?.asString ?: ""
                                            city = addr.get("city")?.asString ?: ""
                                            if (!needsPin) {
                                                selectedLat = aLat
                                                selectedLng = aLng
                                            } else {
                                                selectedLat = null
                                                selectedLng = null
                                                showMapPicker = true
                                            }
                                        },
                                        label = { Text(if (needsPin) "$label (Re-pin)" else label) },
                                    )
                                }
                            }
                        }
                        FirstStoreInput(house, { house = it }, "House / Flat No.")
                        FirstStoreInput(street, { street = it }, "Street / Locality")
                        FirstStoreInput(city, { city = it }, "City")
                        FirstStoreOutlineButton(
                            text = if (selectedLat != null && selectedLng != null) {
                                "Pinned: %.4f, %.4f (Adjust)".format(selectedLat, selectedLng)
                            } else {
                                "Pin delivery location on map (Required)"
                            },
                            onClick = { showMapPicker = true },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        FirstStoreInput(instructions, { instructions = it }, "Delivery instructions (optional)")
                    }
                }

                2 -> {
                    Text("Rider Tip", style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0, 10, 20, 30).forEach { amt ->
                            FilterChip(selected = tip == amt, onClick = { tip = amt }, label = { Text("₹$amt") })
                        }
                    }

                    FirstStoreCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Items subtotal"); Text("₹${subtotal.toInt()}")
                        }
                        Spacer(Modifier.height(4.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Delivery fee"); Text(if (deliveryFee == 0.0) "FREE" else "₹${deliveryFee.toInt()}")
                        }
                        if (discountAmount > 0) {
                            Spacer(Modifier.height(4.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Discount"); Text("-₹${discountAmount.toInt()}", color = FirstStoreColors.Primary)
                            }
                        }
                        if (tip > 0) {
                            Spacer(Modifier.height(4.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Tip"); Text("₹$tip")
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        HorizontalDivider()
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Grand Total (Cash on Delivery)", fontWeight = FontWeight.Bold)
                            Text("₹${grandTotal.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Pressed)
                        }
                    }

                    if (checkoutError != null) ErrorBanner(checkoutError!!)
                }
            }
        }

        // Fixed bottom total + CTA bar
        Surface(color = FirstStoreColors.Surface, shadowElevation = 6.dp, border = BorderStroke(1.dp, FirstStoreColors.Border)) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Total", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                    Text("₹${grandTotal.toInt()}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                }
                when (step) {
                    0 -> FirstStorePrimaryButton(
                        text = "Continue to Address →",
                        onClick = { step = 1 },
                    )
                    1 -> FirstStorePrimaryButton(
                        text = "Continue to Payment →",
                        enabled = signedIn && house.isNotBlank() && city.trim().length >= 2 && selectedLat != null && selectedLng != null,
                        onClick = { step = 2 },
                    )
                    else -> FirstStorePrimaryButton(
                        text = "Place COD Order",
                        loading = placing,
                        enabled = signedIn && house.isNotBlank() && city.trim().length >= 2 && selectedLat != null && selectedLng != null,
                        onClick = {
                            scope.launch {
                                placing = true
                                checkoutError = null
                                val storeId = store?.get("id")?.asString ?: ""
                                val body = JsonObject().apply {
                                    addProperty("storeId", storeId)
                                    addProperty("paymentMode", "cod")
                                    if (couponCode.isNotBlank()) addProperty("couponCode", couponCode.trim())
                                    if (instructions.isNotBlank()) addProperty("instructions", instructions.trim())
                                    addProperty("tip", tip)
                                    add("deliveryAddress", JsonObject().apply {
                                        addProperty("house", house.trim())
                                        addProperty("street", street.trim())
                                        addProperty("city", city.trim())
                                        addProperty("lat", selectedLat!!)
                                        addProperty("lng", selectedLng!!)
                                    })
                                    add("items", JsonArray().apply {
                                        cart.values.forEach { ci ->
                                            add(JsonObject().apply {
                                                addProperty("productId", ci.product.id)
                                                addProperty("qty", ci.qty)
                                            })
                                        }
                                    })
                                }
                                runCatching {
                                    val res = session.post("orders", body, idempotent = true)
                                    val ord = res.getAsJsonObject("order")
                                    val id = ord?.get("_id")?.asString ?: ord?.get("id")?.asString ?: ""
                                    onOrderPlaced(id, grandTotal)
                                }.onFailure { checkoutError = it.friendlyMessage("Could not place order") }
                                placing = false
                            }
                        },
                    )
                }
            }
        }
    }

    if (showMapPicker) {
        AddressMapPickerDialog(
            initialLat = selectedLat,
            initialLng = selectedLng,
            onDismiss = { showMapPicker = false },
            onConfirm = { lat, lng, suggestedLabel ->
                selectedLat = lat
                selectedLng = lng
                if (street.isBlank() && !suggestedLabel.isNullOrBlank()) street = suggestedLabel
                showMapPicker = false
            },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CustomerOrdersTab(
    session: RoleSession,
    signedIn: Boolean,
    orders: List<JsonObject>,
    loading: Boolean,
    error: String?,
    selectedOrderId: String?,
    onSelectOrder: (String?) -> Unit,
    onReorder: (List<JsonObject>) -> Unit,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val liveEvent by session.event.collectAsState()
    val latestSocket by session.latestSocket.collectAsState()
    var detailOrder by remember { mutableStateOf<JsonObject?>(null) }
    var liveRiderLat by remember { mutableStateOf<Double?>(null) }
    var liveRiderLng by remember { mutableStateOf<Double?>(null) }
    var actionMsg by remember { mutableStateOf<String?>(null) }
    var confirmCancel by remember { mutableStateOf(false) }
    var showRateDialog by remember { mutableStateOf(false) }
    var showIssueDialog by remember { mutableStateOf(false) }
    var showChatDialog by remember { mutableStateOf(false) }
    var invoiceObj by remember { mutableStateOf<JsonObject?>(null) }

    LaunchedEffect(selectedOrderId, liveEvent) {
        if (signedIn && !selectedOrderId.isNullOrBlank()) {
            runCatching { detailOrder = session.get("orders/$selectedOrderId").getAsJsonObject("order") }
        } else {
            detailOrder = null
        }
    }

    LaunchedEffect(latestSocket) {
        val ev = latestSocket
        if (ev != null && ev.name == "rider:location" && ev.payload.isNotBlank()) {
            runCatching {
                val obj = JsonParser.parseString(ev.payload).asJsonObject
                val lat = obj.get("lat")?.asDouble
                val lng = obj.get("lng")?.asDouble
                if (lat != null && lng != null) {
                    liveRiderLat = lat
                    liveRiderLng = lng
                }
            }
        }
    }

    if (!signedIn) {
        SignInCard("Sign in to view orders", "Track deliveries live and view your delivery OTP.", session)
        return
    }

    if (detailOrder != null) {
        val ord = detailOrder!!
        val status = ord.get("status")?.asString ?: ""
        val orderNum = ord.get("orderNumber")?.asString ?: selectedOrderId
        val otp = ord.get("deliveryOtp")?.asString
        val grandTotal = ord.getAsJsonObject("bill")?.get("grandTotal")?.asDouble ?: 0.0
        val canCancel = status in listOf("placed", "accepted_by_store", "packing")
        val riderObj = ord.getAsJsonObject("riderId")
        val riderPhone = riderObj?.get("phone")?.asString
        val ordItems = ord.getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()

        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            TextButton(onClick = { onSelectOrder(null) }) { Text("← Back to Orders") }

            FirstStoreCard {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Order #$orderNum", style = MaterialTheme.typography.titleMedium)
                    StatusPill(status.replace('_', ' ').uppercase())
                }
                Spacer(Modifier.height(6.dp))
                Text("Total: ₹${grandTotal.toInt()}", fontWeight = FontWeight.SemiBold)

                // Step timeline
                Spacer(Modifier.height(10.dp))
                val steps = listOf("placed" to "Placed", "packing" to "Packing", "packed" to "Packed", "out_for_delivery" to "On the way", "delivered" to "Delivered")
                val curIdx = steps.indexOfFirst { it.first == status }.let { if (it < 0 && status == "rider_assigned") 2 else if (it < 0 && status == "accepted_by_store") 1 else it }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    steps.forEachIndexed { idx, (_, label) ->
                        val reached = curIdx >= idx
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                            Box(
                                Modifier
                                    .size(18.dp)
                                    .clip(CircleShape)
                                    .background(if (reached) FirstStoreColors.Primary else FirstStoreColors.Border),
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(label, style = MaterialTheme.typography.labelSmall, color = if (reached) FirstStoreColors.Primary else FirstStoreColors.Secondary)
                        }
                    }
                }
            }

            if (!otp.isNullOrBlank() && status != "delivered" && !status.startsWith("cancelled")) {
                FirstStoreCard(containerColor = FirstStoreColors.Mint) {
                    Text("DELIVERY OTP", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Pressed)
                    Text(otp, style = MaterialTheme.typography.headlineLarge.copy(letterSpacing = 6.sp), color = FirstStoreColors.Primary)
                    Text("Share this 4-digit OTP with your rider at delivery.", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                }
            }

            if (!riderPhone.isNullOrBlank()) {
                FirstStoreOutlineButton(
                    text = "Call Rider (${riderObj.get("name")?.asString ?: "Rider"})",
                    onClick = {
                        context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$riderPhone")))
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // Live Tracking Map
            val trackingPins = buildList {
                val storeCoords = ord.getAsJsonObject("storeId")?.getAsJsonObject("location")?.getAsJsonArray("coordinates")
                if (storeCoords != null && storeCoords.size() >= 2) {
                    add(MapPin("store", storeCoords[1].asDouble, storeCoords[0].asDouble, ord.getAsJsonObject("storeId")?.get("name")?.asString ?: "Store", colorHex = android.graphics.Color.parseColor("#1F7A4D")))
                }
                val dropAddr = ord.getAsJsonObject("deliveryAddress")
                val dLat = dropAddr?.get("lat")?.asDouble
                val dLng = dropAddr?.get("lng")?.asDouble
                if (dLat != null && dLng != null && !isFallbackCoords(dLat, dLng)) {
                    add(MapPin("drop", dLat, dLng, "Your Delivery Address", colorHex = android.graphics.Color.parseColor("#F5A623")))
                }
                val riderCoords = riderObj?.getAsJsonObject("location")?.getAsJsonArray("coordinates")
                val rLat = liveRiderLat ?: riderCoords?.takeIf { it.size() >= 2 }?.get(1)?.asDouble
                val rLng = liveRiderLng ?: riderCoords?.takeIf { it.size() >= 2 }?.get(0)?.asDouble
                if (rLat != null && rLng != null) {
                    add(MapPin("rider", rLat, rLng, "Rider", colorHex = android.graphics.Color.parseColor("#2563EB")))
                }
            }
            if (trackingPins.isNotEmpty()) {
                OsmMapView(
                    pins = trackingPins,
                    autoFitPins = true,
                    routePoints = trackingPins.map { org.osmdroid.util.GeoPoint(it.lat, it.lng) },
                    modifier = Modifier.fillMaxWidth().height(220.dp),
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                FirstStoreOutlineButton(text = "Reorder", onClick = { onReorder(ordItems) }, modifier = Modifier.weight(1f))
                FirstStoreOutlineButton(text = "Chat", onClick = { showChatDialog = true }, modifier = Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                FirstStoreOutlineButton(
                    text = "Invoice",
                    onClick = {
                        scope.launch {
                            runCatching { invoiceObj = session.get("orders/$selectedOrderId/invoice").getAsJsonObject("invoice") }
                                .onFailure { actionMsg = it.friendlyMessage("Invoice unavailable") }
                        }
                    },
                    modifier = Modifier.weight(1f),
                )
                FirstStoreOutlineButton(text = "Report Issue", onClick = { showIssueDialog = true }, modifier = Modifier.weight(1f))
            }

            if (status == "delivered") {
                FirstStorePrimaryButton(text = "Rate Order", onClick = { showRateDialog = true }, modifier = Modifier.fillMaxWidth())
            }

            if (canCancel) {
                OutlinedButton(
                    onClick = { confirmCancel = true },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Cancel Order", color = FirstStoreColors.Error) }
            }
            if (actionMsg != null) StatusPill(actionMsg!!)
        }

        if (confirmCancel) {
            AlertDialog(
                onDismissRequest = { confirmCancel = false },
                title = { Text("Cancel this order?") },
                text = { Text("Your order will be cancelled immediately if packing hasn't finished.") },
                confirmButton = {
                    Button(onClick = {
                        confirmCancel = false
                        scope.launch {
                            runCatching {
                                session.post("orders/$selectedOrderId/cancel", JsonObject().apply { addProperty("reason", "Changed my mind") })
                                actionMsg = "Order cancelled"
                                onRefresh()
                            }.onFailure { actionMsg = it.friendlyMessage("Could not cancel") }
                        }
                    }) { Text("Yes, Cancel") }
                },
                dismissButton = { TextButton(onClick = { confirmCancel = false }) { Text("Keep Order") } },
            )
        }

        if (showRateDialog) {
            var stars by remember { mutableIntStateOf(5) }
            var comment by remember { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { showRateDialog = false },
                title = { Text("Rate Delivery & Items") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            (1..5).forEach { s ->
                                FilterChip(selected = stars == s, onClick = { stars = s }, label = { Text("$s ★") })
                            }
                        }
                        FirstStoreInput(comment, { comment = it }, "Comment (optional)")
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        scope.launch {
                            val body = JsonObject().apply {
                                addProperty("deliveryStars", stars)
                                addProperty("itemStars", stars)
                                if (comment.isNotBlank()) addProperty("comment", comment.trim())
                            }
                            runCatching {
                                session.post("orders/$selectedOrderId/rate", body)
                                actionMsg = "Thanks for your rating!"
                                showRateDialog = false
                            }.onFailure { actionMsg = it.friendlyMessage("Could not submit rating") }
                        }
                    }) { Text("Submit") }
                },
                dismissButton = { TextButton(onClick = { showRateDialog = false }) { Text("Close") } },
            )
        }

        if (showIssueDialog) {
            var desc by remember { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { showIssueDialog = false },
                title = { Text("Report an Issue") },
                text = { FirstStoreInput(desc, { desc = it }, "Describe the issue (missing/damaged item)") },
                confirmButton = {
                    Button(onClick = {
                        scope.launch {
                            val body = JsonObject().apply {
                                addProperty("category", "missing_item")
                                addProperty("description", desc.trim().ifBlank { "Order issue" })
                            }
                            runCatching {
                                session.post("orders/$selectedOrderId/issue", body)
                                actionMsg = "Support ticket created."
                                showIssueDialog = false
                            }.onFailure { actionMsg = it.friendlyMessage("Could not report issue") }
                        }
                    }) { Text("Submit") }
                },
                dismissButton = { TextButton(onClick = { showIssueDialog = false }) { Text("Cancel") } },
            )
        }

        if (showChatDialog) {
            var messages by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
            var msgText by remember { mutableStateOf("") }
            LaunchedEffect(Unit) {
                runCatching { messages = session.get("orders/$selectedOrderId/chat").getAsJsonArray("messages")?.map { it.asJsonObject } ?: emptyList() }
            }
            AlertDialog(
                onDismissRequest = { showChatDialog = false },
                title = { Text("Order Support Chat") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (messages.isEmpty()) Text("No messages yet.", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                        messages.takeLast(6).forEach { m ->
                            Text("${m.get("sender")?.asString ?: "Support"}: ${m.get("text")?.asString ?: ""}", style = MaterialTheme.typography.bodySmall)
                        }
                        FirstStoreInput(msgText, { msgText = it }, "Type a message")
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        scope.launch {
                            val body = JsonObject().apply { addProperty("text", msgText.trim()) }
                            runCatching {
                                session.post("orders/$selectedOrderId/chat", body)
                                msgText = ""
                                messages = session.get("orders/$selectedOrderId/chat").getAsJsonArray("messages")?.map { it.asJsonObject } ?: emptyList()
                            }
                        }
                    }, enabled = msgText.isNotBlank()) { Text("Send") }
                },
                dismissButton = { TextButton(onClick = { showChatDialog = false }) { Text("Close") } },
            )
        }

        if (invoiceObj != null) {
            val inv = invoiceObj!!
            AlertDialog(
                onDismissRequest = { invoiceObj = null },
                title = { Text("Invoice ${inv.get("invoiceNumber")?.asString ?: ""}") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Seller: ${inv.get("sellerName")?.asString ?: "FirstStore"}")
                        Text("GSTIN: ${inv.get("sellerGstin")?.asString ?: "N/A"}")
                        Text("FSSAI: ${inv.get("sellerFssai")?.asString ?: "N/A"}")
                        Text("Total: ₹${grandTotal.toInt()}", fontWeight = FontWeight.Bold)
                    }
                },
                confirmButton = { TextButton(onClick = { invoiceObj = null }) { Text("Done") } },
            )
        }
        return
    }

    PullToRefreshBox(
        isRefreshing = loading,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize(),
    ) {
        when {
            error != null && orders.isEmpty() -> ErrorState(error, onRetry = onRefresh)
            orders.isEmpty() -> EmptyState("No orders yet", "Your placed orders will appear here.", Icons.AutoMirrored.Outlined.ReceiptLong)
            else -> {
                LazyColumn(contentPadding = PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(orders) { ord ->
                        val id = ord.get("_id")?.asString ?: ""
                        val num = ord.get("orderNumber")?.asString ?: id.takeLast(6)
                        val status = ord.get("status")?.asString ?: ""
                        val total = ord.getAsJsonObject("bill")?.get("grandTotal")?.asDouble ?: 0.0
                        val storeName = ord.getAsJsonObject("storeId")?.get("name")?.asString ?: "Store"
                        FirstStoreCard(modifier = Modifier.fillMaxWidth().clickable { onSelectOrder(id) }) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("#$num • $storeName", fontWeight = FontWeight.Bold)
                                    Text("₹${total.toInt()}", color = FirstStoreColors.Secondary, style = MaterialTheme.typography.bodySmall)
                                }
                                StatusPill(status.replace('_', ' '))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CustomerAccountTab(
    session: RoleSession,
    signedIn: Boolean,
    profile: JsonObject?,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var showAddAddress by remember { mutableStateOf(false) }
    var repinAddr by remember { mutableStateOf<JsonObject?>(null) }
    var confirmLogout by remember { mutableStateOf(false) }
    var showEditProfile by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var accountMsg by remember { mutableStateOf<String?>(null) }
    var accountErr by remember { mutableStateOf<String?>(null) }
    var infoTitle by remember { mutableStateOf<String?>(null) }
    var infoBody by remember { mutableStateOf("") }

    if (!signedIn) {
        SignInCard("Customer Sign In", "Sign in with your FirstStore email & password or Google.", session)
        return
    }

    val name = profile?.get("name")?.asString ?: "Customer"
    val phone = profile?.get("phone")?.asString ?: ""
    val email = profile?.get("email")?.asString ?: ""
    val addresses = profile?.getAsJsonArray("addresses")?.map { it.asJsonObject } ?: emptyList()

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FirstStoreCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    if (phone.isNotBlank()) Text(phone, color = FirstStoreColors.Secondary)
                    if (email.isNotBlank()) Text(email, color = FirstStoreColors.Secondary)
                }
                TextButton(onClick = { showEditProfile = true }) { Text("Edit") }
            }
        }

        if (accountMsg != null) {
            Text(accountMsg!!, color = FirstStoreColors.Pressed, style = MaterialTheme.typography.bodySmall)
        }
        if (accountErr != null) {
            Text(accountErr!!, color = FirstStoreColors.Error, style = MaterialTheme.typography.bodySmall)
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Saved Addresses", style = MaterialTheme.typography.titleMedium)
            TextButton(onClick = { showAddAddress = true }) { Text("+ Add") }
        }

        if (addresses.isEmpty()) {
            Text("No saved addresses yet.", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
        } else {
            addresses.forEach { addr ->
                val addrId = addr.get("_id")?.asString ?: ""
                val label = addr.get("label")?.asString ?: "Address"
                val aLat = addr.get("lat")?.asDouble
                val aLng = addr.get("lng")?.asDouble
                val needsRepin = aLat == null || aLng == null || isFallbackCoords(aLat, aLng)
                val line = listOfNotNull(addr.get("house")?.asString, addr.get("street")?.asString, addr.get("city")?.asString).joinToString(", ")
                FirstStoreCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(label, fontWeight = FontWeight.SemiBold)
                            Text(line, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                            if (needsRepin) {
                                TextButton(onClick = { repinAddr = addr }, contentPadding = PaddingValues(0.dp)) {
                                    Text("Needs exact pin — Tap to re-pin", color = FirstStoreColors.Accent, style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                        IconButton(onClick = {
                            scope.launch { runCatching { session.delete("addresses/$addrId"); onRefresh() } }
                        }) { Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = FirstStoreColors.Error) }
                    }
                }
            }
        }

        FirstStoreCard {
            ListItem(
                headlineContent = { Text("Help & Support") },
                leadingContent = { Icon(Icons.Outlined.HelpOutline, null) },
                modifier = Modifier.clickable {
                    infoTitle = "Help & Support"
                    infoBody = "Need help with an order or refund? Contact support@firststore.cv or use Report Issue on any order."
                },
            )
            HorizontalDivider()
            ListItem(
                headlineContent = { Text("Privacy Policy") },
                leadingContent = { Icon(Icons.Outlined.PrivacyTip, null) },
                modifier = Modifier.clickable {
                    infoTitle = "Privacy Policy"
                    infoBody = "FirstStore uses your location and contact details only to deliver orders and send order status updates."
                },
            )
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

    if (showEditProfile) {
        var newName by remember(name) { mutableStateOf(name) }
        AlertDialog(
            onDismissRequest = { showEditProfile = false },
            title = { Text("Edit Profile") },
            text = {
                FirstStoreInput(value = newName, onValueChange = { newName = it }, label = "Full name")
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            runCatching {
                                val body = JsonObject().apply { addProperty("name", newName.trim()) }
                                session.patch("profile", body)
                                showEditProfile = false
                                accountMsg = "Profile updated."
                                accountErr = null
                                onRefresh()
                            }.onFailure { accountErr = it.apiError()?.message ?: it.message ?: "Request failed" }
                        }
                    },
                    enabled = newName.trim().length >= 2,
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showEditProfile = false }) { Text("Cancel") } },
        )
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
            title = { Text("Delete account?") },
            text = { Text("This permanently anonymises your profile, removes your saved addresses and Firebase link, and cannot be undone.") },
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
            title = { Text("Sign out?") },
            text = { Text("You'll need to sign in again to place orders or view tracking.") },
            confirmButton = {
                Button(onClick = { confirmLogout = false; scope.launch { runCatching { session.logout() } } }) { Text("Sign out") }
            },
            dismissButton = { TextButton(onClick = { confirmLogout = false }) { Text("Cancel") } },
        )
    }

    if (showAddAddress) {
        var label by remember { mutableStateOf("Home") }
        var house by remember { mutableStateOf("") }
        var street by remember { mutableStateOf("") }
        var city by remember { mutableStateOf("") }
        var pinnedLat by remember { mutableStateOf<Double?>(null) }
        var pinnedLng by remember { mutableStateOf<Double?>(null) }
        var showPinDialog by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showAddAddress = false },
            title = { Text("Add Address") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FirstStoreInput(label, { label = it }, "Label (Home/Work)")
                    FirstStoreInput(house, { house = it }, "House / Flat")
                    FirstStoreInput(street, { street = it }, "Street")
                    FirstStoreInput(city, { city = it }, "City")
                    FirstStoreOutlineButton(
                        text = if (pinnedLat != null && pinnedLng != null) "Pinned: %.4f, %.4f".format(pinnedLat, pinnedLng) else "Pin location on map (Required)",
                        onClick = { showPinDialog = true },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        val body = JsonObject().apply {
                            addProperty("label", label.trim())
                            addProperty("house", house.trim())
                            addProperty("street", street.trim())
                            addProperty("city", city.trim())
                            addProperty("lat", pinnedLat!!)
                            addProperty("lng", pinnedLng!!)
                        }
                        runCatching { session.post("addresses", body); onRefresh(); showAddAddress = false }
                    }
                }, enabled = house.isNotBlank() && city.isNotBlank() && pinnedLat != null && pinnedLng != null) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddAddress = false }) { Text("Cancel") } },
        )

        if (showPinDialog) {
            AddressMapPickerDialog(
                initialLat = pinnedLat,
                initialLng = pinnedLng,
                onDismiss = { showPinDialog = false },
                onConfirm = { lat, lng, suggestedLabel ->
                    pinnedLat = lat
                    pinnedLng = lng
                    if (street.isBlank() && !suggestedLabel.isNullOrBlank()) street = suggestedLabel
                    showPinDialog = false
                },
            )
        }
    }

    if (repinAddr != null) {
        val target = repinAddr!!
        val oldId = target.get("_id")?.asString ?: ""
        AddressMapPickerDialog(
            initialLat = null,
            initialLng = null,
            onDismiss = { repinAddr = null },
            onConfirm = { lat, lng, _ ->
                scope.launch {
                    val body = JsonObject().apply {
                        addProperty("label", target.get("label")?.asString ?: "Home")
                        addProperty("house", target.get("house")?.asString ?: "")
                        addProperty("street", target.get("street")?.asString ?: "")
                        addProperty("city", target.get("city")?.asString ?: "")
                        addProperty("lat", lat)
                        addProperty("lng", lng)
                    }
                    runCatching {
                        session.post("addresses", body)
                        if (oldId.isNotBlank()) runCatching { session.delete("addresses/$oldId") }
                        onRefresh()
                        repinAddr = null
                    }
                }
            },
        )
    }
}
