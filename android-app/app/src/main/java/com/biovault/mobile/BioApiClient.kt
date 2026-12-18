package com.biovault.mobile

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class BioApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("biovault_prefs", Context.MODE_PRIVATE)
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    fun getServerUrl(): String {
        val saved = prefs.getString("server_url", BuildConfig.DEFAULT_SERVER_URL) ?: BuildConfig.DEFAULT_SERVER_URL
        return saved.trimEnd('/')
    }

    fun saveServerUrl(url: String) {
        prefs.edit().putString("server_url", url.trim().trimEnd('/')).apply()
    }

    suspend fun checkHealth(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder().url("${getServerUrl()}/api/health").get().build()
            client.newCall(req).execute().use { res ->
                val body = res.body?.string().orEmpty()
                if (!res.isSuccessful) error("Server returned ${res.code}")
                val json = JSONObject(body)
                "${json.optString("service")} (${json.optString("mode")}) - Users: ${json.optInt("usersCount")}"
            }
        }
    }

    suspend fun registerUser(
        username: String,
        phone: String,
        cnic: String,
        email: String,
        password: String,
        pin: String,
        confirmPin: String,
        faceEmbedding: List<Double>,
        rightFour: List<Double>,
        leftFour: List<Double>,
        rightThumb: List<Double>,
        leftThumb: List<Double>
    ): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val fingers = JSONObject().apply {
                put("rightFour", JSONArray(rightFour))
                put("leftFour", JSONArray(leftFour))
                put("rightThumb", JSONArray(rightThumb))
                put("leftThumb", JSONArray(leftThumb))
            }
            val payload = JSONObject().apply {
                put("username", username)
                put("phone", phone)
                put("cnic", cnic)
                if (email.isNotBlank()) put("email", email)
                if (password.isNotBlank()) put("password", password)
                put("pin", pin)
                put("confirmPin", confirmPin)
                put("faceEmbedding", JSONArray(faceEmbedding))
                put("fingerTemplates", fingers)
                put("livenessScore", 0.98)
                put("platform", "android")
                put("deviceName", "Android Kotlin Terminal")
            }
            postJson("/api/auth/register", payload)
        }
    }

    suspend fun lookupAccount(identifier: String): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            postJson("/api/auth/lookup", JSONObject().put("identifier", identifier))
        }
    }

    suspend fun verifyBiometric(
        identifier: String,
        modality: String,
        embedding: List<Double>
    ): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("identifier", identifier)
                put("modality", modality)
                put("embedding", JSONArray(embedding))
                put("platform", "android")
            }
            postJson("/api/auth/verify-biometric", payload)
        }
    }

    suspend fun verifyPin(challengeToken: String, pin: String): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("challengeToken", challengeToken)
                put("pin", pin)
                put("platform", "android")
                put("deviceName", "Android Kotlin Terminal")
            }
            postJson("/api/auth/verify-pin", payload)
        }
    }

    suspend fun resetPinWithCnic(
        identifier: String,
        cnic: String,
        newPin: String,
        confirmNewPin: String
    ): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("identifier", identifier)
                put("cnic", cnic)
                put("newPin", newPin)
                put("confirmNewPin", confirmNewPin)
                put("platform", "android")
            }
            postJson("/api/auth/reset-pin", payload)
        }
    }

    suspend fun completeRemotePairing(
        pairingCode: String,
        identifier: String,
        modality: String,
        embedding: List<Double>,
        pin: String
    ): Result<JSONObject> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().apply {
                put("pairingCode", pairingCode)
                put("identifier", identifier)
                put("modality", modality)
                put("embedding", JSONArray(embedding))
                put("pin", pin)
            }
            postJson("/api/remote/complete", payload)
        }
    }

    private fun postJson(path: String, payload: JSONObject): JSONObject {
        val req = Request.Builder()
            .url("${getServerUrl()}$path")
            .post(payload.toString().toRequestBody(jsonMedia))
            .build()
        client.newCall(req).execute().use { res ->
            val raw = res.body?.string().orEmpty()
            val json = if (raw.isNotBlank()) JSONObject(raw) else JSONObject()
            if (!res.isSuccessful) {
                error(json.optString("error", "Request failed (${res.code})"))
            }
            return json
        }
    }
}
