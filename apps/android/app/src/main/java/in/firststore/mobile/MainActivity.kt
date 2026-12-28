package `in`.firststore.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.*
import dagger.hilt.android.AndroidEntryPoint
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
