package `in`.firststore.mobile

import android.app.Application
import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.google.firebase.auth.FirebaseAuth
import com.google.gson.JsonObject
import dagger.hilt.android.HiltAndroidApp
import dagger.hilt.android.qualifiers.ApplicationContext
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import retrofit2.*
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import javax.inject.Inject
import javax.inject.Singleton

@HiltAndroidApp class FirstStore : Application()

data class Tokens(val accessToken: String, val refreshToken: String)
interface Api {
    @POST("auth/firebase") suspend fun login(@Body body: Map<String,String>): Tokens
    @POST("auth/refresh") suspend fun refresh(@Body body: Map<String,String>): Tokens
    @POST("auth/logout") suspend fun logout(@Header("Authorization") bearer: String, @Body body: Map<String,String>): JsonObject
    @GET suspend fun get(@Url path: String, @Header("Authorization") bearer: String): JsonObject
    @POST("location") suspend fun ping(@Header("Authorization") bearer: String, @Body body: Map<String,Double>): JsonObject
}

@Singleton
class Session @Inject constructor(@ApplicationContext context: Context) {
    private val api = Retrofit.Builder().baseUrl(BuildConfig.ORIGIN + "/v1/" + BuildConfig.FLAVOR + "/")
        .addConverterFactory(GsonConverterFactory.create()).build().create(Api::class.java)
    private val vault = EncryptedSharedPreferences.create(context, "session",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    private val lock = Mutex()
    private val access get() = vault.getString("access", null)
    private val refresh get() = mapOf("refreshToken" to requireNotNull(vault.getString("refresh", null)))
    val connected = MutableStateFlow(access != null)
    val event = MutableStateFlow("")
    private var socket: Socket? = null
    private var order = ""

    private fun store(pair: Tokens) {
        vault.edit().putString("access",pair.accessToken).putString("refresh",pair.refreshToken).apply()
        connected.value = true
        listen(order)
    }

    suspend fun login(email: String, password: String) {
        val auth = FirebaseAuth.getInstance()
        val user = auth.signInWithEmailAndPassword(email,password).await().user!!
        try {
            api.login(mapOf("idToken" to user.getIdToken(true).await().token!!)).also(::store)
        } finally { auth.signOut() }
    }

    private suspend fun <T> authorized(block: suspend (String) -> T): T {
        val old = requireNotNull(access)
        try { return block("Bearer $old") } catch (e: HttpException) {
            if (e.code() != 401) throw e
        }
        lock.withLock {
            if (access == old) {
                try { store(api.refresh(refresh)) } catch (e: HttpException) {
                    if (e.code() in 400..403) clear()
                    throw e
                }
            }
        }
        return block("Bearer " + requireNotNull(access))
    }
    suspend fun profile() = authorized { api.get(if (BuildConfig.FLAVOR == "rider") "me" else "profile", it) }
    suspend fun ping(lat: Double, lng: Double) = authorized { api.ping(it, mapOf("lat" to lat,"lng" to lng)) }
    suspend fun logout() {
        try { authorized { api.logout(it,refresh) } } finally { clear() }
    }
    private fun clear() {
        socket?.disconnect()
        vault.edit().clear().apply()
        connected.value = false
        order = ""
        event.value = ""
    }
    fun listen(orderId: String = "") {
        order = orderId
        socket?.disconnect()
        val options = IO.Options.builder().setAuth(mapOf("token" to requireNotNull(access))).build()
        val client = IO.socket(BuildConfig.ORIGIN,options)
        socket = client
        client.on(Socket.EVENT_CONNECT) {
            if (orderId.isNotEmpty()) client.emit("join:order",orderId)
        }
        for (name in listOf("order:status","order:offer","order:updated","rider:location","order:offer_expired")) {
            client.on(name) { args -> event.value = name + " " + args.firstOrNull().toString() }
        }
        client.connect()
    }
}
