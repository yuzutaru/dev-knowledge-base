package com.jamesdrobitsky.dashboard.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class PhotographerMediaDto(
    @SerialName("id") val id: String = "",
    @SerialName("photographer_id") val photographerId: String = "",
    @SerialName("media_type") val mediaType: String = "",
    @SerialName("original_path") val originalPath: String? = null,
    @SerialName("preview_image_path") val previewImagePath: String? = null,
    @SerialName("preview_clip_path") val previewClipPath: String? = null,
    @SerialName("preview_ready") val previewReady: Boolean = false,
    @SerialName("duration_ms") val durationMs: Long? = null,
    @SerialName("captured_at") val capturedAt: String? = null,
    @SerialName("capture_timezone") val captureTimezone: String? = null,
    @SerialName("ai_tags") val aiTags: JsonElement? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("size_bytes") val sizeBytes: Long? = null,
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("session_id") val sessionId: String? = null,
    @SerialName("price_cents") val priceCents: Int? = null,
    @SerialName("face_blur_preview_path") val faceBlurPreviewPath: String? = null,
    @SerialName("face_blur_ready") val faceBlurReady: Boolean = false,
    @SerialName("resize_preview_path") val resizePreviewPath: String? = null,
    @SerialName("resize_ready") val resizeReady: Boolean = false,
    @SerialName("surf_spot_id") val surfSpotId: String? = null,
    @SerialName("surf_date") val surfDate: String? = null,
    @SerialName("time_of_day") val timeOfDay: String? = null,
    @SerialName("single_photo_price_cents") val singlePhotoPriceCents: Int? = null,
    @SerialName("currency") val currency: String? = null,
    @SerialName("bundles") val bundleTiers: List<BundleTierDto>? = null,
    @SerialName("custom_price_cents") val customPriceCents: Int? = null,
    @SerialName("spot_name") val spotName: String? = null,
    @SerialName("spot_flag") val spotFlag: String? = null
)

@Serializable
data class BundleTierDto(
    @SerialName("quantity") val count: Int,
    @SerialName("price_cents") val priceCents: Int
)
