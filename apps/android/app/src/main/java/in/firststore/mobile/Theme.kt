package `in`.firststore.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

object FirstStoreColors {
    val Brand50 = Color(0xFFECFDF5)
    val Brand100 = Color(0xFFD1FAE5)
    val Brand500 = Color(0xFF10B981)
    val Brand600 = Color(0xFF1F7A4D)
    val Brand700 = Color(0xFF165B39)
    val Background = Color(0xFFF6FBF8)
    val Surface = Color(0xFFFFFFFF)
    val TextPrimary = Color(0xFF1F2937)
    val TextSecondary = Color(0xFF6B7280)
    val Border = Color(0xFFE5E7EB)
    val Danger = Color(0xFFDC2626)
    val Warning = Color(0xFFD97706)
}

private val LightPalette = lightColorScheme(
    primary = FirstStoreColors.Brand600,
    onPrimary = Color.White,
    primaryContainer = FirstStoreColors.Brand100,
    onPrimaryContainer = FirstStoreColors.Brand700,
    secondary = FirstStoreColors.Brand500,
    onSecondary = Color.White,
    background = FirstStoreColors.Background,
    onBackground = FirstStoreColors.TextPrimary,
    surface = FirstStoreColors.Surface,
    onSurface = FirstStoreColors.TextPrimary,
    surfaceVariant = FirstStoreColors.Brand50,
    onSurfaceVariant = FirstStoreColors.TextSecondary,
    outline = FirstStoreColors.Border,
    error = FirstStoreColors.Danger,
)

@Composable
fun FirstStoreTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = LightPalette, content = content)
}

@Composable
fun StatTile(label: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
        shape = RoundedCornerShape(14.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.TextSecondary)
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = FirstStoreColors.TextPrimary)
        }
    }
}

@Composable
fun StatusPill(text: String, containerColor: Color = FirstStoreColors.Brand100, contentColor: Color = FirstStoreColors.Brand700) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(containerColor)
            .padding(horizontal = 10.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = contentColor)
    }
}

fun resolveMediaUrl(raw: String?): String? {
    if (raw.isNullOrBlank()) return null
    return if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) raw
    else BuildConfig.ORIGIN + (if (raw.startsWith("/")) raw else "/$raw")
}
