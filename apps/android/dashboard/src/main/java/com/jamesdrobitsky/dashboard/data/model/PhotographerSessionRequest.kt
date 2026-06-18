package com.jamesdrobitsky.dashboard.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PhotographerSessionRequest(
    @SerialName("surf_spot_id") val surfSpotId: String,
    @SerialName("single_photo_price_cents") val singlePhotoPriceCents: Int,
    @SerialName("surf_date") val surfDate: String,
    @SerialName("time_from") val timeFrom: String? = null,
    @SerialName("time_to") val timeTo: String? = null
)
