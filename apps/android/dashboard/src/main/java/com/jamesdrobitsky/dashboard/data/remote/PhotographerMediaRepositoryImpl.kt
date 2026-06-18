package com.jamesdrobitsky.dashboard.data.remote

import com.jamesdrobitsky.core.data.repository.SupabaseSessionRepo
import com.jamesdrobitsky.core.util.withRetry
import com.jamesdrobitsky.dashboard.BuildConfig
import com.jamesdrobitsky.dashboard.data.mapper.toDomain
import com.jamesdrobitsky.dashboard.data.model.PhotographerMediaDto
import com.jamesdrobitsky.dashboard.data.model.UpdateSessionPriceRequest
import com.jamesdrobitsky.dashboard.data.model.UpdateProfileCurrencyRequest
import com.jamesdrobitsky.dashboard.data.model.BundleTierInsertRequest
import com.jamesdrobitsky.dashboard.data.model.UpdateMediaPriceRpcBody
import com.jamesdrobitsky.dashboard.data.model.ResetMediaPriceRequest
import com.jamesdrobitsky.dashboard.data.model.DeleteStoragePathsRequest
import com.jamesdrobitsky.dashboard.data.repository.PhotographerMediaRepository
import com.jamesdrobitsky.dashboard.domain.model.BundleTier
import com.jamesdrobitsky.dashboard.domain.model.PhotographerMedia
import retrofit2.HttpException
import java.io.IOException
import android.util.Log
import com.jamesdrobitsky.dashboard.data.model.RecentSessionDto
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PhotographerMediaRepositoryImpl @Inject constructor(
    private val photographerMediaApi: PhotographerMediaApi,
    private val tokenRefreshApi: TokenRefreshApi,
    private val sessionRepo: SupabaseSessionRepo
) : PhotographerMediaRepository {

    private suspend fun refreshTokenAndSave(): String {
        val refreshToken = sessionRepo.getRefreshToken()
            ?: run {
                error("No refresh token available — session expired")
            }
        try {
            val response = tokenRefreshApi.refreshToken(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                body = RefreshTokenRequest(refresh_token = refreshToken)
            )
            // Supabase rotates refresh tokens — save both
            sessionRepo.saveAuthSession(response.access_token, response.refresh_token)
            return response.access_token
        } catch (e: HttpException) {
            if (e.code() == 400 || e.code() == 401) {
                sessionRepo.notifySessionExpired()
            }
            throw e
        }
    }

    private suspend fun <T> runAuthenticated(block: suspend (String) -> T): Result<T> = runCatching {
        var token = sessionRepo.getAccessToken() ?: run {
            error("Not authenticated")
        }

        try {
            withRetry(
                shouldRetry = { e ->
                    if (e is HttpException) e.code() >= 500
                    else e is IOException
                }
            ) {
                block(token)
            }
        } catch (e: HttpException) {
            if (e.code() != 401) throw e

            token = refreshTokenAndSave()
            try {
                block(token)
            } catch (retryError: HttpException) {
                if (retryError.code() == 401) {
                    sessionRepo.notifySessionExpired()
                }
                throw retryError
            }
        }
    }

    override suspend fun myRecentPhotographerSessions(days: Int): Result<List<RecentSessionDto>> =
        runAuthenticated { token ->
            val baseUrl = BuildConfig.SUPABASE_BASE_URL.removeSuffix("/")
            val url = "$baseUrl/rest/v1/rpc/my_recent_photographer_sessions"
            logDebug("RecentSessionAPI", "Request URL: $url")
            try {
                val response = photographerMediaApi.myRecentPhotographerSessions(
                    apiKey = BuildConfig.SUPABASE_API_KEY,
                    authToken = "Bearer $token",
                    body = mapOf("days" to days)
                )
                logDebug("RecentSessionAPI", "Response parameter: $response")
                response
            } catch (e: Exception) {
                logError("RecentSessionAPI", "Request failed: ${e.message}", e)
                if (e is HttpException) {
                    val errorBody = e.response()?.errorBody()?.string()
                    logError("RecentSessionAPI", "HTTP Code: ${e.code()}, Error Body: $errorBody")
                }
                throw e
            }
        }

    override suspend fun myUploadedMedia(): Result<List<PhotographerMediaDto>> =
        runAuthenticated { token ->
            val baseUrl = BuildConfig.SUPABASE_BASE_URL.removeSuffix("/")
            val url = "$baseUrl/rest/v1/rpc/my_uploaded_media"
            logDebug("RecentSessionAPI", "Request URL: $url")
            logDebug("RecentSessionAPI", "Request Body: (none)")
            try {
                val response = photographerMediaApi.myUploadedMedia(
                    apiKey = BuildConfig.SUPABASE_API_KEY,
                    authToken = "Bearer $token"
                )
                logDebug("RecentSessionAPI", "Response parameter: $response")
                response
            } catch (e: Exception) {
                logError("RecentSessionAPI", "Request failed: ${e.message}", e)
                if (e is HttpException) {
                    val errorBody = e.response()?.errorBody()?.string()
                    logError("RecentSessionAPI", "HTTP Code: ${e.code()}, Error Body: $errorBody")
                }
                throw e
            }
        }

    override suspend fun fetchDashboardStats(): Result<com.jamesdrobitsky.dashboard.data.model.DashboardStatsDto> =
        runAuthenticated { token ->
            photographerMediaApi.getDashboardStats(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token"
            )
        }

    override suspend fun getSignedUrl(path: String): Result<String> = runAuthenticated { token ->
        val cleanPath = path.removePrefix("/")
        val response = photographerMediaApi.createSignedUrl(
            apiKey = BuildConfig.SUPABASE_API_KEY,
            authToken = "Bearer $token",
            bucket = "content-previews",
            path = cleanPath,
            body = mapOf("expiresIn" to 3600)
        )

        val jsonObject = response.jsonObject
        val relativeUrl = jsonObject["signedURL"]?.jsonPrimitive?.content ?: jsonObject["signedUrl"]?.jsonPrimitive?.content
            ?: error("Could not find signedURL in response")

        if (relativeUrl.startsWith("http")) {
            relativeUrl
        } else {
            val baseUrl = BuildConfig.SUPABASE_BASE_URL.removeSuffix("/")
            val cleanedRelative = if (relativeUrl.startsWith("/")) relativeUrl else "/$relativeUrl"
            "$baseUrl/storage/v1$cleanedRelative"
        }
    }

    override suspend fun updateSessionPrice(sessionId: String, priceCents: Int): Result<Unit> =
        runAuthenticated { token ->
            photographerMediaApi.updateSessionPrice(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                idFilter = "eq.$sessionId",
                body = UpdateSessionPriceRequest(singlePhotoPriceCents = priceCents)
            )
        }

    override suspend fun updateCurrency(photographerId: String, currency: String): Result<Unit> =
        runAuthenticated { token ->
            photographerMediaApi.updateProfileCurrency(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                idFilter = "eq.$photographerId",
                body = UpdateProfileCurrencyRequest(currency = currency)
            )
        }

    override suspend fun replaceBundleTiers(sessionId: String, tiers: List<BundleTier>): Result<Unit> =
        runAuthenticated { token ->
            // Delete existing tiers for this session
            photographerMediaApi.deleteBundleTiers(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                sessionIdFilter = "eq.$sessionId"
            )

            // Insert new tiers if any
            if (tiers.isNotEmpty()) {
                val insertList = tiers.map {
                    BundleTierInsertRequest(
                        sessionId = sessionId,
                        quantity = it.count,
                        priceCents = it.priceCents
                    )
                }
                photographerMediaApi.insertBundleTiers(
                    apiKey = BuildConfig.SUPABASE_API_KEY,
                    authToken = "Bearer $token",
                    body = insertList
                )
            }
        }

    override suspend fun deleteSession(sessionId: String, mediaItems: List<PhotographerMedia>): Result<Unit> =
        runAuthenticated { token ->
            val originalPaths = mediaItems.mapNotNull { it.originalPath }.filter { it.isNotEmpty() }
            val previewPaths = mediaItems.mapNotNull { it.resizePreviewPath }.filter { it.isNotEmpty() }

            // Delete storage files
            if (originalPaths.isNotEmpty()) {
                try {
                    photographerMediaApi.deleteStorageFiles(
                        apiKey = BuildConfig.SUPABASE_API_KEY,
                        authToken = "Bearer $token",
                        bucket = "content-originals",
                        body = DeleteStoragePathsRequest(prefixes = originalPaths)
                    )
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
            if (previewPaths.isNotEmpty()) {
                try {
                    photographerMediaApi.deleteStorageFiles(
                        apiKey = BuildConfig.SUPABASE_API_KEY,
                        authToken = "Bearer $token",
                        bucket = "content-previews",
                        body = DeleteStoragePathsRequest(prefixes = previewPaths)
                    )
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // Delete photographer_sessions row
            photographerMediaApi.deleteSession(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                idFilter = "eq.$sessionId"
            )
        }

    override suspend fun deleteMediaItem(mediaItem: PhotographerMedia): Result<Unit> =
        runAuthenticated { token ->
            val originalPath = mediaItem.originalPath
            if (!originalPath.isNullOrEmpty()) {
                try {
                    photographerMediaApi.deleteStorageFiles(
                        apiKey = BuildConfig.SUPABASE_API_KEY,
                        authToken = "Bearer $token",
                        bucket = "content-originals",
                        body = DeleteStoragePathsRequest(prefixes = listOf(originalPath))
                    )
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
            val previewPath = mediaItem.resizePreviewPath
            if (!previewPath.isNullOrEmpty()) {
                try {
                    photographerMediaApi.deleteStorageFiles(
                        apiKey = BuildConfig.SUPABASE_API_KEY,
                        authToken = "Bearer $token",
                        bucket = "content-previews",
                        body = DeleteStoragePathsRequest(prefixes = listOf(previewPath))
                    )
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // Delete database row
            photographerMediaApi.deleteMedia(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                idFilter = "eq.${mediaItem.id}"
            )
        }

    override suspend fun updateMediaPrice(mediaId: String, priceCents: Int): Result<Unit> =
        runAuthenticated { token ->
            photographerMediaApi.updateMediaPriceRpc(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                body = UpdateMediaPriceRpcBody(mediaId = mediaId, priceCents = priceCents)
            )
        }

    override suspend fun resetMediaPrice(mediaId: String): Result<Unit> =
        runAuthenticated { token ->
            photographerMediaApi.resetMediaPrice(
                apiKey = BuildConfig.SUPABASE_API_KEY,
                authToken = "Bearer $token",
                idFilter = "eq.$mediaId",
                body = ResetMediaPriceRequest(priceCents = null)
            )
        }

    private fun logDebug(tag: String, message: String) {
        try {
            Log.d(tag, message)
        } catch (e: Throwable) {
            println("[$tag] $message")
        }
    }

    private fun logError(tag: String, message: String, throwable: Throwable? = null) {
        try {
            Log.e(tag, message, throwable)
        } catch (e: Throwable) {
            println("[$tag] ERROR: $message")
            throwable?.printStackTrace()
        }
    }
}