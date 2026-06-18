package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.domain.model.PhotographerMedia
import com.jamesdrobitsky.dashboard.data.repository.PhotographerMediaRepository
import com.jamesdrobitsky.dashboard.data.mapper.toDomain
import javax.inject.Inject

class GetPhotographerMediaUseCase @Inject constructor(
    private val repository: PhotographerMediaRepository
) {
    suspend operator fun invoke(): Result<List<PhotographerMedia>> =
        repository.myUploadedMedia().map {
            list -> list.map {
                it.toDomain()
            }
        }
}
