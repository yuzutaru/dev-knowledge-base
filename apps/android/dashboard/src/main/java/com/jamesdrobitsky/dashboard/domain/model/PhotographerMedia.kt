package com.jamesdrobitsky.dashboard.domain.model

data class PhotographerMedia(
    val id: String,
    val photographerId: String,
    val mediaType: String,
    val originalPath: String?,
    val previewImagePath: String?,
    val resizePreviewPath: String?,
    val previewClipPath: String?,
    val previewReady: Boolean,
    val durationMs: Long?,
    val capturedAt: String?,
    val sizeBytes: Long?,
    val expiresAt: String?,
    val sessionId: String?,
    val priceCents: Int?,
    val spotName: String? = null,
    val spotFlag: String? = null,
    val singlePhotoPriceCents: Int? = null,
    val currency: String? = null,
    val createdAt: String? = null,
    val surfSpotId: String? = null,
    val surfDate: String? = null,
    val timeOfDay: String? = null,
    val bundleTiers: List<BundleTier> = emptyList(),
    val customPriceCents: Int? = null,
    val resizeReady: Boolean = false
)
