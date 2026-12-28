package `in`.firststore.mobile

import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.gson.JsonObject
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private data class GoogleSignInResult(
    val idToken: String,
    val email: String?,
    val displayName: String?,
)

private suspend fun signInWithGoogleCredentialManager(context: Context): GoogleSignInResult {
    val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
    val webClientId = if (resId != 0) context.getString(resId) else ""
    if (webClientId.isBlank()) {
        throw IllegalStateException("Google Sign-In is not configured (missing default_web_client_id in google-services.json).")
    }
    val googleIdOption = GetGoogleIdOption.Builder()
        .setFilterByAuthorizedAccounts(false)
        .setServerClientId(webClientId)
        .setAutoSelectEnabled(false)
        .build()

    val request = GetCredentialRequest.Builder()
        .addCredentialOption(googleIdOption)
        .build()

    val result = CredentialManager.create(context).getCredential(context, request)
    val googleCred = GoogleIdTokenCredential.createFrom(result.credential.data)
    val firebaseCred = GoogleAuthProvider.getCredential(googleCred.idToken, null)
    val auth = FirebaseAuth.getInstance()
    val authRes = auth.signInWithCredential(firebaseCred).await()
    val user = authRes.user ?: throw IllegalStateException("Google sign-in did not return a Firebase user")
    val idToken = user.getIdToken(true).await().token ?: throw IllegalStateException("Missing Firebase ID token")
    return GoogleSignInResult(idToken = idToken, email = user.email, displayName = user.displayName)
}

@Composable
fun SignInCard(
    title: String,
    subtitle: String,
    session: RoleSession,
    onSignedIn: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var mode by remember { mutableStateOf("signin") } // "signin" | "signup"
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }

    // Shared + Role-specific signup fields
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("Jaipur") }
    var businessName by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var vehicleType by remember { mutableStateOf("bike") }

    var googleIdToken by remember { mutableStateOf<String?>(null) }
    var awaitingEmailVerification by remember { mutableStateOf(false) }
    var partnerPendingApproval by remember { mutableStateOf(false) }
    var accountBlockedReason by remember { mutableStateOf<String?>(null) }
    var riderKycNotice by remember { mutableStateOf<String?>(null) }

    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var info by remember { mutableStateOf<String?>(null) }

    suspend fun handleBackendExchange(idToken: String, prefilledName: String? = null) {
        try {
            val res = session.exchangeFirebaseToken(idToken)
            if (session.role == "customer" && !prefilledName.isNullOrBlank()) {
                runCatching {
                    session.patch("profile", JsonObject().apply { addProperty("name", prefilledName.trim()) })
                }
            }
            if (session.role == "rider") {
                val status = res.getAsJsonObject("rider")?.get("status")?.asString
                if (status == "pending_kyc") {
                    riderKycNotice = "KYC Status: Pending KYC. Upload Aadhaar, PAN, Driving Licence & RC in the Rider portal to start receiving orders."
                }
            }
            onSignedIn()
        } catch (err: Throwable) {
            val apiErr = err.apiError()
            when {
                apiErr?.httpCode == 404 && (session.role == "partner" || session.role == "rider") -> {
                    googleIdToken = idToken
                    mode = "signup"
                    info = "No ${session.role} account found. Complete your details below to sign up."
                }
                apiErr?.code == "ACCOUNT_PENDING" -> {
                    partnerPendingApproval = true
                    info = apiErr.message
                }
                apiErr?.code == "ACCOUNT_REJECTED" -> {
                    accountBlockedReason = apiErr.message
                }
                else -> throw err
            }
        }
    }

    suspend fun submitRoleSignup(idToken: String) {
        if (session.role == "customer") {
            val res = session.exchangeFirebaseToken(idToken)
            if (name.isNotBlank()) {
                runCatching {
                    session.patch("profile", JsonObject().apply { addProperty("name", name.trim()) })
                }
            }
            void(res)
            onSignedIn()
            return
        }

        val cleanPhone = phone.filter { it.isDigit() }
        if (name.trim().length < 2) {
            error = "Enter your full name."
            return
        }
        if (cleanPhone.length != 10) {
            error = "Enter a valid 10-digit mobile number."
            return
        }
        if (city.trim().length < 2) {
            error = "Enter your city."
            return
        }

        if (session.role == "partner") {
            if (businessName.trim().length < 2 || address.trim().length < 5) {
                error = "Enter your store business name and full address."
                return
            }
            val body = JsonObject().apply {
                addProperty("idToken", idToken)
                addProperty("name", name.trim())
                addProperty("phone", cleanPhone)
                addProperty("businessName", businessName.trim())
                addProperty("city", city.trim())
                addProperty("address", address.trim())
                addProperty("consentGiven", true)
            }
            val res = session.signupWithFirebase(body)
            if (res.get("accessToken")?.asString.isNullOrBlank()) {
                partnerPendingApproval = true
                info = res.get("message")?.asString ?: "Pending approval"
            } else {
                onSignedIn()
            }
        } else if (session.role == "rider") {
            val body = JsonObject().apply {
                addProperty("idToken", idToken)
                addProperty("name", name.trim())
                addProperty("phone", cleanPhone)
                addProperty("city", city.trim())
                addProperty("vehicleType", vehicleType)
                addProperty("consentGiven", true)
            }
            val res = session.signupWithFirebase(body)
            val status = res.getAsJsonObject("rider")?.get("status")?.asString ?: "pending_kyc"
            riderKycNotice = "KYC Status: $status. Complete document upload on firststore.cv/rider/onboarding."
            onSignedIn()
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(listOf(FirstStoreColors.AuthGradTop, FirstStoreColors.AuthGradBottom)),
            )
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Card(
            modifier = Modifier.fillMaxWidth().widthIn(max = 460.dp),
            shape = FirstStoreShapes.AuthCard,
            colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
            border = BorderStroke(1.dp, FirstStoreColors.AuthBorder),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        ) {
            Column(
                modifier = Modifier.padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                FirstStoreLogo(toneLight = false)

                Text(
                    text = "${session.role.replaceFirstChar { it.uppercase() }} Portal",
                    style = MaterialTheme.typography.headlineSmall,
                    color = FirstStoreColors.AuthHeading,
                )
                Text(
                    text = if (mode == "signin") title else "Create your ${session.role} account",
                    style = MaterialTheme.typography.bodySmall,
                    color = FirstStoreColors.Secondary,
                )

                // Pill toggle: Sign in | Sign up
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(FirstStoreShapes.Pill)
                        .background(FirstStoreColors.AuthTint)
                        .border(1.dp, FirstStoreColors.AuthBorder, FirstStoreShapes.Pill)
                        .padding(4.dp),
                ) {
                    listOf("signin" to "Sign in", "signup" to "Sign up").forEach { (key, label) ->
                        val selected = mode == key
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 40.dp)
                                .clip(FirstStoreShapes.Pill)
                                .background(if (selected) FirstStoreColors.Primary else Color.Transparent)
                                .clickable {
                                    mode = key
                                    error = null
                                    info = null
                                    awaitingEmailVerification = false
                                    partnerPendingApproval = false
                                    accountBlockedReason = null
                                    if (key == "signin") googleIdToken = null
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                label,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (selected) Color.White else FirstStoreColors.Secondary,
                            )
                        }
                    }
                }

                if (partnerPendingApproval) {
                    FirstStoreCard(containerColor = FirstStoreColors.Mint) {
                        Text("Pending approval", style = MaterialTheme.typography.titleMedium, color = FirstStoreColors.Pressed)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            info ?: "Your partner application is pending admin approval. You can sign in once approved.",
                            style = MaterialTheme.typography.bodySmall,
                            color = FirstStoreColors.Text,
                        )
                    }
                }

                if (accountBlockedReason != null) {
                    ErrorBanner("Application rejected: $accountBlockedReason")
                }

                if (riderKycNotice != null) {
                    FirstStoreCard(containerColor = FirstStoreColors.Mint) {
                        Text(riderKycNotice!!, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Pressed)
                    }
                }

                if (error != null) ErrorBanner(error!!)
                if (info != null && !partnerPendingApproval) {
                    Text(info!!, style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Pressed)
                }

                if (mode == "signup") {
                    FirstStoreInput(
                        value = name,
                        onValueChange = { name = it; error = null },
                        label = "Full name",
                        leadingIcon = Icons.Outlined.Person,
                    )
                    if (session.role == "partner" || session.role == "rider") {
                        FirstStoreInput(
                            value = phone,
                            onValueChange = { phone = it; error = null },
                            label = "10-digit mobile number",
                            leadingIcon = Icons.Outlined.Phone,
                        )
                        FirstStoreInput(
                            value = city,
                            onValueChange = { city = it; error = null },
                            label = "City",
                            leadingIcon = Icons.Outlined.LocationCity,
                        )
                    }
                    if (session.role == "partner") {
                        FirstStoreInput(
                            value = businessName,
                            onValueChange = { businessName = it; error = null },
                            label = "Store / Business name",
                            leadingIcon = Icons.Outlined.Storefront,
                        )
                        FirstStoreInput(
                            value = address,
                            onValueChange = { address = it; error = null },
                            label = "Store address",
                            leadingIcon = Icons.Outlined.Place,
                        )
                    }
                    if (session.role == "rider") {
                        Text("Vehicle Type", style = MaterialTheme.typography.labelLarge, color = FirstStoreColors.AuthHeading)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            listOf("bike", "scooter", "bicycle", "ev").forEach { vt ->
                                FilterChip(
                                    selected = vehicleType == vt,
                                    onClick = { vehicleType = vt },
                                    label = { Text(vt.uppercase()) },
                                )
                            }
                        }
                    }
                }

                if (googleIdToken == null) {
                    FirstStoreInput(
                        value = email,
                        onValueChange = { email = it; error = null },
                        label = "Email",
                        leadingIcon = Icons.Outlined.Mail,
                    )
                    FirstStoreInput(
                        value = password,
                        onValueChange = { password = it; error = null },
                        label = "Password",
                        leadingIcon = Icons.Outlined.Lock,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                Icon(
                                    imageVector = if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                    contentDescription = if (showPassword) "Hide password" else "Show password",
                                )
                            }
                        },
                    )
                }

                if (mode == "signin") {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
                        TextButton(onClick = {
                            if (email.isBlank()) {
                                error = "Enter your email first to reset password."
                            } else {
                                scope.launch {
                                    runCatching {
                                        FirebaseAuth.getInstance().sendPasswordResetEmail(email.trim()).await()
                                        info = "Password reset link sent to ${email.trim()}."
                                    }.onFailure { error = it.friendlyMessage("Could not send reset email") }
                                }
                            }
                        }) {
                            Text("Forgot password?", color = FirstStoreColors.Primary)
                        }
                    }
                }

                if (awaitingEmailVerification) {
                    FirstStorePrimaryButton(
                        text = "I've verified — Continue",
                        loading = loading,
                        pill = true,
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            scope.launch {
                                loading = true
                                error = null
                                runCatching {
                                    val user = FirebaseAuth.getInstance().currentUser
                                        ?: throw IllegalStateException("Please sign in again.")
                                    user.reload().await()
                                    if (!user.isEmailVerified) {
                                        throw IllegalStateException("Email is not verified yet. Check your inbox and spam folder.")
                                    }
                                    val token = user.getIdToken(true).await().token!!
                                    submitRoleSignup(token)
                                }.onFailure { error = it.friendlyMessage("Verification check failed") }
                                loading = false
                            }
                        },
                    )
                } else {
                    FirstStorePrimaryButton(
                        text = if (mode == "signin") "Sign in" else if (googleIdToken != null) "Complete Sign up" else "Create account",
                        loading = loading,
                        pill = true,
                        enabled = googleIdToken != null || (email.isNotBlank() && password.length >= 6),
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            scope.launch {
                                loading = true
                                error = null
                                info = null
                                runCatching {
                                    if (mode == "signin") {
                                        val auth = FirebaseAuth.getInstance()
                                        val user = auth.signInWithEmailAndPassword(email.trim(), password).await().user!!
                                        if (user.email != null && !user.isEmailVerified) {
                                            awaitingEmailVerification = true
                                            user.sendEmailVerification().await()
                                            info = "Please verify your email (${user.email}). Verification link sent."
                                        } else {
                                            val token = user.getIdToken(true).await().token!!
                                            handleBackendExchange(token)
                                        }
                                    } else if (googleIdToken != null) {
                                        submitRoleSignup(googleIdToken!!)
                                    } else {
                                        val auth = FirebaseAuth.getInstance()
                                        val user = auth.createUserWithEmailAndPassword(email.trim(), password).await().user!!
                                        if (!user.isEmailVerified) {
                                            awaitingEmailVerification = true
                                            user.sendEmailVerification().await()
                                            info = "Verification email sent to ${user.email}. Verify it, then tap 'I've verified — Continue'."
                                        } else {
                                            val token = user.getIdToken(true).await().token!!
                                            submitRoleSignup(token)
                                        }
                                    }
                                }.onFailure {
                                    error = it.friendlyMessage("Authentication failed")
                                }
                                loading = false
                            }
                        },
                    )
                }

                // "or" divider
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    HorizontalDivider(Modifier.weight(1f), color = FirstStoreColors.Border)
                    Text("or", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Secondary)
                    HorizontalDivider(Modifier.weight(1f), color = FirstStoreColors.Border)
                }

                // Outlined Continue with Google button
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            loading = true
                            error = null
                            info = null
                            try {
                                val g = signInWithGoogleCredentialManager(context)
                                if (!g.displayName.isNullOrBlank() && name.isBlank()) name = g.displayName
                                if (!g.email.isNullOrBlank()) email = g.email
                                if (mode == "signin") {
                                    handleBackendExchange(g.idToken, g.displayName)
                                } else {
                                    googleIdToken = g.idToken
                                    submitRoleSignup(g.idToken)
                                }
                            } catch (_: GetCredentialCancellationException) {
                                // User cancelled Google sheet; do not crash or show scary error
                            } catch (_: NoCredentialException) {
                                error = "No Google account found on this device."
                            } catch (e: Throwable) {
                                error = e.friendlyMessage("Google sign-in failed")
                            }
                            loading = false
                        }
                    },
                    enabled = !loading,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    shape = FirstStoreShapes.AuthButton,
                    border = BorderStroke(1.dp, FirstStoreColors.Border),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White, contentColor = FirstStoreColors.Text),
                ) {
                    GoogleLogoIcon()
                    Spacer(Modifier.width(10.dp))
                    Text("Continue with Google", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

private fun void(value: Any?) {
    // No-op helper
}

@Composable
private fun GoogleLogoIcon() {
    Canvas(modifier = Modifier.size(18.dp)) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = w * 0.19f, cap = StrokeCap.Butt)
        val inset = w * 0.1f
        val arcSize = Size(w - inset * 2, h - inset * 2)
        val topLeft = Offset(inset, inset)
        // Blue right-bottom arc
        drawArc(Color(0xFF4285F4), startAngle = -10f, sweepAngle = 65f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        // Green bottom-left arc
        drawArc(Color(0xFF34A853), startAngle = 55f, sweepAngle = 95f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        // Yellow left arc
        drawArc(Color(0xFFFBBC05), startAngle = 150f, sweepAngle = 65f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        // Red top arc
        drawArc(Color(0xFFEA4335), startAngle = 215f, sweepAngle = 105f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        // Horizontal bar of G
        val barPath = Path().apply {
            moveTo(w * 0.52f, h * 0.5f)
            lineTo(w * 0.92f, h * 0.5f)
        }
        drawPath(barPath, Color(0xFF4285F4), style = Stroke(width = w * 0.18f))
    }
}
