package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.data.repository.PhotographerMediaRepository
import com.jamesdrobitsky.dashboard.domain.model.BundleTier
import com.jamesdrobitsky.dashboard.domain.model.PhotographerSession
import javax.inject.Inject

class GetRecentPhotographerSessionsUseCase @Inject constructor(
    private val repository: PhotographerMediaRepository
) {
    suspend operator fun invoke(days: Int = 30): Result<List<PhotographerSession>> {
        return repository.myRecentPhotographerSessions(days).map { dtoList ->
            dtoList.map { dto ->
                val fallbackDate = dto.surfDate ?: dto.createdAt?.take(10) ?: dto.latestCapturedAt?.take(10) ?: ""
                
                PhotographerSession(
                    id = dto.sessionId,
                    surfSpotId = dto.spotName ?: "Unknown Spot",
                    singlePhotoPriceCents = dto.singlePhotoPriceCents ?: 0,
                    surfDate = fallbackDate,
                    timeOfDay = dto.timeFrom ?: "morning",
                    currency = dto.currency ?: "USD",
                    bundleTiers = dto.bundleTiers?.map { t -> BundleTier(count = t.count, priceCents = t.priceCents) } ?: emptyList(),
                    items = emptyList(),
                    spotName = dto.spotName,
                    spotFlag = dto.spotFlag,
                    mediaCount = dto.mediaCount,
                    latestCapturedAt = dto.latestCapturedAt,
                    previewImagePath = dto.previewImagePath
                )
            }
        }
    }
}
