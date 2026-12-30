package `in`.firststore.mobile

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

data class CompressedKycDoc(
    val dataUrl: String,
    val sizeBytes: Int,
    val preview: Bitmap,
)

private data class KycDocSpec(val key: String, val label: String)

private val ALL_KYC_DOCS = listOf(
    KycDocSpec("id_proof", "Aadhaar / Voter ID"),
    KycDocSpec("selfie", "Live Selfie"),
    KycDocSpec("driving_licence", "Driving Licence"),
    KycDocSpec("vehicle_rc", "Vehicle RC"),
    KycDocSpec("insurance", "Vehicle Insurance"),
)

suspend fun compressImageToKycDoc(context: Context, uri: Uri): CompressedKycDoc? = withContext(Dispatchers.IO) {
    runCatching {
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, boundsOpts) }
        val rawW = boundsOpts.outWidth
        val rawH = boundsOpts.outHeight
        if (rawW <= 0 || rawH <= 0) return@withContext null

        var sample = 1
        while (max(rawW / sample, rawH / sample) > 3200) sample *= 2
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, decodeOpts)
        } ?: return@withContext null

        val maxSide = max(decoded.width, decoded.height)
        val scaled = if (maxSide > 1600) {
            val ratio = 1600f / maxSide.toFloat()
            Bitmap.createScaledBitmap(
                decoded,
                (decoded.width * ratio).roundToInt().coerceAtLeast(1),
                (decoded.height * ratio).roundToInt().coerceAtLeast(1),
                true,
            )
        } else {
            decoded
        }

        var jpegBytes = ByteArray(0)
        for (q in listOf(85, 72, 60, 48, 35)) {
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, q, out)
            jpegBytes = out.toByteArray()
            if (jpegBytes.size <= 600 * 1024) break
        }
        if (jpegBytes.isEmpty()) return@withContext null

        val b64 = Base64.encodeToString(jpegBytes, Base64.NO_WRAP)
        val thumb = Bitmap.createScaledBitmap(scaled, 180, (180f * scaled.height / scaled.width).roundToInt().coerceAtLeast(60), true)
        CompressedKycDoc("data:image/jpeg;base64,$b64", jpegBytes.size, thumb)
    }.getOrNull()
}

@Composable
fun RiderKycScreen(
    session: RoleSession,
    rider: JsonObject?,
    onBack: (() -> Unit)? = null,
    onSubmitted: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val status = rider?.get("status")?.asString ?: "pending_kyc"
    val statusReason = rider?.get("statusReason")?.asString
    val existingDocs = rider?.getAsJsonArray("documents")?.map { it.asJsonObject } ?: emptyList()

    var name by remember(rider) { mutableStateOf(rider?.get("name")?.asString ?: "") }
    var city by remember(rider) { mutableStateOf(rider?.get("city")?.asString ?: "") }
    var vehicleType by remember(rider) { mutableStateOf(rider?.get("vehicleType")?.asString ?: "bike") }
    var vehicleNumber by remember(rider) { mutableStateOf(rider?.get("vehicleNumber")?.asString ?: "") }
    var upiId by remember(rider) { mutableStateOf(rider?.getAsJsonObject("payout")?.get("upiId")?.asString ?: "") }

    val capturedDocs = remember { mutableStateMapOf<String, CompressedKycDoc>() }
    var pendingDocKey by remember { mutableStateOf<String?>(null) }
    var tempCameraUri by remember { mutableStateOf<Uri?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var info by remember { mutableStateOf<String?>(null) }

    val requiredSpecs = if (vehicleType == "bicycle") {
        ALL_KYC_DOCS.filter { it.key in listOf("id_proof", "selfie") }
    } else {
        ALL_KYC_DOCS
    }

    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        val key = pendingDocKey ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            scope.launch {
                val compressed = compressImageToKycDoc(context, uri)
                if (compressed == null) error = "Could not read or compress selected image."
                else if (compressed.sizeBytes > 600 * 1024) error = "Image still exceeds 600 KB after compression."
                else {
                    capturedDocs[key] = compressed
                    error = null
                }
            }
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        val key = pendingDocKey ?: return@rememberLauncherForActivityResult
        val uri = tempCameraUri ?: return@rememberLauncherForActivityResult
        if (success) {
            scope.launch {
                val compressed = compressImageToKycDoc(context, uri)
                if (compressed == null) error = "Could not process captured photo."
                else {
                    capturedDocs[key] = compressed
                    error = null
                }
            }
        }
    }

    val cameraPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val uri = tempCameraUri
        if (granted && uri != null) {
            cameraLauncher.launch(uri)
        } else {
            error = "Camera permission is required to capture documents, or use Gallery instead."
        }
    }

    fun launchCamera(docKey: String) {
        pendingDocKey = docKey
        val file = File(context.cacheDir, "kyc_${docKey}_${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        tempCameraUri = uri
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            cameraLauncher.launch(uri)
        } else {
            cameraPermLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    val allReady = requiredSpecs.all { spec ->
        if (capturedDocs.containsKey(spec.key)) return@all true
        val existing = existingDocs.firstOrNull { it.get("type")?.asString == spec.key }
        existing != null && existing.get("hasFile")?.asBoolean == true && existing.get("status")?.asString != "rejected"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (onBack != null) {
            TextButton(onClick = onBack) { Text("← Back") }
        }

        FirstStoreCard(
            containerColor = when (status) {
                "approved", "active" -> FirstStoreColors.Mint
                "rejected" -> FirstStoreColors.ErrorBg
                else -> FirstStoreColors.Surface
            },
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("KYC Verification", style = MaterialTheme.typography.titleMedium)
                StatusPill(status.replace('_', ' ').uppercase())
            }
            Spacer(Modifier.height(4.dp))
            Text(
                when (status) {
                    "under_review" -> "Your documents are under admin review. You'll be notified once approved."
                    "rejected" -> "Rejected: ${statusReason ?: "Please re-upload rejected documents below."}"
                    "approved", "active" -> "KYC approved! You can go online from Dispatch."
                    else -> "Upload real photos of all required documents to start delivering."
                },
                style = MaterialTheme.typography.bodySmall,
                color = FirstStoreColors.Secondary,
            )
        }

        FirstStoreInput(name, { name = it }, "Full name", leadingIcon = Icons.Outlined.Person)
        FirstStoreInput(city, { city = it }, "City", leadingIcon = Icons.Outlined.LocationCity)

        Text("Vehicle Type", style = MaterialTheme.typography.labelLarge)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("bike", "scooter", "bicycle", "ev").forEach { vt ->
                FilterChip(selected = vehicleType == vt, onClick = { vehicleType = vt }, label = { Text(vt.uppercase()) })
            }
        }

        if (vehicleType != "bicycle") {
            FirstStoreInput(
                value = vehicleNumber,
                onValueChange = { vehicleNumber = it.uppercase() },
                label = "Vehicle Registration Number (e.g. RJ14AB1234)",
                leadingIcon = Icons.Outlined.TwoWheeler,
            )
        }
        FirstStoreInput(
            value = upiId,
            onValueChange = { upiId = it },
            label = "UPI ID for payouts (optional)",
            leadingIcon = Icons.Outlined.AccountBalanceWallet,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
        )

        Text("Required Documents", style = MaterialTheme.typography.titleMedium)

        requiredSpecs.forEach { spec ->
            val existing = existingDocs.firstOrNull { it.get("type")?.asString == spec.key }
            val existingStatus = existing?.get("status")?.asString
            val rejectReason = existing?.get("rejectReason")?.asString
            val captured = capturedDocs[spec.key]

            FirstStoreCard {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(spec.label, fontWeight = FontWeight.Bold)
                    StatusPill(
                        text = when {
                            captured != null -> "READY (${captured.sizeBytes / 1024} KB)"
                            existingStatus != null -> existingStatus.uppercase()
                            else -> "REQUIRED"
                        },
                        containerColor = if (existingStatus == "rejected") FirstStoreColors.ErrorBg else FirstStoreColors.Mint,
                        contentColor = if (existingStatus == "rejected") FirstStoreColors.Error else FirstStoreColors.Pressed,
                    )
                }
                if (existingStatus == "rejected" && !rejectReason.isNullOrBlank()) {
                    Spacer(Modifier.height(4.dp))
                    Text("Reason: $rejectReason", style = MaterialTheme.typography.bodySmall, color = FirstStoreColors.Error)
                }
                if (captured != null) {
                    Spacer(Modifier.height(8.dp))
                    Image(
                        bitmap = captured.preview.asImageBitmap(),
                        contentDescription = "${spec.label} preview",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(120.dp)
                            .clip(FirstStoreShapes.Input)
                            .background(FirstStoreColors.Mint),
                    )
                }
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    FirstStoreOutlineButton(
                        text = if (captured != null) "Retake" else "Camera",
                        onClick = { launchCamera(spec.key) },
                        modifier = Modifier.weight(1f),
                    )
                    FirstStoreOutlineButton(
                        text = "Gallery",
                        onClick = {
                            pendingDocKey = spec.key
                            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        if (error != null) ErrorBanner(error!!)
        if (info != null) StatusPill(info!!)

        FirstStorePrimaryButton(
            text = "Submit KYC for Review",
            loading = busy,
            enabled = allReady && name.trim().length >= 2 && city.trim().length >= 2 && capturedDocs.isNotEmpty(),
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                scope.launch {
                    busy = true
                    error = null
                    info = null
                    val totalBytes = capturedDocs.values.sumOf { it.dataUrl.length }
                    if (totalBytes > 4_500_000) {
                        error = "Total upload size exceeds 4.5 MB limit. Retake photos with smaller framing."
                        busy = false
                        return@launch
                    }
                    val docsArr = JsonArray().apply {
                        capturedDocs.forEach { (type, doc) ->
                            add(JsonObject().apply {
                                addProperty("type", type)
                                addProperty("url", doc.dataUrl)
                            })
                        }
                    }
                    val body = JsonObject().apply {
                        addProperty("name", name.trim())
                        addProperty("city", city.trim())
                        addProperty("vehicleType", vehicleType)
                        if (vehicleNumber.isNotBlank()) addProperty("vehicleNumber", vehicleNumber.trim())
                        if (upiId.isNotBlank()) addProperty("upiId", upiId.trim())
                        add("documents", docsArr)
                    }
                    runCatching {
                        session.post("onboarding", body)
                        info = "KYC submitted! Status is now Under Review."
                        onSubmitted()
                    }.onFailure {
                        error = it.friendlyMessage("Could not submit KYC")
                    }
                    busy = false
                }
            },
        )
    }
}
