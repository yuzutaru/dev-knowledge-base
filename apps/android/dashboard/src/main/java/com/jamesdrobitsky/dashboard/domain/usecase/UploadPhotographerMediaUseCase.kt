package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.data.model.UploadMediaItem
import com.jamesdrobitsky.dashboard.data.model.UploadMetadata
import com.jamesdrobitsky.dashboard.domain.repository.UploadSessionRepository
import javax.inject.Inject

class UploadPhotographerMediaUseCase @Inject constructor(
    private val repository: UploadSessionRepository
) {
    suspend fun execute(
        items: List<UploadMediaItem>,
        userId: String,
        metadata: UploadMetadata
    ): List<Result<String>> {
        val results = mutableListOf<Result<String>>()
        for (item in items) {
            results.add(repository.uploadSession(item, userId, metadata))
        }
        return results
    }

    suspend operator fun invoke(
        items: List<UploadMediaItem>,
        userId: String,
        metadata: UploadMetadata
    ): List<Result<String>> = execute(items, userId, metadata)
}
