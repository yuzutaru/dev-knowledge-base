package com.jamesdrobitsky.profile.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PhotographerProfileDto(
    @SerialName("id") val id: String,
    @SerialName("full_name") val fullName: String,
    @SerialName("email") val email: String,
    @SerialName("currency") val currency: String,
    @SerialName("created_at") val createdAt: String,
    @SerialName("user_name") val userName: String,
    @SerialName("payout_provider") val payoutProvider: String?,
    @SerialName("charges_enabled") val chargesEnabled: Boolean,
    @SerialName("payouts_enabled") val payoutsEnabled: Boolean,
    @SerialName("onboarded_at") val onboardedAt: String?,
    @SerialName("stripe_account_id") val stripeAccountId: String?,
    @SerialName("xendit_user_id") val xenditUserId: String?,
    @SerialName("xendit_disbursement_channel_code") val xenditDisbursementChannelCode: String?,
    @SerialName("xendit_disbursement_account_number") val xenditDisbursementAccountNumber: String?,
    @SerialName("xendit_disbursement_account_holder") val xenditDisbursementAccountHolder: String?,
    @SerialName("is_payable_photographer") val isPayablePhotographer: Boolean,
    @SerialName("payout_state") val payoutState: String? = null
)
