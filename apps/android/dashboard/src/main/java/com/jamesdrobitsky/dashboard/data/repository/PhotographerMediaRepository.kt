package com.jamesdrobitsky.dashboard.data.repository

import com.jamesdrobitsky.dashboard.data.model.PhotographerMediaDto
import com.jamesdrobitsky.dashboard.domain.model.PhotographerMedia

import com.jamesdrobitsky.dashboard.data.model.RecentSessionDto
import com.jamesdrobitsky.dashboard.domain.model.BundleTier

interface PhotographerMediaRepository {
    suspend fun myRecentPhotographerSessions(days: Int = 30): Result<List<RecentSessionDto>>
    suspend fun myUploadedMedia(): Result<List<PhotographerMediaDto>>
    suspend fun fetchDashboardStats(): Result<com.jamesdrobitsky.dashboard.data.model.DashboardStatsDto>
    suspend fun getSignedUrl(path: String): Result<String>
    suspend fun updateSessionPrice(sessionId: String, priceCents: Int): Result<Unit>
    suspend fun updateCurrency(photographerId: String, currency: String): Result<Unit>
    suspend fun replaceBundleTiers(sessionId: String, tiers: List<BundleTier>): Result<Unit>
    suspend fun deleteSession(sessionId: String, mediaItems: List<PhotographerMedia>): Result<Unit>
    suspend fun deleteMediaItem(mediaItem: PhotographerMedia): Result<Unit>
    suspend fun updateMediaPrice(mediaId: String, priceCents: Int): Result<Unit>
    suspend fun resetMediaPrice(mediaId: String): Result<Unit>
}