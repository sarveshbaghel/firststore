package `in`.firststore.mobile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object FirstStoreColors {
    val Primary = Color(0xFF1F7A4D)
    val Pressed = Color(0xFF165B39)
    val Accent = Color(0xFFF5A623)
    val Background = Color(0xFFFAF7F4)
    val Surface = Color(0xFFFFFFFF)
    val Text = Color(0xFF1F2937)
    val Secondary = Color(0xFF4B5563)
    val Border = Color(0xFFE5E7EB)
    val Mint = Color(0xFFECFDF5)
    val MintStrong = Color(0xFFD1FAE5)
    val DarkGreen = Color(0xFF0B1F16)
    val AuthHeading = Color(0xFF132A1C)
    val AuthTint = Color(0xFFF2F8F4)
    val AuthBorder = Color(0xFFE5EFE7)
    val AuthGradTop = Color(0xFFEDF6EF)
    val AuthGradBottom = Color(0xFFC6E3CC)
    val Error = Color(0xFFDC2626)
    val ErrorBg = Color(0xFFFEF2F2)

    // Backwards-compatible aliases
    val Brand50 = Mint
    val Brand100 = MintStrong
    val Brand500 = Color(0xFF10B981)
    val Brand600 = Primary
    val Brand700 = Pressed
    val TextPrimary = Text
    val TextSecondary = Secondary
    val Danger = Error
    val Warning = Accent
}

object FirstStoreShapes {
    val Card = RoundedCornerShape(16.dp)
    val Input = RoundedCornerShape(12.dp)
    val Button = RoundedCornerShape(12.dp)
    val AuthCard = RoundedCornerShape(24.dp)
    val AuthButton = RoundedCornerShape(999.dp)
    val Pill = RoundedCornerShape(999.dp)
}

private val LightPalette = lightColorScheme(
    primary = FirstStoreColors.Primary,
    onPrimary = Color.White,
    primaryContainer = FirstStoreColors.MintStrong,
    onPrimaryContainer = FirstStoreColors.Pressed,
    secondary = FirstStoreColors.Accent,
    onSecondary = FirstStoreColors.Text,
    background = FirstStoreColors.Background,
    onBackground = FirstStoreColors.Text,
    surface = FirstStoreColors.Surface,
    onSurface = FirstStoreColors.Text,
    surfaceVariant = FirstStoreColors.Mint,
    onSurfaceVariant = FirstStoreColors.Secondary,
    outline = FirstStoreColors.Border,
    error = FirstStoreColors.Error,
)

private val FirstStoreTypography = Typography(
    headlineLarge = TextStyle(fontSize = 28.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp),
    headlineMedium = TextStyle(fontSize = 24.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    headlineSmall = TextStyle(fontSize = 20.sp, lineHeight = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.3).sp),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.Bold),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Normal),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp, fontWeight = FontWeight.Normal),
    labelLarge = TextStyle(fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold),
    labelSmall = TextStyle(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.SemiBold),
)

@Composable
fun FirstStoreTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightPalette,
        typography = FirstStoreTypography,
        content = content,
    )
}

@Composable
fun FirstStoreLogo(
    toneLight: Boolean = false,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(FirstStoreColors.Primary),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.Outlined.ShoppingBag,
                contentDescription = "FirstStore logo",
                tint = Color.White,
                modifier = Modifier.size(20.dp),
            )
        }
        Text(
            text = "FirstStore",
            style = MaterialTheme.typography.titleMedium.copy(fontSize = 19.sp, fontWeight = FontWeight.ExtraBold),
            color = if (toneLight) Color.White else FirstStoreColors.AuthHeading,
        )
    }
}

@Composable
fun FirstStorePrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    pill: Boolean = false,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.heightIn(min = 48.dp),
        shape = if (pill) FirstStoreShapes.AuthButton else FirstStoreShapes.Button,
        colors = ButtonDefaults.buttonColors(
            containerColor = FirstStoreColors.Primary,
            contentColor = Color.White,
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
        } else {
            Text(text, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun FirstStoreOutlineButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    pill: Boolean = false,
    contentColor: Color = FirstStoreColors.Text,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = if (pill) FirstStoreShapes.AuthButton else FirstStoreShapes.Button,
        border = BorderStroke(1.dp, FirstStoreColors.Border),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = contentColor),
    ) {
        Text(text, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun FirstStoreInput(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    leadingIcon: ImageVector? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    singleLine: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    errorText: String? = null,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        leadingIcon = leadingIcon?.let { { Icon(it, contentDescription = null, tint = FirstStoreColors.Secondary) } },
        trailingIcon = trailingIcon,
        visualTransformation = visualTransformation,
        singleLine = singleLine,
        isError = !errorText.isNullOrBlank(),
        supportingText = if (!errorText.isNullOrBlank()) {
            { Text(errorText, color = FirstStoreColors.Error) }
        } else null,
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        shape = FirstStoreShapes.Input,
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = FirstStoreColors.Primary,
            unfocusedBorderColor = FirstStoreColors.AuthBorder,
            focusedContainerColor = FirstStoreColors.AuthTint,
            unfocusedContainerColor = FirstStoreColors.AuthTint,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

@Composable
fun FirstStoreCard(
    modifier: Modifier = Modifier,
    containerColor: Color = FirstStoreColors.Surface,
    content: @Composable ColumnScope.() -> Unit,
) {
    Card(
        modifier = modifier,
        shape = FirstStoreShapes.Card,
        colors = CardDefaults.cardColors(containerColor = containerColor),
        border = BorderStroke(1.dp, FirstStoreColors.Border),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
    ) {
        Column(modifier = Modifier.padding(16.dp), content = content)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FirstStoreTopBar(
    title: String,
    subtitle: String? = null,
    onSwitchPortal: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    TopAppBar(
        navigationIcon = {
            if (onSwitchPortal != null) {
                IconButton(onClick = onSwitchPortal, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Outlined.Apps, contentDescription = "Switch portal", tint = Color.White)
                }
            }
        },
        title = {
            Column {
                Text(title, fontWeight = FontWeight.Bold, color = Color.White)
                if (!subtitle.isNullOrBlank()) {
                    Text(subtitle, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.MintStrong)
                }
            }
        },
        actions = actions,
        colors = TopAppBarDefaults.topAppBarColors(containerColor = FirstStoreColors.Primary),
    )
}

@Composable
fun StatTile(label: String, value: String, modifier: Modifier = Modifier) {
    FirstStoreCard(modifier = modifier) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = FirstStoreColors.Secondary)
        Spacer(Modifier.height(4.dp))
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = FirstStoreColors.Text)
    }
}

@Composable
fun StatusPill(
    text: String,
    containerColor: Color = FirstStoreColors.Mint,
    contentColor: Color = FirstStoreColors.Pressed,
) {
    Box(
        modifier = Modifier
            .clip(FirstStoreShapes.Pill)
            .background(containerColor)
            .border(1.dp, FirstStoreColors.AuthBorder, FirstStoreShapes.Pill)
            .padding(horizontal = 10.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold, color = contentColor)
    }
}

@Composable
fun LoadingState(message: String = "Loading…", modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            CircularProgressIndicator(color = FirstStoreColors.Primary)
            Text(message, style = MaterialTheme.typography.bodyMedium, color = FirstStoreColors.Secondary)
        }
    }
}

@Composable
fun EmptyState(
    title: String,
    subtitle: String? = null,
    icon: ImageVector = Icons.Outlined.Inbox,
    actionText: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    Box(modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(
                Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(FirstStoreColors.Mint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = FirstStoreColors.Primary, modifier = Modifier.size(28.dp))
            }
            Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = FirstStoreColors.Secondary, textAlign = TextAlign.Center)
            }
            if (actionText != null && onAction != null) {
                FirstStorePrimaryButton(text = actionText, onClick = onAction)
            }
        }
    }
}

@Composable
fun ErrorBanner(message: String, modifier: Modifier = Modifier, onRetry: (() -> Unit)? = null) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(FirstStoreShapes.Input)
            .background(FirstStoreColors.ErrorBg)
            .border(1.dp, FirstStoreColors.Error.copy(alpha = 0.25f), FirstStoreShapes.Input)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = FirstStoreColors.Error, modifier = Modifier.size(18.dp))
        Text(message, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Error, modifier = Modifier.weight(1f))
        if (onRetry != null) {
            TextButton(onClick = onRetry, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                Text("Retry", color = FirstStoreColors.Error, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun ErrorState(
    message: String,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    EmptyState(
        title = "Something went wrong",
        subtitle = message,
        icon = Icons.Outlined.WifiOff,
        actionText = "Retry",
        onAction = onRetry,
        modifier = modifier,
    )
}

fun resolveMediaUrl(raw: String?): String? {
    if (raw.isNullOrBlank()) return null
    return if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) raw
    else BuildConfig.ORIGIN + (if (raw.startsWith("/")) raw else "/$raw")
}
