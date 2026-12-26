package `in`.firststore.mobile

import androidx.compose.material3.*
import androidx.compose.runtime.*

fun MainActivity.stopTracking() = Unit

@Composable
fun MainActivity.RolePanel(session: Session) {
    var order by remember { mutableStateOf("") }
    OutlinedTextField(order,{ order = it },label = { Text("Order ID") })
    Button(onClick = { session.listen(order.trim()) }, enabled = order.trim().matches(Regex("[a-fA-F0-9]{24}"))) {
        Text("Track order")
    }
}
