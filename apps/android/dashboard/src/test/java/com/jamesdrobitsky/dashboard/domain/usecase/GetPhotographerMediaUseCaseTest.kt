package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.data.model.PhotographerMediaDto
import com.jamesdrobitsky.dashboard.data.repository.PhotographerMediaRepository
import com.jamesdrobitsky.dashboard.domain.model.PhotographerMedia
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

class GetPhotographerMediaUseCaseTest {

    private lateinit var getPhotographerMediaUseCase: GetPhotographerMediaUseCase
    private val repository: PhotographerMediaRepository = mockk()

    @Before
    fun setUp() {
        getPhotographerMediaUseCase = GetPhotographerMediaUseCase(repository)
    }

    @Test
    fun `invoke should return media from repository`() = runTest {
        val testDto = PhotographerMediaDto(
            id = "media-1",
            photographerId = "photographer-1",
            mediaType = "photo",
            originalPath = "path/1",
            previewImagePath = "preview/1",
            resizePreviewPath = "resize/1",
            previewClipPath = null,
            previewReady = true,
            durationMs = null,
            capturedAt = "2024-01-01T00:00:00Z",
            sizeBytes = 1000L,
            expiresAt = null,
            sessionId = "session-1",
            priceCents = 500
        )
        val expectedMedia = listOf(
            PhotographerMedia(
                id = "media-1",
                photographerId = "photographer-1",
                mediaType = "photo",
                originalPath = "path/1",
                previewImagePath = "preview/1",
                resizePreviewPath = "resize/1",
                previewClipPath = null,
                previewReady = true,
                durationMs = null,
                capturedAt = "2024-01-01T00:00:00Z",
                sizeBytes = 1000L,
                expiresAt = null,
                sessionId = "session-1",
                priceCents = 500
            )
        )
        coEvery { repository.myUploadedMedia() } returns Result.success(listOf(testDto))

        val result = getPhotographerMediaUseCase().getOrThrow()

        assertEquals(expectedMedia, result)
        coVerify { repository.myUploadedMedia() }
    }

    @Test
    fun `invoke should return failure when repository fails`() = runTest {
        val exception = RuntimeException("Network error")
        coEvery { repository.myUploadedMedia() } returns Result.failure(exception)

        val result = getPhotographerMediaUseCase()

        assert(result.isFailure)
        assertEquals(exception, result.exceptionOrNull())
        coVerify { repository.myUploadedMedia() }
    }
}
