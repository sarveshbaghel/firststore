package `in`.firststore.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class AppPortal { LANDING, CUSTOMER, PARTNER, RIDER }

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var sessions: SessionManager
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            FirstStoreTheme {
                UnifiedFirstStoreApp(sessions)
            }
        }
    }
}

@Composable
private fun MainActivity.UnifiedFirstStoreApp(sessions: SessionManager) {
    var portal by remember { mutableStateOf(AppPortal.LANDING) }

    when (portal) {
        AppPortal.LANDING -> LandingScreen(onNavigate = { portal = it })
        AppPortal.CUSTOMER -> CustomerApp(sessions.customer, onHome = { portal = AppPortal.LANDING })
        AppPortal.PARTNER -> PartnerApp(sessions.partner, onHome = { portal = AppPortal.LANDING })
        AppPortal.RIDER -> RiderApp(sessions.rider, onHome = { portal = AppPortal.LANDING })
    }
}

@Composable
private fun LandingScreen(onNavigate: (AppPortal) -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0A2218))
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(
                Modifier
                    .size(40.dp)
                    .background(FirstStoreColors.Brand600, RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Outlined.ShoppingBag, contentDescription = null, tint = Color.White)
            }
            Text("FirstStore", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color.White)
        }

        Text(
            "Quick Commerce Store Platform",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.ExtraBold,
            color = Color.White,
        )
        Text(
            "Fast. Reliable. Local. Order groceries in 10-15 minutes, manage your store, or deliver orders — all in one app.",
            style = MaterialTheme.typography.bodyMedium,
            color = Color(0xFFA7F3D0),
        )

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = { onNavigate(AppPortal.CUSTOMER) },
                modifier = Modifier.weight(1f).height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = FirstStoreColors.Brand500, contentColor = Color(0xFF062116)),
            ) {
                Text("Order now", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = { onNavigate(AppPortal.PARTNER) },
                modifier = Modifier.weight(1f).height(48.dp),
                shape = RoundedCornerShape(12.dp),
            ) {
                Text("Become a partner", color = Color.White)
            }
        }

        Text("Choose a portal", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Color.White)

        PortalCard(
            title = "Customer Shop",
            subtitle = "Browse local dark-store inventory, apply coupons, place COD orders, and track delivery live.",
            icon = Icons.Outlined.Storefront,
            onClick = { onNavigate(AppPortal.CUSTOMER) },
        )
        PortalCard(
            title = "Partner Store",
            subtitle = "Accept orders, pick items, mark packed with handover codes, manage stock, and list products.",
            icon = Icons.Outlined.Inventory2,
            onClick = { onNavigate(AppPortal.PARTNER) },
        )
        PortalCard(
            title = "Rider Delivery",
            subtitle = "Go online, accept nearby offers, share live GPS, verify OTPs, and track earnings & COD.",
            icon = Icons.Outlined.TwoWheeler,
            onClick = { onNavigate(AppPortal.RIDER) },
        )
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
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF113526)),
    ) {
        Row(
            Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(46.dp)
                    .background(FirstStoreColors.Brand600, RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = Color.White)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Color.White)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Color(0xFFD1FAE5))
            }
            Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = Color(0xFF6EE7B7))
        }
    }
}

@Composable
fun SignInCard(
    title: String,
    subtitle: String,
    session: RoleSession,
    onSignedIn: () -> Unit = {},
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(
                Modifier
                    .background(FirstStoreColors.Brand50, RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    "FirstStore ${session.role.replaceFirstChar { it.uppercase() }}",
                    style = MaterialTheme.typography.labelMedium,
                    color = FirstStoreColors.Brand700,
                    fontWeight = FontWeight.Bold,
                )
            }
            Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.TextSecondary)

            OutlinedTextField(
                value = email,
                onValueChange = { email = it; error = null },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; error = null },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
            )

            if (error != null) {
                Text(error!!, color = FirstStoreColors.Danger, style = MaterialTheme.typography.bodySmall)
            }

            Button(
                onClick = {
                    scope.launch {
                        loading = true
                        error = null
                        runCatching { session.login(email.trim(), password) }
                            .onSuccess { onSignedIn() }
                            .onFailure {
                                error = it.friendlyMessage("Sign-in failed. Check your credentials and Firebase setup.")
                            }
                        loading = false
                    }
                },
                enabled = !loading && email.isNotBlank() && password.isNotBlank(),
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(12.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                } else {
                    Text("Sign in", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}
