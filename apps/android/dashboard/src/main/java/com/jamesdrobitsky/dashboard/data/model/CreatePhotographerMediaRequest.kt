package com.jamesdrobitsky.dashboard.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class CreatePhotographerMediaRequest(
    @SerialName("p_media_type") val mediaType: String,
    @SerialName("p_original_path") val originalPath: String,
    @SerialName("p_reservation_id") val reservationId: String?,
    @SerialName("p_session_id") val sessionId: String,
    @SerialName("p_captured_at") val capturedAt: String,
    @SerialName("p_capture_timezone") val captureTimezone: String,
    @SerialName("p_single_photo_price_cents") val singlePhotoPriceCents: Int? = null,
    @SerialName("p_currency") val currency: String? = null,
    @SerialName("p_bundle_tiers") val bundleTiers: List<BundleTierRequest>? = null,
    @SerialName("p_resize_preview_path") val resizePreviewPath: String? = null
)
