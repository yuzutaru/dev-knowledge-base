package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.domain.repository.UploadSessionRepository
import javax.inject.Inject

class CreatePhotographerSessionUseCase @Inject constructor(
    private val repository: UploadSessionRepository
) {
    suspend operator fun invoke(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?): Result<String> {
        return repository.createSession(surfSpotId = surfSpotId, singlePhotoPriceCents = singlePhotoPriceCents, surfDate = surfDate, timeFrom = timeFrom, timeTo = timeTo)
    }
}
