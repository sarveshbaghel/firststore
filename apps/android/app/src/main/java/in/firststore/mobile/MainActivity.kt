package `in`.firststore.mobile

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.delay
import javax.inject.Inject

enum class AppPortal { LANDING, CUSTOMER, PARTNER, RIDER }

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var sessions: SessionManager
    private var pendingPortal by mutableStateOf<AppPortal?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        FirstStoreChannels.ensure(this)
        handleNotificationIntent(intent)
        setContent {
            FirstStoreTheme {
                UnifiedFirstStoreApp(
                    sessions = sessions,
                    requestedPortal = pendingPortal,
                    onConsumedPortal = { pendingPortal = null },
                    onExitApp = { finish() },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleNotificationIntent(intent)
    }

    private fun handleNotificationIntent(intent: Intent?) {
        when (intent?.getStringExtra("extra_portal")) {
            "customer" -> pendingPortal = AppPortal.CUSTOMER
            "partner" -> pendingPortal = AppPortal.PARTNER
            "rider" -> pendingPortal = AppPortal.RIDER
        }
    }
}

@Composable
private fun MainActivity.UnifiedFirstStoreApp(
    sessions: SessionManager,
    requestedPortal: AppPortal?,
    onConsumedPortal: () -> Unit,
    onExitApp: () -> Unit,
) {
    var portal by rememberSaveable { mutableStateOf(AppPortal.LANDING) }
    var showExitPrompt by remember { mutableStateOf(false) }
    var askedNotifPerm by rememberSaveable { mutableStateOf(false) }
    var showNotifRationale by remember { mutableStateOf(false) }

    val customerConnected by sessions.customer.connected.collectAsState()
    val partnerConnected by sessions.partner.connected.collectAsState()
    val riderConnected by sessions.rider.connected.collectAsState()

    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}

    LaunchedEffect(requestedPortal) {
        if (requestedPortal != null) {
            portal = requestedPortal
            onConsumedPortal()
        }
    }

    LaunchedEffect(customerConnected) { if (customerConnected) sessions.customer.syncFcmToken() }
    LaunchedEffect(partnerConnected) { if (partnerConnected) sessions.partner.syncFcmToken() }
    LaunchedEffect(riderConnected) { if (riderConnected) sessions.rider.syncFcmToken() }

    LaunchedEffect(customerConnected, partnerConnected, riderConnected) {
        if ((customerConnected || partnerConnected || riderConnected) &&
            !askedNotifPerm &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this@UnifiedFirstStoreApp, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            askedNotifPerm = true
            showNotifRationale = true
        }
    }

    LaunchedEffect(showExitPrompt) {
        if (showExitPrompt) {
            delay(2000L)
            showExitPrompt = false
        }
    }

    Box(Modifier.fillMaxSize()) {
        when (portal) {
            AppPortal.LANDING -> {
                BackHandler {
                    if (showExitPrompt) {
                        onExitApp()
                    } else {
                        showExitPrompt = true
                    }
                }
                LandingScreen(onNavigate = {
                    showExitPrompt = false
                    portal = it
                })
            }
            AppPortal.CUSTOMER -> CustomerApp(sessions.customer, onHome = { portal = AppPortal.LANDING })
            AppPortal.PARTNER -> PartnerApp(sessions.partner, onHome = { portal = AppPortal.LANDING })
            AppPortal.RIDER -> RiderApp(sessions.rider, onHome = { portal = AppPortal.LANDING })
        }

        AnimatedVisibility(
            visible = showExitPrompt && portal == AppPortal.LANDING,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 24.dp),
        ) {
            Surface(
                color = Color(0xFF18181B),
                shape = RoundedCornerShape(999.dp),
                shadowElevation = 6.dp,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(FirstStoreColors.Primary),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ShoppingBag,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(14.dp),
                        )
                    }
                    Text(
                        text = stringResource(R.string.press_again_to_exit),
                        color = Color.White,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }

        if (showNotifRationale && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            AlertDialog(
                onDismissRequest = { showNotifRationale = false },
                title = { Text(stringResource(R.string.enable_notifications_title)) },
                text = { Text(stringResource(R.string.enable_notifications_body)) },
                confirmButton = {
                    Button(onClick = {
                        showNotifRationale = false
                        notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }) { Text(stringResource(R.string.allow)) }
                },
                dismissButton = { TextButton(onClick = { showNotifRationale = false }) { Text(stringResource(R.string.not_now)) } },
            )
        }
    }
}
