package `in`.firststore.mobile

import android.app.Application
import android.content.Context
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.google.firebase.auth.FirebaseAuth
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import dagger.hilt.android.HiltAndroidApp
import dagger.hilt.android.qualifiers.ApplicationContext
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

@HiltAndroidApp
class FirstStore : Application()

data class Tokens(val accessToken: String, val refreshToken: String)

interface Api {
    @POST("auth/firebase")
    suspend fun login(@Body body: Map<String, String>): JsonObject

    @POST("auth/signup")
    suspend fun signup(@Body body: JsonElement): JsonObject

    @POST("auth/refresh")
    suspend fun refresh(@Body body: Map<String, String>): Tokens

    @POST("auth/logout")
    suspend fun logout(@Header("Authorization") bearer: String, @Body body: Map<String, String>): JsonObject

    @GET
    suspend fun getPublic(@Url path: String): JsonObject

    @GET
    suspend fun get(@Url path: String, @Header("Authorization") bearer: String): JsonObject

    @POST
    suspend fun post(
        @Url path: String,
        @Header("Authorization") bearer: String,
        @Body body: JsonElement,
        @Header("Idempotency-Key") idempotencyKey: String? = null,
    ): JsonObject

    @PATCH
    suspend fun patch(
        @Url path: String,
        @Header("Authorization") bearer: String,
        @Body body: JsonElement,
    ): JsonObject

    @DELETE
    suspend fun delete(@Url path: String, @Header("Authorization") bearer: String): JsonObject

    @POST("location")
    suspend fun ping(@Header("Authorization") bearer: String, @Body body: Map<String, Double>): JsonObject
}

data class SocketEvent(val name: String, val payload: String, val ts: Long = System.currentTimeMillis())

class RoleSession(val role: String, private val context: Context) {
    private val api = Retrofit.Builder()
        .baseUrl(BuildConfig.ORIGIN + "/v1/" + role + "/")
        .addConverterFactory(GsonConverterFactory.create())
        .build()
        .create(Api::class.java)

    private val vault = EncryptedSharedPreferences.create(
        context,
        "session_$role",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    private val lock = Mutex()
    private val access get() = vault.getString("access", null)
    private val refresh get() = mapOf("refreshToken" to requireNotNull(vault.getString("refresh", null)))

    val connected = MutableStateFlow(access != null)
    val event = MutableStateFlow("")
    val latestSocket = MutableStateFlow<SocketEvent?>(null)

    private var socket: Socket? = null
    private var order = ""
    private var storeRoom = ""

    private fun store(pair: Tokens) {
        vault.edit().putString("access", pair.accessToken).putString("refresh", pair.refreshToken).apply()
        connected.value = true
        listen(order, storeRoom)
    }

    suspend fun exchangeFirebaseToken(idToken: String): JsonObject {
        val res = api.login(mapOf("idToken" to idToken))
        val at = res.get("accessToken")?.asString
        val rt = res.get("refreshToken")?.asString
        if (!at.isNullOrBlank() && !rt.isNullOrBlank()) {
            store(Tokens(at, rt))
        }
        return res
    }

    suspend fun signupWithFirebase(body: JsonObject): JsonObject {
        val res = api.signup(body)
        val at = res.get("accessToken")?.asString
        val rt = res.get("refreshToken")?.asString
        if (!at.isNullOrBlank() && !rt.isNullOrBlank()) {
            store(Tokens(at, rt))
        }
        return res
    }

    suspend fun login(email: String, password: String) {
        val auth = FirebaseAuth.getInstance()
        val user = auth.signInWithEmailAndPassword(email, password).await().user!!
        try {
            if (user.email != null && !user.isEmailVerified) {
                throw IllegalStateException("Please verify your email address before signing in.")
            }
            exchangeFirebaseToken(user.getIdToken(true).await().token!!)
        } finally {
            auth.signOut()
        }
    }

    private suspend fun <T> authorized(block: suspend (String) -> T): T {
        val old = requireNotNull(access) { "Not signed in" }
        try {
            return block("Bearer $old")
        } catch (e: HttpException) {
            if (e.code() != 401) throw e
        }
        lock.withLock {
            if (access == old) {
                try {
                    store(api.refresh(refresh))
                } catch (e: HttpException) {
                    if (e.code() in 400..403) clear()
                    throw e
                }
            }
        }
        return block("Bearer " + requireNotNull(access))
    }

    suspend fun getPublic(path: String): JsonObject = api.getPublic(path)
    suspend fun get(path: String): JsonObject = authorized { api.get(path, it) }
    suspend fun post(path: String, body: JsonElement = JsonObject(), idempotent: Boolean = false): JsonObject =
        authorized { api.post(path, it, body, if (idempotent) UUID.randomUUID().toString() else null) }
    suspend fun patch(path: String, body: JsonElement = JsonObject()): JsonObject =
        authorized { api.patch(path, it, body) }
    suspend fun delete(path: String): JsonObject = authorized { api.delete(path, it) }

    suspend fun profile(): JsonObject = get(if (role == "customer") "profile" else "me")
    suspend fun ping(lat: Double, lng: Double) = authorized { api.ping(it, mapOf("lat" to lat, "lng" to lng)) }

    suspend fun logout() {
        try {
            authorized { api.logout(it, refresh) }
        } finally {
            clear()
            runCatching { FirebaseAuth.getInstance().signOut() }
            runCatching {
                CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
            }
        }
    }

    private fun clear() {
        socket?.disconnect()
        vault.edit().clear().apply()
        connected.value = false
        order = ""
        storeRoom = ""
        event.value = ""
        latestSocket.value = null
    }

    fun listen(orderId: String = order, storeId: String = storeRoom) {
        order = orderId
        storeRoom = storeId
        val token = access ?: return
        socket?.disconnect()
        val options = IO.Options.builder().setAuth(mapOf("token" to token)).build()
        val client = IO.socket(BuildConfig.ORIGIN, options)
        socket = client
        client.on(Socket.EVENT_CONNECT) {
            if (order.isNotEmpty()) client.emit("join:order", order)
            if (storeRoom.isNotEmpty()) client.emit("join:store", storeRoom)
        }
        val events = listOf(
            "order:status",
            "order:offer",
            "order:updated",
            "rider:location",
            "order:offer_expired",
            "rider:arrived_store",
            "order:new",
        )
        for (name in events) {
            client.on(name) { args ->
                val payload = args.firstOrNull()?.toString() ?: ""
                event.value = "$name $payload"
                latestSocket.value = SocketEvent(name, payload)
            }
        }
        client.connect()
    }
}

@Singleton
class SessionManager @Inject constructor(@ApplicationContext context: Context) {
    val customer = RoleSession("customer", context)
    val rider = RoleSession("rider", context)
    val partner = RoleSession("partner", context)
}

data class ApiErrorDetails(val httpCode: Int, val code: String?, val message: String)

fun Throwable.apiError(fallback: String = "Request failed"): ApiErrorDetails? {
    if (this !is HttpException) return null
    val raw = runCatching { response()?.errorBody()?.string() }.getOrNull()
    if (!raw.isNullOrBlank()) {
        val parsed = runCatching { JsonParser.parseString(raw).asJsonObject }.getOrNull()
        val code = parsed?.get("code")?.asString
        val msg = parsed?.get("message")?.asString
        if (!msg.isNullOrBlank()) return ApiErrorDetails(code(), code, msg)
    }
    return ApiErrorDetails(code(), null, "$fallback (HTTP ${code()})")
}

fun Throwable.friendlyMessage(fallback: String = "Request failed"): String {
    apiError(fallback)?.let { return it.message }
    return message?.takeIf { it.isNotBlank() } ?: fallback
}
