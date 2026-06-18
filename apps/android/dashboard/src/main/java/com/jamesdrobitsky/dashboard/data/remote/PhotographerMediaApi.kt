package com.jamesdrobitsky.dashboard.data.remote

import com.jamesdrobitsky.dashboard.data.model.CreatePhotographerMediaRequest
import com.jamesdrobitsky.dashboard.data.model.PhotographerMediaDto
import com.jamesdrobitsky.dashboard.data.model.RecentSessionDto
import com.jamesdrobitsky.dashboard.data.model.PhotographerSessionRequest
import com.jamesdrobitsky.dashboard.data.model.PhotographerSessionResponse
import com.jamesdrobitsky.dashboard.data.model.ResizeImageResponse
import com.jamesdrobitsky.dashboard.data.model.UploadSlotRequest
import com.jamesdrobitsky.dashboard.data.model.UploadSlotResponse
import com.jamesdrobitsky.dashboard.data.model.WatermarkResponse
import com.jamesdrobitsky.dashboard.data.model.FaceBlurRequest
import com.jamesdrobitsky.dashboard.data.model.FaceBlurResponse
import kotlinx.serialization.json.JsonElement
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path

import com.jamesdrobitsky.dashboard.data.model.UpdateSessionPriceRequest
import com.jamesdrobitsky.dashboard.data.model.UpdateProfileCurrencyRequest
import com.jamesdrobitsky.dashboard.data.model.BundleTierInsertRequest
import com.jamesdrobitsky.dashboard.data.model.UpdateMediaPriceRpcBody
import com.jamesdrobitsky.dashboard.data.model.ResetMediaPriceRequest
import com.jamesdrobitsky.dashboard.data.model.DeleteStoragePathsRequest
import retrofit2.http.PATCH
import retrofit2.http.DELETE
import retrofit2.http.Query
import retrofit2.http.HTTP
import retrofit2.http.GET
import com.jamesdrobitsky.dashboard.data.model.DashboardStatsDto

interface PhotographerMediaApi {

    @POST("rest/v1/rpc/photographer_dashboard_stats")
    suspend fun getDashboardStats(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String
    ): DashboardStatsDto

    @POST("rest/v1/rpc/my_uploaded_media")
    suspend fun myUploadedMedia(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String
    ): List<PhotographerMediaDto>

    @POST("rest/v1/rpc/my_recent_photographer_sessions")
    suspend fun myRecentPhotographerSessions(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: Map<String, Int>
    ): List<RecentSessionDto>

    @POST("rest/v1/photographer_sessions")
    suspend fun createSession(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Header("Accept") accept: String = "application/vnd.pgrst.object+json",
        @Header("Prefer") prefer: String = "return=representation",
        @Body body: PhotographerSessionRequest
    ): PhotographerSessionResponse

    @POST("functions/v1/photographer-upload-slot")
    suspend fun requestUploadSlot(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: UploadSlotRequest
    ): UploadSlotResponse

    @POST("storage/v1/object/content-originals/{path}")
    suspend fun uploadOriginalContent(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Header("Content-Type") contentType: String,
        @Path("path", encoded = true) path: String,
        @Body body: RequestBody
    )

    @POST("storage/v1/object/content-previews/{path}")
    suspend fun uploadPreviewContent(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Header("Content-Type") contentType: String,
        @Header("x-upsert") xUpsert: String = "true",
        @Path("path", encoded = true) path: String,
        @Body body: RequestBody
    )

    @POST("rest/v1/rpc/create_photographer_media")
    suspend fun createPhotographerMedia(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: CreatePhotographerMediaRequest
    ): JsonElement

    @PATCH("rest/v1/photographer_sessions")
    suspend fun updateSessionPrice(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("id") idFilter: String,
        @Body body: UpdateSessionPriceRequest
    )

    @PATCH("rest/v1/photographer_profiles")
    suspend fun updateProfileCurrency(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("id") idFilter: String,
        @Body body: UpdateProfileCurrencyRequest
    )

    @DELETE("rest/v1/photographer_bundle_tiers")
    suspend fun deleteBundleTiers(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("session_id") sessionIdFilter: String
    )

    @POST("rest/v1/photographer_bundle_tiers")
    suspend fun insertBundleTiers(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: List<BundleTierInsertRequest>
    )

    @DELETE("rest/v1/photographer_sessions")
    suspend fun deleteSession(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("id") idFilter: String
    )

    @DELETE("rest/v1/photographer_media")
    suspend fun deleteMedia(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("id") idFilter: String
    )

    @POST("rest/v1/rpc/update_media_price")
    suspend fun updateMediaPriceRpc(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: UpdateMediaPriceRpcBody
    )

    @PATCH("rest/v1/photographer_media")
    suspend fun resetMediaPrice(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Query("id") idFilter: String,
        @Body body: ResetMediaPriceRequest
    )

    @HTTP(method = "DELETE", path = "storage/v1/object/{bucket}", hasBody = true)
    suspend fun deleteStorageFiles(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Path("bucket") bucket: String,
        @Body body: DeleteStoragePathsRequest
    )

    @POST("functions/v1/generate-preview")
    suspend fun generatePreview(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: FaceBlurRequest
    ): FaceBlurResponse

    @POST("functions/v1/generate-preview-video")
    suspend fun generatePreviewVideo(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Body body: FaceBlurRequest
    ): FaceBlurResponse

    @POST("storage/v1/object/sign/{bucket}/{path}")
    suspend fun createSignedUrl(
        @Header("apikey") apiKey: String,
        @Header("Authorization") authToken: String,
        @Path("bucket") bucket: String,
        @Path("path", encoded = true) path: String,
        @Body body: Map<String, Int>
    ): JsonElement
}
