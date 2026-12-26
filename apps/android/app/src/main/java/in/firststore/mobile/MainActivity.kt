package `in`.firststore.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject
import kotlinx.coroutines.launch

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var session: Session
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { Portal(session) } }
    }
}

@Composable
fun MainActivity.Portal(session: Session) {
    val signedIn by session.connected.collectAsState()
    val event by session.event.collectAsState()
    var status by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(20.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("FirstStore " + BuildConfig.FLAVOR, style = MaterialTheme.typography.headlineMedium)
        if (!signedIn) {
            var email by remember { mutableStateOf("") }
            var password by remember { mutableStateOf("") }
            OutlinedTextField(email,{ email = it }, label = { Text("Email") })
            OutlinedTextField(password,{ password = it }, label = { Text("Password") },
                visualTransformation = PasswordVisualTransformation())
            Button(onClick = { scope.launch {
                status = "Signing in…"
                runCatching { session.login(email.trim(), password) }
                    .onFailure { status = "Sign-in failed. Check your credentials and Firebase configuration." }
            } }) { Text("Sign in") }
        } else {
            LaunchedEffect(Unit) {
                status = "Loading profile…"
                runCatching { session.profile() }.onSuccess {
                    session.listen()
                    status = it.getAsJsonObject(BuildConfig.FLAVOR)?.get("name")?.asString ?: "Signed in"
                }.onFailure { status = "Cannot load profile" }
            }
            RolePanel(session)
            Text(event)
            TextButton(onClick = { scope.launch {
                stopTracking()
                status = if (runCatching { session.logout() }.isSuccess) "Signed out" else "Signed out locally"
            } }) { Text("Sign out") }
        }
        Text(status)
    }
}
