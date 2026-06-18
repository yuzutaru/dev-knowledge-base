package com.jamesdrobitsky.dashboard.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PhotographerSessionResponse(
    @SerialName("id") val id: String,
    @SerialName("photographer_id") val photographerId: String,
    @SerialName("surf_spot_id") val surfSpotId: String,
    @SerialName("single_photo_price_cents") val singlePhotoPriceCents: Int,
    @SerialName("created_at") val createdAt: String
)
