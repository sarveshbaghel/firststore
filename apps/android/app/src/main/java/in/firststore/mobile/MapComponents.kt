package `in`.firststore.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.graphics.drawable.GradientDrawable
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.net.Uri
import android.os.Bundle
import android.os.Looper
import android.view.MotionEvent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.gson.JsonParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.osmdroid.config.Configuration
import org.osmdroid.events.MapListener
import org.osmdroid.events.ScrollEvent
import org.osmdroid.events.ZoomEvent
import org.osmdroid.tileprovider.tilesource.XYTileSource
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import java.net.URLEncoder
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.math.abs

data class MapPin(
    val id: String,
    val lat: Double,
    val lng: Double,
    val title: String,
    val snippet: String = "",
    val colorHex: Int = AndroidColor.parseColor("#1F7A4D"),
)

data class NominatimPlace(
    val displayName: String,
    val lat: Double,
    val lng: Double,
)

fun isFallbackCoords(lat: Double, lng: Double): Boolean {
    if (lat == 0.0 && lng == 0.0) return true
    return abs(lat - 28.5355) < 0.0005 && abs(lng - 77.2100) < 0.0005
}

fun hasLocationPermission(context: Context): Boolean {
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    return fine || coarse
}

@SuppressLint("MissingPermission")
suspend fun fetchCurrentLocation(context: Context): GeoPoint? {
    if (!hasLocationPermission(context)) return null
    val lm = context.getSystemService(LocationManager::class.java) ?: return null
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        .filter { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) }

    // Use recent cached fix (< 60s) if available
    val now = System.currentTimeMillis()
    for (p in providers) {
        val last = runCatching { lm.getLastKnownLocation(p) }.getOrNull()
        if (last != null && now - last.time < 60_000L) {
            return GeoPoint(last.latitude, last.longitude)
        }
    }
    if (providers.isEmpty()) return null

    return withTimeoutOrNull(8_000L) {
        suspendCancellableCoroutine { cont ->
            val listener = object : LocationListener {
                override fun onLocationChanged(location: Location) {
                    lm.removeUpdates(this)
                    if (cont.isActive) cont.resume(GeoPoint(location.latitude, location.longitude))
                }
                override fun onProviderEnabled(provider: String) {}
                override fun onProviderDisabled(provider: String) {}
                @Deprecated("Deprecated in Java")
                override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
            }
            providers.forEach { p ->
                runCatching { lm.requestLocationUpdates(p, 0L, 0f, listener, Looper.getMainLooper()) }
            }
            cont.invokeOnCancellation { lm.removeUpdates(listener) }
        }
    }
}

fun openExternalNavigation(context: Context, lat: Double, lng: Double, label: String = "Destination") {
    val navIntent = Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$lat,$lng"))
    if (navIntent.resolveActivity(context.packageManager) != null) {
        context.startActivity(navIntent)
        return
    }
    val geoUri = Uri.parse("geo:$lat,$lng?q=$lat,$lng(${URLEncoder.encode(label, "UTF-8")})")
    val geoIntent = Intent(Intent.ACTION_VIEW, geoUri)
    if (geoIntent.resolveActivity(context.packageManager) != null) {
        context.startActivity(geoIntent)
    }
}

private val mapHttpClient by lazy {
    OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()
}

suspend fun searchOsmPlaces(query: String): List<NominatimPlace> = withContext(Dispatchers.IO) {
    val q = query.trim()
    if (q.length < 3) return@withContext emptyList()
    val url = "https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${URLEncoder.encode(q, "UTF-8")}"
    val req = Request.Builder()
        .url(url)
        .header("User-Agent", "FirstStoreAndroid/1.0")
        .build()
    runCatching {
        mapHttpClient.newCall(req).execute().use { res ->
            if (!res.isSuccessful) return@use emptyList()
            val body = res.body?.string() ?: return@use emptyList()
            val arr = JsonParser.parseString(body).asJsonArray
            arr.mapNotNull { el ->
                val o = el.asJsonObject
                val lat = o.get("lat")?.asString?.toDoubleOrNull() ?: return@mapNotNull null
                val lon = o.get("lon")?.asString?.toDoubleOrNull() ?: return@mapNotNull null
                val name = o.get("display_name")?.asString ?: return@mapNotNull null
                NominatimPlace(name, lat, lon)
            }
        }
    }.getOrDefault(emptyList())
}

suspend fun fetchOsrmRoute(points: List<GeoPoint>): List<GeoPoint> = withContext(Dispatchers.IO) {
    val base = BuildConfig.ROUTING_URL
    if (base.isBlank() || points.size < 2) return@withContext emptyList()
    val coords = points.joinToString(";") { "${it.longitude},${it.latitude}" }
    val url = "$base/route/v1/driving/$coords?overview=full&geometries=geojson"
    val req = Request.Builder().url(url).header("User-Agent", "FirstStoreAndroid/1.0").build()
    runCatching {
        mapHttpClient.newCall(req).execute().use { res ->
            if (!res.isSuccessful) return@use emptyList()
            val body = res.body?.string() ?: return@use emptyList()
            val root = JsonParser.parseString(body).asJsonObject
            val routes = root.getAsJsonArray("routes") ?: return@use emptyList()
            if (routes.size() == 0) return@use emptyList()
            val coordsArr = routes[0].asJsonObject
                .getAsJsonObject("geometry")
                .getAsJsonArray("coordinates")
            coordsArr.map { pt ->
                val pair = pt.asJsonArray
                GeoPoint(pair[1].asDouble, pair[0].asDouble)
            }
        }
    }.getOrDefault(emptyList())
}

@Composable
fun OsmMapView(
    pins: List<MapPin>,
    modifier: Modifier = Modifier,
    centerTarget: GeoPoint? = null,
    autoFitPins: Boolean = true,
    userPanning: Boolean = false,
    onUserPan: (() -> Unit)? = null,
    onCenterChanged: ((Double, Double) -> Unit)? = null,
    showCenterCrosshair: Boolean = false,
    routePoints: List<GeoPoint> = emptyList(),
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    val tileSource = remember {
        XYTileSource(
            "FirstStoreTiles",
            0,
            19,
            256,
            ".png",
            arrayOf(BuildConfig.TILE_URL),
        )
    }

    val mapView = remember {
        Configuration.getInstance().userAgentValue = context.packageName
        MapView(context).apply {
            setTileSource(tileSource)
            setMultiTouchControls(true)
            controller.setZoom(15.0)
            setOnTouchListener { v, event ->
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                        v.parent?.requestDisallowInterceptTouchEvent(true)
                        onUserPan?.invoke()
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        v.parent?.requestDisallowInterceptTouchEvent(false)
                    }
                }
                false
            }
        }
    }

    DisposableEffect(mapView, onCenterChanged) {
        val listener = object : MapListener {
            override fun onScroll(event: ScrollEvent?): Boolean {
                val c = mapView.mapCenter
                onCenterChanged?.invoke(c.latitude, c.longitude)
                return false
            }
            override fun onZoom(event: ZoomEvent?): Boolean = false
        }
        mapView.addMapListener(listener)
        onDispose { mapView.removeMapListener(listener) }
    }

    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onDetach()
        }
    }

    var fetchedRoute by remember { mutableStateOf<List<GeoPoint>>(emptyList()) }
    LaunchedEffect(routePoints) {
        fetchedRoute = if (BuildConfig.ROUTING_URL.isNotBlank() && routePoints.size >= 2) {
            fetchOsrmRoute(routePoints)
        } else {
            emptyList()
        }
    }

    Box(
        modifier = modifier
            .clip(FirstStoreShapes.Card)
            .border(1.dp, FirstStoreColors.Border, FirstStoreShapes.Card),
    ) {
        AndroidView(
            factory = { mapView },
            modifier = Modifier.fillMaxSize(),
            update = { mv ->
                mv.overlays.clear()

                if (fetchedRoute.size >= 2) {
                    val line = Polyline(mv).apply {
                        setPoints(fetchedRoute)
                        outlinePaint.color = AndroidColor.parseColor("#1F7A4D")
                        outlinePaint.strokeWidth = 9f
                    }
                    mv.overlays.add(line)
                }

                pins.forEach { pin ->
                    val marker = Marker(mv).apply {
                        position = GeoPoint(pin.lat, pin.lng)
                        title = pin.title
                        snippet = pin.snippet
                        setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        val dot = GradientDrawable().apply {
                            shape = GradientDrawable.OVAL
                            setColor(pin.colorHex)
                            setStroke(6, AndroidColor.WHITE)
                            setSize(42, 42)
                        }
                        icon = dot
                    }
                    mv.overlays.add(marker)
                }

                if (!userPanning) {
                    if (autoFitPins && pins.size >= 2) {
                        val box = BoundingBox.fromGeoPointsSafe(pins.map { GeoPoint(it.lat, it.lng) })
                        mv.post {
                            runCatching { mv.zoomToBoundingBox(box, true, 72) }
                        }
                    } else if (centerTarget != null) {
                        mv.controller.setCenter(centerTarget)
                    } else if (pins.size == 1) {
                        mv.controller.setCenter(GeoPoint(pins[0].lat, pins[0].lng))
                    }
                }
                mv.invalidate()
            },
        )

        if (showCenterCrosshair) {
            Icon(
                imageVector = Icons.Outlined.LocationOn,
                contentDescription = "Selected pin",
                tint = FirstStoreColors.Primary,
                modifier = Modifier
                    .align(Alignment.Center)
                    .offset(y = (-16).dp)
                    .size(36.dp),
            )
        }

        Box(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(8.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(Color.White.copy(alpha = 0.88f))
                .padding(horizontal = 6.dp, vertical = 2.dp),
        ) {
            Text(
                "© OpenStreetMap contributors",
                style = MaterialTheme.typography.labelSmall,
                color = FirstStoreColors.Secondary,
            )
        }
    }
}

@Composable
fun AddressMapPickerDialog(
    initialLat: Double?,
    initialLng: Double?,
    onDismiss: () -> Unit,
    onConfirm: (lat: Double, lng: Double, suggestedLabel: String?) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val validInitial = initialLat != null && initialLng != null && !isFallbackCoords(initialLat, initialLng)
    var pinnedLat by remember { mutableStateOf(if (validInitial) initialLat!! else null) }
    var pinnedLng by remember { mutableStateOf(if (validInitial) initialLng!! else null) }
    var mapCenter by remember {
        mutableStateOf(if (validInitial) GeoPoint(initialLat!!, initialLng!!) else GeoPoint(20.5937, 78.9629))
    }
    var searchQuery by remember { mutableStateOf("") }
    var searchResults by remember { mutableStateOf<List<NominatimPlace>>(emptyList()) }
    var searching by remember { mutableStateOf(false) }
    var locating by remember { mutableStateOf(false) }
    var locError by remember { mutableStateOf<String?>(null) }
    var pickedLabel by remember { mutableStateOf<String?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            scope.launch {
                locating = true
                locError = null
                val pt = fetchCurrentLocation(context)
                if (pt != null) {
                    mapCenter = pt
                    pinnedLat = pt.latitude
                    pinnedLng = pt.longitude
                } else {
                    locError = "Could not get GPS fix. Turn on Location services or search your street above."
                }
                locating = false
            }
        } else {
            locError = "Location permission denied. Search your street above to pin your address."
        }
    }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth().imePadding(),
            shape = FirstStoreShapes.AuthCard,
            colors = CardDefaults.cardColors(containerColor = FirstStoreColors.Surface),
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Pin Exact Location", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Use GPS or search your street, then drag the map so the pin sits on your building.",
                    style = MaterialTheme.typography.bodySmall,
                    color = FirstStoreColors.Secondary,
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    FirstStoreInput(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        label = "Search area / street",
                        leadingIcon = Icons.Outlined.Search,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(
                        onClick = {
                            scope.launch {
                                searching = true
                                locError = null
                                searchResults = searchOsmPlaces(searchQuery)
                                if (searchResults.isEmpty()) locError = "No places found for \"$searchQuery\"."
                                searching = false
                            }
                        },
                        enabled = !searching && searchQuery.trim().length >= 3,
                    ) {
                        if (searching) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        else Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = "Search place")
                    }
                }

                if (searchResults.isNotEmpty()) {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .clip(FirstStoreShapes.Input)
                            .background(FirstStoreColors.Mint)
                            .padding(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        searchResults.take(3).forEach { place ->
                            Text(
                                text = place.displayName,
                                style = MaterialTheme.typography.bodySmall,
                                color = FirstStoreColors.Pressed,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        val pt = GeoPoint(place.lat, place.lng)
                                        mapCenter = pt
                                        pinnedLat = place.lat
                                        pinnedLng = place.lng
                                        pickedLabel = place.displayName.split(",").take(2).joinToString(", ").trim()
                                        searchResults = emptyList()
                                    }
                                    .padding(6.dp),
                            )
                        }
                    }
                }

                FirstStoreOutlineButton(
                    text = if (locating) "Getting GPS…" else "Use my current location",
                    enabled = !locating,
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        if (hasLocationPermission(context)) {
                            scope.launch {
                                locating = true
                                locError = null
                                val pt = fetchCurrentLocation(context)
                                if (pt != null) {
                                    mapCenter = pt
                                    pinnedLat = pt.latitude
                                    pinnedLng = pt.longitude
                                } else {
                                    locError = "Could not get GPS fix. Turn on Location services or search above."
                                }
                                locating = false
                            }
                        } else {
                            permissionLauncher.launch(
                                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                            )
                        }
                    },
                )

                if (locError != null) ErrorBanner(locError!!)

                OsmMapView(
                    pins = emptyList(),
                    centerTarget = mapCenter,
                    autoFitPins = false,
                    userPanning = false,
                    showCenterCrosshair = true,
                    onCenterChanged = { lat, lng ->
                        if (!isFallbackCoords(lat, lng)) {
                            pinnedLat = lat
                            pinnedLng = lng
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(210.dp),
                )

                if (pinnedLat != null && pinnedLng != null) {
                    Text(
                        "Pinned: %.5f, %.5f".format(pinnedLat, pinnedLng),
                        style = MaterialTheme.typography.labelSmall,
                        color = FirstStoreColors.Primary,
                    )
                } else {
                    Text(
                        "Pin not set yet — use GPS, search, or drag the map.",
                        style = MaterialTheme.typography.labelSmall,
                        color = FirstStoreColors.Secondary,
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    FirstStoreOutlineButton(
                        text = "Cancel",
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                    )
                    FirstStorePrimaryButton(
                        text = "Confirm Pin",
                        enabled = pinnedLat != null && pinnedLng != null && !isFallbackCoords(pinnedLat!!, pinnedLng!!),
                        onClick = { onConfirm(pinnedLat!!, pinnedLng!!, pickedLabel) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}
