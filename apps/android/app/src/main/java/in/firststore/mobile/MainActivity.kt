package `in`.firststore.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.delay
import javax.inject.Inject

enum class AppPortal { LANDING, CUSTOMER, PARTNER, RIDER }

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var sessions: SessionManager
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            FirstStoreTheme {
                UnifiedFirstStoreApp(sessions, onExitApp = { finish() })
            }
        }
    }
}

@Composable
private fun MainActivity.UnifiedFirstStoreApp(
    sessions: SessionManager,
    onExitApp: () -> Unit,
) {
    var portal by remember { mutableStateOf(AppPortal.LANDING) }
    var showExitPrompt by remember { mutableStateOf(false) }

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
                        text = "Press again to exit",
                        color = Color.White,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }
    }
}
