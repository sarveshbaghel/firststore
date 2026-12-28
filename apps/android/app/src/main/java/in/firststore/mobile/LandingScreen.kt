package `in`.firststore.mobile

import androidx.compose.animation.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private data class OrderStep(
    val step: String,
    val title: String,
    val desc: String,
    val icon: ImageVector,
)

private val ORDER_STEPS = listOf(
    OrderStep("01", "Order", "A customer picks items from the nearest serviceable store and places an order with UPI or COD.", Icons.Outlined.ShoppingBag),
    OrderStep("02", "Pack", "The franchise partner accepts the order, packs items against a timer, and gets a 4-digit handover code.", Icons.Outlined.Inventory2),
    OrderStep("03", "Deliver", "A nearby rider accepts the offer, picks up with the handover code, and verifies delivery with customer OTP.", Icons.Outlined.TwoWheeler),
    OrderStep("04", "Settle", "Cash collected is logged on the rider COD ledger, and head office reviews payouts and settlements.", Icons.Outlined.AssignmentTurnedIn),
)

@Composable
fun LandingScreen(onNavigate: (AppPortal) -> Unit) {
    val scrollState = rememberScrollState()
    var activeSlide by remember { mutableIntStateOf(0) } // 0=Customer, 1=Partner, 2=Rider
    var forceClosed by remember { mutableStateOf(false) }

    // Scroll-driven lid close progress (0f = open, 1f = closed flat on silver base)
    val scrollClose = (scrollState.value / 520f).coerceIn(0f, 1f)
    val targetClose = if (forceClosed) 1f else scrollClose
    val lidProgress by animateFloatAsState(
        targetValue = targetClose,
        animationSpec = tween(durationMillis = 120),
        label = "lidClose",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(FirstStoreColors.DarkGreen)
            .verticalScroll(scrollState),
    ) {
        // Hero with faint square grid + soft right green glow
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(FirstStoreColors.DarkGreen),
        ) {
            Canvas(modifier = Modifier.matchParentSize()) {
                // Soft green glow on the right / behind the laptop, matching the website
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFF1F7A4D).copy(alpha = 0.42f),
                            Color(0xFF10B981).copy(alpha = 0.14f),
                            Color.Transparent,
                        ),
                        center = Offset(size.width * 0.82f, size.height * 0.42f),
                        radius = size.width * 0.78f,
                    ),
                    center = Offset(size.width * 0.82f, size.height * 0.42f),
                    radius = size.width * 0.78f,
                )
                // Faint square gridlines behind text and laptop
                val step = 34.dp.toPx()
                val stroke = 1.dp.toPx()
                val gridColor = Color.White.copy(alpha = 0.06f)
                var x = 0f
                while (x <= size.width) {
                    drawLine(gridColor, Offset(x, 0f), Offset(x, size.height), strokeWidth = stroke)
                    x += step
                }
                var y = 0f
                while (y <= size.height) {
                    drawLine(gridColor, Offset(0f, y), Offset(size.width, y), strokeWidth = stroke)
                    y += step
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .systemBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                FirstStoreLogo(toneLight = true)

                Text(
                    text = "Quick Commerce\nStore Platform",
                    style = MaterialTheme.typography.headlineLarge.copy(fontSize = 32.sp, lineHeight = 36.sp),
                    color = Color.White,
                )
                Text(
                    text = "Fast. Reliable. Local. Order groceries in 10–15 minutes, run your neighborhood store, or deliver orders from one platform.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color(0xFFD1FAE5).copy(alpha = 0.85f),
                )

                // Three feature pills
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    LandingPill("Live tracking")
                    LandingPill("OTP delivery")
                    LandingPill("COD ledger")
                }

                // Primary + Outline CTA buttons
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Button(
                        onClick = { onNavigate(AppPortal.CUSTOMER) },
                        modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        shape = FirstStoreShapes.Button,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = FirstStoreColors.Primary,
                            contentColor = Color.White,
                        ),
                    ) {
                        Text("Order now", fontWeight = FontWeight.Bold)
                    }
                    OutlinedButton(
                        onClick = { onNavigate(AppPortal.PARTNER) },
                        modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        shape = FirstStoreShapes.Button,
                        border = BorderStroke(1.dp, Color(0xFF34D399).copy(alpha = 0.45f)),
                    ) {
                        Text("Become a partner", color = Color.White, fontWeight = FontWeight.SemiBold)
                    }
                }

                Spacer(Modifier.height(4.dp))

                // Interactive 3D Laptop Showcase
                LaptopShowcase3D(
                    activeSlide = activeSlide,
                    onSelectSlide = { activeSlide = it },
                    lidProgress = lidProgress,
                    forceClosed = forceClosed,
                    onToggleLid = { forceClosed = !forceClosed },
                    onOpenPortal = { portal -> onNavigate(portal) },
                )

                // Direct Portal Cards
                Text(
                    "Explore the apps",
                    style = MaterialTheme.typography.titleMedium,
                    color = Color.White,
                )

                PortalCard(
                    title = "Customer Shop",
                    subtitle = "Browse store inventory, apply coupons, place COD orders, and track delivery live.",
                    icon = Icons.Outlined.Storefront,
                    onClick = { onNavigate(AppPortal.CUSTOMER) },
                )
                PortalCard(
                    title = "Partner Store",
                    subtitle = "Accept orders, pick items, mark packed with handover codes, and manage stock.",
                    icon = Icons.Outlined.Inventory2,
                    onClick = { onNavigate(AppPortal.PARTNER) },
                )
                PortalCard(
                    title = "Rider Delivery",
                    subtitle = "Go online, accept live offers, share GPS, verify OTPs, and track COD & earnings.",
                    icon = Icons.Outlined.TwoWheeler,
                    onClick = { onNavigate(AppPortal.RIDER) },
                )
            }
        }

        // Section 2: How an order moves (Cream #FAF7F4 + White cards)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(FirstStoreColors.Background)
                .padding(horizontal = 20.dp, vertical = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "END-TO-END FLOW",
                style = MaterialTheme.typography.labelSmall,
                color = FirstStoreColors.Primary,
                letterSpacing = 1.4.sp,
            )
            Text(
                "How an order moves",
                style = MaterialTheme.typography.headlineMedium,
                color = FirstStoreColors.Text,
            )
            Text(
                "Every order passes through connected apps backed by one shared Express API.",
                style = MaterialTheme.typography.bodyMedium,
                color = FirstStoreColors.Secondary,
            )

            Spacer(Modifier.height(4.dp))

            ORDER_STEPS.forEach { step ->
                FirstStoreCard(containerColor = FirstStoreColors.Surface) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(FirstStoreColors.Mint),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(step.icon, contentDescription = step.title, tint = FirstStoreColors.Primary)
                        }
                        Text(step.step, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Secondary)
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(step.title, style = MaterialTheme.typography.titleMedium, color = FirstStoreColors.Text)
                    Spacer(Modifier.height(4.dp))
                    Text(step.desc, style = MaterialTheme.typography.bodyMedium, color = FirstStoreColors.Secondary)
                }
            }
        }

        // Footer (Dark green)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(FirstStoreColors.DarkGreen)
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 22.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FirstStoreLogo(toneLight = true)
            Text(
                "Unified Quick Commerce Platform • firststore.cv",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFD1FAE5).copy(alpha = 0.7f),
            )
        }
    }
}

@Composable
private fun LandingPill(text: String) {
    Box(
        modifier = Modifier
            .clip(FirstStoreShapes.Pill)
            .background(Color(0xFF113526))
            .border(1.dp, Color(0xFF34D399).copy(alpha = 0.28f), FirstStoreShapes.Pill)
            .padding(horizontal = 10.dp, vertical = 5.dp),
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = Color(0xFFD1FAE5))
    }
}

@Composable
private fun LaptopShowcase3D(
    activeSlide: Int,
    onSelectSlide: (Int) -> Unit,
    lidProgress: Float,
    forceClosed: Boolean,
    onToggleLid: () -> Unit,
    onOpenPortal: (AppPortal) -> Unit,
) {
    val roles = listOf("Customer" to AppPortal.CUSTOMER, "Partner" to AppPortal.PARTNER, "Rider" to AppPortal.RIDER)
    val density = LocalDensity.current.density
    val rotationDeg = -(lidProgress * 88f)
    val isBackVisible = lidProgress > 0.55f

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Role tabs + Prev/Next arrows + Lid toggle
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                modifier = Modifier
                    .clip(FirstStoreShapes.Pill)
                    .background(Color(0xFF0E291D))
                    .border(1.dp, Color(0xFF34D399).copy(alpha = 0.25f), FirstStoreShapes.Pill)
                    .padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                roles.forEachIndexed { idx, (label, _) ->
                    val selected = idx == activeSlide
                    Box(
                        modifier = Modifier
                            .clip(FirstStoreShapes.Pill)
                            .background(if (selected) FirstStoreColors.Primary else Color.Transparent)
                            .clickable { onSelectSlide(idx) }
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        Text(label, style = MaterialTheme.typography.labelSmall, color = Color.White)
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(
                    onClick = { onSelectSlide((activeSlide + 2) % 3) },
                    modifier = Modifier.size(36.dp).clip(CircleShape).background(Color(0xFF113526)),
                ) {
                    Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous app", tint = Color.White)
                }
                IconButton(
                    onClick = { onSelectSlide((activeSlide + 1) % 3) },
                    modifier = Modifier.size(36.dp).clip(CircleShape).background(Color(0xFF113526)),
                ) {
                    Icon(Icons.Outlined.ChevronRight, contentDescription = "Next app", tint = Color.White)
                }
            }
        }

        // 3D Laptop Lid (rotates on bottom hinge toward the silver base)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(210.dp)
                .graphicsLayer {
                    rotationX = rotationDeg
                    transformOrigin = TransformOrigin(0.5f, 1f)
                    cameraDistance = 16f * density
                }
                .clip(RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp, bottomStart = 4.dp, bottomEnd = 4.dp))
                .background(if (isBackVisible) Color(0xFFAEB7B3) else Color(0xFF0A0C0E))
                .border(
                    1.5.dp,
                    Color(0xFF6F777B),
                    RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp, bottomStart = 4.dp, bottomEnd = 4.dp),
                )
                .clickable { onOpenPortal(roles[activeSlide].second) },
        ) {
            if (isBackVisible) {
                // Back of closed lid showing FirstStore logo
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    FirstStoreLogo(toneLight = false)
                }
            } else {
                Column(Modifier.fillMaxSize().padding(8.dp)) {
                    // Camera notch
                    Box(
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .width(42.dp)
                            .height(6.dp)
                            .clip(RoundedCornerShape(bottomStart = 6.dp, bottomEnd = 6.dp))
                            .background(Color(0xFF1B1F23)),
                    )
                    Spacer(Modifier.height(4.dp))

                    // Screen area with horizontal slide transition
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .clip(RoundedCornerShape(8.dp))
                            .background(FirstStoreColors.Background),
                    ) {
                        AnimatedContent(
                            targetState = activeSlide,
                            transitionSpec = {
                                val dir = if (targetState > initialState) 1 else -1
                                (slideInHorizontally { it * dir } + fadeIn()) togetherWith
                                    (slideOutHorizontally { -it * dir } + fadeOut())
                            },
                            label = "laptopScreenSlide",
                        ) { slide ->
                            when (slide) {
                                0 -> LaptopCustomerPreview()
                                1 -> LaptopPartnerPreview()
                                else -> LaptopRiderPreview()
                            }
                        }
                    }
                }
            }
        }

        // Silver-white laptop base (stationary, aligned to same width)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(14.dp)
                .clip(RoundedCornerShape(bottomStart = 10.dp, bottomEnd = 10.dp))
                .background(
                    Brush.verticalGradient(
                        listOf(Color(0xFFEEF1F2), Color(0xFFB3B9BD), Color(0xFF6B7276)),
                    ),
                ),
        ) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .width(56.dp)
                    .height(4.dp)
                    .clip(RoundedCornerShape(bottomStart = 4.dp, bottomEnd = 4.dp))
                    .background(Color(0xFF7D8589)),
            )
        }

        // Open app + Lid toggle row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onToggleLid) {
                Text(
                    if (forceClosed) "Open laptop lid" else "Preview closed lid",
                    color = Color(0xFF6EE7B7),
                    style = MaterialTheme.typography.labelSmall,
                )
            }
            Button(
                onClick = { onOpenPortal(roles[activeSlide].second) },
                shape = FirstStoreShapes.AuthButton,
                colors = ButtonDefaults.buttonColors(containerColor = FirstStoreColors.Primary),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            ) {
                Text("Open ${roles[activeSlide].first} app", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun LaptopCustomerPreview() {
    Column(Modifier.fillMaxSize().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("10–15 min • Malviya Nagar Store", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Primary)
            StatusPill("3 items")
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Amul Milk 1L" to "₹54", "Brown Bread" to "₹45", "Tomatoes 500g" to "₹32").forEach { (n, p) ->
                Column(
                    Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Color.White)
                        .border(1.dp, FirstStoreColors.Border, RoundedCornerShape(8.dp))
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Box(Modifier.fillMaxWidth().height(34.dp).clip(RoundedCornerShape(6.dp)).background(FirstStoreColors.Mint), contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.ShoppingBag, contentDescription = null, tint = FirstStoreColors.Primary, modifier = Modifier.size(18.dp))
                    }
                    Text(n, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                    Text(p, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = FirstStoreColors.Primary)
                }
            }
        }
    }
}

@Composable
private fun LaptopPartnerPreview() {
    Column(Modifier.fillMaxSize().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Store Console • Open", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Primary)
            StatusPill("4 New Orders")
        }
        listOf("#ORD-1042 • 4 items • ₹412" to "PACKING", "#ORD-1043 • 2 items • ₹185" to "NEW").forEach { (title, st) ->
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color.White)
                    .border(1.dp, FirstStoreColors.Border, RoundedCornerShape(8.dp))
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(title, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Text)
                StatusPill(st)
            }
        }
    }
}

@Composable
private fun LaptopRiderPreview() {
    Column(Modifier.fillMaxSize().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Rider Dispatch • Online", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Primary)
            StatusPill("₹850 Today")
        }
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(Color.White)
                .border(1.dp, FirstStoreColors.Border, RoundedCornerShape(10.dp))
                .padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text("Live Offer • #ORD-1042", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
            Text("Pickup: Malviya Nagar → Drop: 1.8 km • Payout ₹45", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.clip(RoundedCornerShape(6.dp)).background(FirstStoreColors.Primary).padding(horizontal = 12.dp, vertical = 4.dp)) {
                    Text("Accept", style = MaterialTheme.typography.labelSmall, color = Color.White)
                }
                Box(Modifier.clip(RoundedCornerShape(6.dp)).border(1.dp, FirstStoreColors.Border, RoundedCornerShape(6.dp)).padding(horizontal = 12.dp, vertical = 4.dp)) {
                    Text("Reject", style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Secondary)
                }
            }
        }
    }
}

@Composable
private fun PortalCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    onClick: () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable { onClick() },
        shape = FirstStoreShapes.Card,
        colors = CardDefaults.cardColors(containerColor = Color(0xFF113526)),
        border = BorderStroke(1.dp, Color(0xFF34D399).copy(alpha = 0.2f)),
    ) {
        Row(
            Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(46.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(FirstStoreColors.Primary),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = Color.White)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = Color.White)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Color(0xFFD1FAE5).copy(alpha = 0.85f))
            }
            Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = Color(0xFF6EE7B7))
        }
    }
}
