package `in`.firststore.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.google.gson.JsonArray
import com.google.gson.JsonObject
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

    var tab by remember { mutableIntStateOf(0) }
    var store by remember { mutableStateOf<JsonObject?>(null) }
    var categories by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var products by remember { mutableStateOf<List<CustomerProduct>>(emptyList()) }
    var coupons by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var selectedCategoryId by remember { mutableStateOf<String?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var homeLoading by remember { mutableStateOf(true) }
    var homeError by remember { mutableStateOf<String?>(null) }

    val cart = remember { mutableStateMapOf<String, CartItem>() }
    var profile by remember { mutableStateOf<JsonObject?>(null) }
    var orders by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var selectedOrderId by remember { mutableStateOf<String?>(null) }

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

    suspend fun loadHome() {
        homeLoading = true
        homeError = null
        runCatching {
            val res = session.getPublic("home")
            store = res.getAsJsonObject("store")
            categories = res.getAsJsonArray("categories")?.map { it.asJsonObject } ?: emptyList()
            val rails = res.getAsJsonObject("rails")
            products = parseProducts(rails?.getAsJsonArray("allProducts") ?: rails?.getAsJsonArray("trending"))
            coupons = runCatching {
                session.getPublic("coupons").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()
            }.getOrDefault(emptyList())
        }.onFailure {
            homeError = it.friendlyMessage("Could not load store catalog")
        }
        homeLoading = false
    }

    suspend fun searchProducts(query: String, catId: String?) {
        homeLoading = true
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
        runCatching { profile = session.profile().getAsJsonObject("customer") }
        runCatching {
            orders = session.get("orders").getAsJsonArray("items")?.map { it.asJsonObject } ?: emptyList()
        }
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
        if (signedIn && latestSocket != null) {
            loadAccountAndOrders()
        }
    }

    val totalCartCount = cart.values.sumOf { it.qty }

    BackHandler {
        when {
            tab == 2 && selectedOrderId != null -> selectedOrderId = null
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
                        Text("FirstStore Shop", fontWeight = FontWeight.Bold, color = Color.White)
                        val storeName = store?.get("name")?.asString
                        val eta = store?.get("etaMins")?.asInt
                        if (storeName != null) {
                            Text(
                                "$storeName • ${eta ?: 12} mins",
                                style = MaterialTheme.typography.labelSmall,
                                color = FirstStoreColors.Brand100,
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Brand600),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = FirstStoreColors.Surface) {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Outlined.Storefront, contentDescription = "Shop") },
                    label = { Text("Shop") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = {
                        BadgedBox(badge = {
                            if (totalCartCount > 0) Badge { Text("$totalCartCount") }
                        }) {
                            Icon(Icons.Outlined.ShoppingCart, contentDescription = "Cart")
                        }
                    },
                    label = { Text("Cart") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2; scope.launch { loadAccountAndOrders() } },
                    icon = { Icon(Icons.Outlined.ReceiptLong, contentDescription = "Orders") },
                    label = { Text("Orders") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = { Icon(Icons.Outlined.Person, contentDescription = "Account") },
                    label = { Text("Account") },
                )
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (tab) {
                0 -> CustomerHomeTab(
                    categories = categories,
                    products = products,
                    selectedCategoryId = selectedCategoryId,
                    searchQuery = searchQuery,
                    loading = homeLoading,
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
                        if (cur < p.stockAvailable) cart[p.id] = CartItem(p, cur + 1)
                    },
                    onRemove = { p ->
                        val cur = cart[p.id]?.qty ?: 0
                        if (cur <= 1) cart.remove(p.id) else cart[p.id] = CartItem(p, cur - 1)
                    },
                    onGoToCart = { tab = 1 },
                )

                1 -> CustomerCartTab(
                    session = session,
                    signedIn = signedIn,
                    store = store,
                    profile = profile,
                    coupons = coupons,
                    cart = cart,
                    onAdd = { p ->
                        val cur = cart[p.id]?.qty ?: 0
                        if (cur < p.stockAvailable) cart[p.id] = CartItem(p, cur + 1)
                    },
                    onRemove = { p ->
                        val cur = cart[p.id]?.qty ?: 0
                        if (cur <= 1) cart.remove(p.id) else cart[p.id] = CartItem(p, cur - 1)
                    },
                    onOrderPlaced = { newOrderId ->
                        cart.clear()
                        selectedOrderId = newOrderId
                        tab = 2
                        scope.launch { loadAccountAndOrders() }
                    },
                )

                2 -> CustomerOrdersTab(
                    session = session,
                    signedIn = signedIn,
                    orders = orders,
                    selectedOrderId = selectedOrderId,
                    onSelectOrder = { id ->
                        selectedOrderId = id
                        if (id != null) session.listen(orderId = id)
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

@Composable
private fun CustomerHomeTab(
    categories: List<JsonObject>,
    products: List<CustomerProduct>,
    selectedCategoryId: String?,
    searchQuery: String,
    loading: Boolean,
    error: String?,
    cart: Map<String, CartItem>,
    onSearchChange: (String) -> Unit,
    onSearchSubmit: () -> Unit,
    onSelectCategory: (String?) -> Unit,
    onAdd: (CustomerProduct) -> Unit,
    onRemove: (CustomerProduct) -> Unit,
    onGoToCart: () -> Unit,
) {
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text("Search milk, bread, vegetables…") },
                singleLine = true,
                trailingIcon = {
                    IconButton(onClick = onSearchSubmit) {
                        Icon(Icons.Outlined.Search, contentDescription = "Search")
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            )

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = selectedCategoryId == null,
                    onClick = { onSelectCategory(null) },
                    label = { Text("All") },
                )
                categories.forEach { cat ->
                    val id = cat.get("_id")?.asString ?: return@forEach
                    val name = cat.get("name")?.asString ?: "Category"
                    FilterChip(
                        selected = selectedCategoryId == id,
                        onClick = { onSelectCategory(id) },
                        label = { Text(name) },
                    )
                }
            }
        }

        if (error != null) {
            Text(error, color = FirstStoreColors.Danger, modifier = Modifier.padding(16.dp))
        }

        if (loading) {
            LoadingState("Loading store catalog…", Modifier.weight(1f))
        } else if (products.isEmpty()) {
            EmptyState(
                title = "No products available",
                subtitle = "Try another category or search term.",
                icon = Icons.Outlined.Inventory2,
                modifier = Modifier.weight(1f),
            )
        } else {
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                contentPadding = PaddingValues(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f),
            ) {
                items(products, key = { it.id }) { p ->
                    val qty = cart[p.id]?.qty ?: 0
                    val discount = if (p.mrp > p.sellingPrice && p.mrp > 0) {
                        (((p.mrp - p.sellingPrice) / p.mrp) * 100).toInt()
                    } else 0
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
                        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
                    ) {
                        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(
                                Modifier
                                    .fillMaxWidth()
                                    .height(105.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(FirstStoreColors.Brand50),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (p.image != null) {
                                    AsyncImage(
                                        model = p.image,
                                        contentDescription = p.name,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                } else {
                                    Icon(Icons.Outlined.Inventory2, contentDescription = null, tint = FirstStoreColors.Brand600)
                                }
                                if (discount > 0) {
                                    Box(
                                        Modifier
                                            .align(Alignment.TopStart)
                                            .padding(6.dp)
                                            .background(FirstStoreColors.Primary, RoundedCornerShape(6.dp))
                                            .padding(horizontal = 6.dp, vertical = 2.dp)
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
                            if (p.brand.isNotBlank()) {
                                Text(p.brand, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.TextSecondary, maxLines = 1)
                            }
                            Text(p.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(p.packSize, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.TextSecondary)

                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column {
                                    Text("₹${p.sellingPrice.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.TextPrimary)
                                    if (p.mrp > p.sellingPrice) {
                                        Text(
                                            "₹${p.mrp.toInt()}",
                                            style = MaterialTheme.typography.labelSmall.copy(textDecoration = TextDecoration.LineThrough),
                                            color = FirstStoreColors.TextSecondary,
                                        )
                                    }
                                }
                // Outlined ADD or green minus/qty/plus control
                                if (qty == 0) {
                                    OutlinedButton(
                                        onClick = { onAdd(p) },
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                                        shape = FirstStoreShapes.Button,
                                        border = androidx.compose.foundation.BorderStroke(1.dp, FirstStoreColors.Primary),
                                        modifier = Modifier.heightIn(min = 38.dp),
                                    ) { Text("ADD", fontWeight = FontWeight.Bold, color = FirstStoreColors.Primary) }
                                } else {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .heightIn(min = 38.dp)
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

        val count = cart.values.sumOf { it.qty }
        val total = cart.values.sumOf { it.qty * it.product.sellingPrice }
        if (count > 0) {
            Surface(color = FirstStoreColors.Brand700, shadowElevation = 4.dp) {
                Row(
                    Modifier.fillMaxWidth().clickable { onGoToCart() }.padding(horizontal = 16.dp, vertical = 12.dp),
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
private fun CustomerCartTab(
    session: RoleSession,
    signedIn: Boolean,
    store: JsonObject?,
    profile: JsonObject?,
    coupons: List<JsonObject>,
    cart: Map<String, CartItem>,
    onAdd: (CustomerProduct) -> Unit,
    onRemove: (CustomerProduct) -> Unit,
    onOrderPlaced: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var couponCode by remember { mutableStateOf("") }
    var discountAmount by remember { mutableDoubleStateOf(0.0) }
    var couponMsg by remember { mutableStateOf<String?>(null) }

    val savedAddresses = profile?.getAsJsonArray("addresses")?.map { it.asJsonObject } ?: emptyList()
    var house by remember { mutableStateOf("") }
    var street by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("New Delhi") }
    var selectedLat by remember { mutableDoubleStateOf(28.5355) }
    var selectedLng by remember { mutableDoubleStateOf(77.2100) }
    var instructions by remember { mutableStateOf("") }
    var tip by remember { mutableIntStateOf(0) }
    var placing by remember { mutableStateOf(false) }
    var checkoutError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(savedAddresses.size) {
        if (house.isBlank() && savedAddresses.isNotEmpty()) {
            val first = savedAddresses.first()
            house = first.get("house")?.asString ?: ""
            street = first.get("street")?.asString ?: ""
            city = first.get("city")?.asString ?: "New Delhi"
            selectedLat = first.get("lat")?.asDouble ?: 28.5355
            selectedLng = first.get("lng")?.asDouble ?: 77.2100
        }
    }

    if (cart.isEmpty()) {
        Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text("Your cart is empty. Add items from Shop to place an order.", color = FirstStoreColors.TextSecondary)
        }
        return
    }

    val subtotal = cart.values.sumOf { it.qty * it.product.sellingPrice }
    val deliveryFeeBase = store?.get("deliveryFee")?.asDouble ?: 20.0
    val freeThreshold = store?.get("freeDeliveryThreshold")?.asDouble ?: 199.0
    val deliveryFee = if (subtotal >= freeThreshold) 0.0 else deliveryFeeBase
    val grandTotal = (subtotal + deliveryFee - discountAmount + tip).coerceAtLeast(0.0)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Cart Items", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        cart.values.forEach { item ->
            Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(12.dp)) {
                Row(
                    Modifier.fillMaxWidth().padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(item.product.name, fontWeight = FontWeight.SemiBold)
                        Text("${item.product.packSize} • ₹${item.product.sellingPrice.toInt()}", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { onRemove(item.product) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(32.dp)) { Text("−") }
                        Text("${item.qty}", fontWeight = FontWeight.Bold)
                        OutlinedButton(onClick = { onAdd(item.product) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(32.dp)) { Text("+") }
                    }
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = couponCode,
                onValueChange = { couponCode = it.uppercase() },
                label = { Text("Coupon code") },
                singleLine = true,
                modifier = Modifier.weight(1f),
            )
            Button(onClick = {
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
                    }.onFailure {
                        couponMsg = it.friendlyMessage("Invalid coupon")
                    }
                }
            }) { Text("Apply") }
        }
        if (coupons.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                coupons.forEach { c ->
                    val code = c.get("code")?.asString ?: return@forEach
                    AssistChip(onClick = { couponCode = code }, label = { Text(code) })
                }
            }
        }
        if (couponMsg != null) Text(couponMsg!!, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Brand700)

        if (!signedIn) {
            SignInCard(
                title = "Sign in to checkout",
                subtitle = "Your cart items are saved. Sign in to confirm your delivery address and place the order.",
                session = session,
            )
        } else {
            Text("Delivery Address", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (savedAddresses.isNotEmpty()) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    savedAddresses.forEach { addr ->
                        val label = addr.get("label")?.asString ?: addr.get("house")?.asString ?: "Saved"
                        FilterChip(
                            selected = house == (addr.get("house")?.asString ?: ""),
                            onClick = {
                                house = addr.get("house")?.asString ?: ""
                                street = addr.get("street")?.asString ?: ""
                                city = addr.get("city")?.asString ?: "New Delhi"
                                selectedLat = addr.get("lat")?.asDouble ?: 28.5355
                                selectedLng = addr.get("lng")?.asDouble ?: 77.2100
                            },
                            label = { Text(label) },
                        )
                    }
                }
            }
            OutlinedTextField(house, { house = it }, label = { Text("House / Flat No.") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(street, { street = it }, label = { Text("Street / Locality") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(city, { city = it }, label = { Text("City") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(instructions, { instructions = it }, label = { Text("Delivery instructions (optional)") }, modifier = Modifier.fillMaxWidth())

            Text("Rider Tip", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0, 10, 20, 30).forEach { amt ->
                    FilterChip(selected = tip == amt, onClick = { tip = amt }, label = { Text("₹$amt") })
                }
            }

            Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Items subtotal"); Text("₹${subtotal.toInt()}")
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Delivery fee"); Text(if (deliveryFee == 0.0) "FREE" else "₹${deliveryFee.toInt()}")
                    }
                    if (discountAmount > 0) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Discount"); Text("-₹${discountAmount.toInt()}", color = FirstStoreColors.Brand600)
                        }
                    }
                    if (tip > 0) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Tip"); Text("₹$tip")
                        }
                    }
                    HorizontalDivider()
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Grand Total (COD)", fontWeight = FontWeight.Bold)
                        Text("₹${grandTotal.toInt()}", fontWeight = FontWeight.Bold, color = FirstStoreColors.Brand700)
                    }
                }
            }

            if (checkoutError != null) {
                Text(checkoutError!!, color = FirstStoreColors.Danger, style = MaterialTheme.typography.bodySmall)
            }

            Button(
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
                                addProperty("lat", selectedLat)
                                addProperty("lng", selectedLng)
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
                            onOrderPlaced(id)
                        }.onFailure {
                            checkoutError = it.friendlyMessage("Could not place order")
                        }
                        placing = false
                    }
                },
                enabled = !placing && house.isNotBlank() && city.trim().length >= 2,
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(12.dp),
            ) {
                if (placing) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                else Text("Place COD Order • ₹${grandTotal.toInt()}", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun CustomerOrdersTab(
    session: RoleSession,
    signedIn: Boolean,
    orders: List<JsonObject>,
    selectedOrderId: String?,
    onSelectOrder: (String?) -> Unit,
    onRefresh: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val liveEvent by session.event.collectAsState()
    var detailOrder by remember { mutableStateOf<JsonObject?>(null) }
    var actionMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(selectedOrderId, liveEvent) {
        if (signedIn && !selectedOrderId.isNullOrBlank()) {
            runCatching { detailOrder = session.get("orders/$selectedOrderId").getAsJsonObject("order") }
        } else {
            detailOrder = null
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

        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            TextButton(onClick = { onSelectOrder(null) }) { Text("← Back to Orders") }
            Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Order #$orderNum", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        StatusPill(status.replace('_', ' ').uppercase())
                    }
                    Text("Total: ₹${grandTotal.toInt()}", fontWeight = FontWeight.SemiBold)
                    if (!otp.isNullOrBlank() && status != "delivered" && !status.startsWith("cancelled")) {
                        Box(Modifier.fillMaxWidth().background(FirstStoreColors.Brand50, RoundedCornerShape(10.dp)).padding(12.dp)) {
                            Text("Delivery OTP: $otp", fontWeight = FontWeight.Bold, color = FirstStoreColors.Brand700)
                        }
                    }
                    if (liveEvent.isNotBlank()) {
                        Text("Live update: $liveEvent", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                    }
                }
            }

            if (canCancel) {
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            runCatching {
                                session.post("orders/$selectedOrderId/cancel", JsonObject().apply { addProperty("reason", "Changed my mind") })
                                actionMsg = "Order cancelled"
                                onRefresh()
                            }.onFailure { actionMsg = it.friendlyMessage("Could not cancel") }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Cancel Order", color = FirstStoreColors.Danger) }
            }
            if (actionMsg != null) Text(actionMsg!!, color = FirstStoreColors.Brand700)
        }
        return
    }

    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Your Orders", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            TextButton(onClick = onRefresh) { Text("Refresh") }
        }
        if (orders.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No orders yet.", color = FirstStoreColors.TextSecondary)
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(orders) { ord ->
                    val id = ord.get("_id")?.asString ?: ""
                    val num = ord.get("orderNumber")?.asString ?: id.takeLast(6)
                    val status = ord.get("status")?.asString ?: ""
                    val total = ord.getAsJsonObject("bill")?.get("grandTotal")?.asDouble ?: 0.0
                    val storeName = ord.getAsJsonObject("storeId")?.get("name")?.asString ?: "Store"
                    Card(
                        modifier = Modifier.fillMaxWidth().clickable { onSelectOrder(id) },
                        colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("#$num • $storeName", fontWeight = FontWeight.Bold)
                                Text("₹${total.toInt()}", color = FirstStoreColors.TextSecondary, style = MaterialTheme.typography.bodySmall)
                            }
                            StatusPill(status.replace('_', ' '))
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

    if (!signedIn) {
        SignInCard("Customer Sign In", "Sign in with your FirstStore email & password or Google.", session)
        return
    }

    val name = profile?.get("name")?.asString ?: "Customer"
    val phone = profile?.get("phone")?.asString ?: ""
    val email = profile?.get("email")?.asString ?: ""
    val addresses = profile?.getAsJsonArray("addresses")?.map { it.asJsonObject } ?: emptyList()

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(16.dp)) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                if (phone.isNotBlank()) Text(phone, color = FirstStoreColors.TextSecondary)
                if (email.isNotBlank()) Text(email, color = FirstStoreColors.TextSecondary)
            }
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Saved Addresses", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            TextButton(onClick = { showAddAddress = true }) { Text("+ Add") }
        }

        addresses.forEach { addr ->
            val addrId = addr.get("_id")?.asString ?: ""
            val label = addr.get("label")?.asString ?: "Address"
            val line = listOfNotNull(addr.get("house")?.asString, addr.get("street")?.asString, addr.get("city")?.asString).joinToString(", ")
            Card(colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface), shape = RoundedCornerShape(12.dp)) {
                Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(label, fontWeight = FontWeight.SemiBold)
                        Text(line, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)
                    }
                    IconButton(onClick = {
                        scope.launch {
                            runCatching { session.delete("addresses/$addrId"); onRefresh() }
                        }
                    }) { Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = FirstStoreColors.Danger) }
                }
            }
        }

        OutlinedButton(
            onClick = { scope.launch { runCatching { session.logout() } } },
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Sign out", color = FirstStoreColors.Danger) }
    }

    if (showAddAddress) {
        var label by remember { mutableStateOf("Home") }
        var house by remember { mutableStateOf("") }
        var street by remember { mutableStateOf("") }
        var city by remember { mutableStateOf("New Delhi") }
        AlertDialog(
            onDismissRequest = { showAddAddress = false },
            title = { Text("Add Address") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(label, { label = it }, label = { Text("Label (Home/Work)") })
                    OutlinedTextField(house, { house = it }, label = { Text("House / Flat") })
                    OutlinedTextField(street, { street = it }, label = { Text("Street") })
                    OutlinedTextField(city, { city = it }, label = { Text("City") })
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
                            addProperty("lat", 28.5355)
                            addProperty("lng", 77.2100)
                        }
                        runCatching { session.post("addresses", body); onRefresh(); showAddAddress = false }
                    }
                }, enabled = house.isNotBlank() && city.isNotBlank()) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddAddress = false }) { Text("Cancel") } },
        )
    }
}
