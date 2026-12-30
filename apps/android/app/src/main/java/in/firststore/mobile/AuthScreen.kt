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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.GoogleAuthProvider
import com.google.gson.JsonObject
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private data class GoogleSignInResult(
    val idToken: String,
    val email: String?,
    val displayName: String?,
)

private fun mapFirebaseError(err: Throwable): String {
    if (err is FirebaseNetworkException) {
        return "Network error. Check your internet connection and try again."
    }
    if (err is FirebaseAuthException) {
        return when (err.errorCode) {
            "ERROR_INVALID_EMAIL" -> "Enter a valid email address."
            "ERROR_WRONG_PASSWORD",
            "ERROR_INVALID_CREDENTIAL",
            "ERROR_USER_NOT_FOUND" -> "Incorrect email or password. Please check and try again."
            "ERROR_EMAIL_ALREADY_IN_USE" -> "An account with this email already exists. Try signing in."
            "ERROR_WEAK_PASSWORD" -> "Password must be at least 6 characters."
            "ERROR_USER_DISABLED" -> "This account has been disabled."
            "ERROR_TOO_MANY_REQUESTS" -> "Too many attempts. Please wait a few minutes and try again."
            else -> "Authentication failed. Please check your details and try again."
        }
    }
    return err.friendlyMessage("Authentication failed. Please try again.")
}

private suspend fun signInWithGoogleCredentialManager(context: Context): GoogleSignInResult {
    val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
    val webClientId = if (resId != 0) context.getString(resId) else ""
    if (webClientId.isBlank()) {
        throw IllegalStateException("Google Sign-In is not configured for this build.")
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
    val user = authRes.user ?: throw IllegalStateException("Google sign-in did not complete.")
    val idToken = user.getIdToken(true).await().token ?: throw IllegalStateException("Could not verify Google session.")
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
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()

    var mode by rememberSaveable { mutableStateOf("signin") } // "signin" | "signup"
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var showPassword by rememberSaveable { mutableStateOf(false) }

    // Shared + Role-specific signup fields (no prefilled city)
    var name by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var city by rememberSaveable { mutableStateOf("") }
    var businessName by rememberSaveable { mutableStateOf("") }
    var address by rememberSaveable { mutableStateOf("") }
    var vehicleType by rememberSaveable { mutableStateOf("bike") }

    // Field-level validation errors
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var nameError by remember { mutableStateOf<String?>(null) }
    var phoneError by remember { mutableStateOf<String?>(null) }
    var cityError by remember { mutableStateOf<String?>(null) }
    var businessNameError by remember { mutableStateOf<String?>(null) }
    var addressError by remember { mutableStateOf<String?>(null) }

    var googleIdToken by remember { mutableStateOf<String?>(null) }
    var awaitingEmailVerification by rememberSaveable { mutableStateOf(false) }
    var partnerPendingApproval by rememberSaveable { mutableStateOf(false) }
    var accountBlockedReason by rememberSaveable { mutableStateOf<String?>(null) }
    var riderKycNotice by rememberSaveable { mutableStateOf<String?>(null) }

    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var info by remember { mutableStateOf<String?>(null) }

    fun clearFieldErrors() {
        emailError = null
        passwordError = null
        nameError = null
        phoneError = null
        cityError = null
        businessNameError = null
        addressError = null
    }

    fun hasValidRoleSignupFields(requireEmailAndPassword: Boolean): Boolean {
        clearFieldErrors()
        var valid = true
        if (name.trim().length < 2) {
            nameError = "Enter your full name (at least 2 characters)."
            valid = false
        }
        if (session.role == "partner" || session.role == "rider") {
            val cleanPhone = phone.filter { it.isDigit() }
            if (cleanPhone.length != 10) {
                phoneError = "Enter a valid 10-digit mobile number."
                valid = false
            }
            if (city.trim().length < 2) {
                cityError = "Enter your city."
                valid = false
            }
        }
        if (session.role == "partner") {
            if (businessName.trim().length < 2) {
                businessNameError = "Enter your store or business name."
                valid = false
            }
            if (address.trim().length < 5) {
                addressError = "Enter your full store address."
                valid = false
            }
        }
        if (requireEmailAndPassword) {
            if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
                emailError = "Enter a valid email address."
                valid = false
            }
            if (password.length < 6) {
                passwordError = "Password must be at least 6 characters."
                valid = false
            }
        }
        return valid
    }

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
                    riderKycNotice = "KYC Status: Pending KYC. Complete your document upload in the Rider portal."
                }
            }
            onSignedIn()
        } catch (err: Throwable) {
            val apiErr = err.apiError()
            when {
                apiErr?.httpCode == 404 && (session.role == "partner" || session.role == "rider") -> {
                    googleIdToken = idToken
                    mode = "signup"
                    info = "No ${session.role} account found. Fill in your details below to sign up."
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
            session.exchangeFirebaseToken(idToken)
            if (name.isNotBlank()) {
                runCatching {
                    session.patch("profile", JsonObject().apply { addProperty("name", name.trim()) })
                }
            }
            onSignedIn()
            return
        }

        if (!hasValidRoleSignupFields(requireEmailAndPassword = false)) return
        val cleanPhone = phone.filter { it.isDigit() }

        if (session.role == "partner") {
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
            riderKycNotice = "KYC Status: $status. Complete your KYC inside the Rider portal to start delivering."
            onSignedIn()
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(listOf(FirstStoreColors.AuthGradTop, FirstStoreColors.AuthGradBottom)),
            )
            .imePadding()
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
                                .heightIn(min = 42.dp)
                                .clip(FirstStoreShapes.Pill)
                                .background(if (selected) FirstStoreColors.Primary else Color.Transparent)
                                .clickable {
                                    mode = key
                                    error = null
                                    info = null
                                    clearFieldErrors()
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

                // Continue with Google at the top of the card
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            loading = true
                            error = null
                            info = null
                            clearFieldErrors()
                            try {
                                val g = signInWithGoogleCredentialManager(context)
                                if (!g.displayName.isNullOrBlank() && name.isBlank()) name = g.displayName
                                if (!g.email.isNullOrBlank()) email = g.email
                                if (mode == "signin") {
                                    handleBackendExchange(g.idToken, g.displayName)
                                } else {
                                    googleIdToken = g.idToken
                                    if (session.role == "customer") {
                                        submitRoleSignup(g.idToken)
                                    } else {
                                        // For partner/rider Google sign-up, collect details first without throwing errors if incomplete
                                        val cleanPhone = phone.filter { it.isDigit() }
                                        val ready = name.trim().length >= 2 &&
                                            cleanPhone.length == 10 &&
                                            city.trim().length >= 2 &&
                                            (session.role != "partner" || (businessName.trim().length >= 2 && address.trim().length >= 5))
                                        if (ready) {
                                            submitRoleSignup(g.idToken)
                                        } else {
                                            info = "Google account connected (${g.displayName ?: g.email}). Fill in the details below and tap Complete Sign up."
                                        }
                                    }
                                }
                            } catch (_: GetCredentialCancellationException) {
                                // User closed Google sheet cleanly
                            } catch (_: NoCredentialException) {
                                error = "No Google account found on this device."
                            } catch (e: Throwable) {
                                error = mapFirebaseError(e)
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

                if (mode == "signup") {
                    FirstStoreInput(
                        value = name,
                        onValueChange = { name = it; nameError = null },
                        label = "Full name",
                        leadingIcon = Icons.Outlined.Person,
                        errorText = nameError,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text, imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                    )
                    if (session.role == "partner" || session.role == "rider") {
                        FirstStoreInput(
                            value = phone,
                            onValueChange = { phone = it.filter { ch -> ch.isDigit() }.take(10); phoneError = null },
                            label = "10-digit mobile number",
                            leadingIcon = Icons.Outlined.Phone,
                            errorText = phoneError,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Next),
                            keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        )
                        FirstStoreInput(
                            value = city,
                            onValueChange = { city = it; cityError = null },
                            label = "City",
                            leadingIcon = Icons.Outlined.LocationCity,
                            errorText = cityError,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text, imeAction = ImeAction.Next),
                            keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        )
                    }
                    if (session.role == "partner") {
                        FirstStoreInput(
                            value = businessName,
                            onValueChange = { businessName = it; businessNameError = null },
                            label = "Store / Business name",
                            leadingIcon = Icons.Outlined.Storefront,
                            errorText = businessNameError,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text, imeAction = ImeAction.Next),
                            keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        )
                        FirstStoreInput(
                            value = address,
                            onValueChange = { address = it; addressError = null },
                            label = "Store address",
                            leadingIcon = Icons.Outlined.Place,
                            errorText = addressError,
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Text,
                                imeAction = if (googleIdToken != null) ImeAction.Done else ImeAction.Next,
                            ),
                            keyboardActions = KeyboardActions(
                                onNext = { focusManager.moveFocus(FocusDirection.Down) },
                                onDone = { focusManager.clearFocus() },
                            ),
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
                        onValueChange = { email = it; emailError = null },
                        label = "Email",
                        leadingIcon = Icons.Outlined.Mail,
                        errorText = emailError,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                    )
                    FirstStoreInput(
                        value = password,
                        onValueChange = { password = it; passwordError = null },
                        label = "Password",
                        leadingIcon = Icons.Outlined.Lock,
                        errorText = passwordError,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { focusManager.clearFocus() }),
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
                            emailError = null
                            if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
                                emailError = "Enter a valid email address to reset your password."
                            } else {
                                scope.launch {
                                    runCatching {
                                        FirebaseAuth.getInstance().sendPasswordResetEmail(email.trim()).await()
                                        info = "Password reset link sent to ${email.trim()}."
                                    }.onFailure { error = mapFirebaseError(it) }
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
                                    if (mode == "signin") handleBackendExchange(token) else submitRoleSignup(token)
                                }.onFailure { error = mapFirebaseError(it) }
                                loading = false
                            }
                        },
                    )
                } else {
                    FirstStorePrimaryButton(
                        text = if (mode == "signin") "Sign in" else if (googleIdToken != null) "Complete Sign up" else "Create account",
                        loading = loading,
                        pill = true,
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            focusManager.clearFocus()
                            scope.launch {
                                error = null
                                info = null
                                if (mode == "signin") {
                                    clearFieldErrors()
                                    var ok = true
                                    if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
                                        emailError = "Enter a valid email address."
                                        ok = false
                                    }
                                    if (password.length < 6) {
                                        passwordError = "Password must be at least 6 characters."
                                        ok = false
                                    }
                                    if (!ok) return@launch
                                } else if (googleIdToken == null) {
                                    if (!hasValidRoleSignupFields(requireEmailAndPassword = true)) return@launch
                                } else {
                                    if (!hasValidRoleSignupFields(requireEmailAndPassword = false)) return@launch
                                }

                                loading = true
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
                                    error = mapFirebaseError(it)
                                }
                                loading = false
                            }
                        },
                    )
                }
            }
        }
    }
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
        drawArc(Color(0xFF4285F4), startAngle = -10f, sweepAngle = 65f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        drawArc(Color(0xFF34A853), startAngle = 55f, sweepAngle = 95f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        drawArc(Color(0xFFFBBC05), startAngle = 150f, sweepAngle = 65f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        drawArc(Color(0xFFEA4335), startAngle = 215f, sweepAngle = 105f, useCenter = false, topLeft = topLeft, size = arcSize, style = stroke)
        val barPath = Path().apply {
            moveTo(w * 0.52f, h * 0.5f)
            lineTo(w * 0.92f, h * 0.5f)
        }
        drawPath(barPath, Color(0xFF4285F4), style = Stroke(width = w * 0.18f))
    }
}
