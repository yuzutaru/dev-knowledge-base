package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.domain.repository.UploadSessionRepository
import io.mockk.coEvery
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

class CreatePhotographerSessionUseCaseTest {

    private val repository: UploadSessionRepository = mockk()
    private val useCase = CreatePhotographerSessionUseCase(repository)

    @Test
    fun `invoke should call repository createSession and return result`() = runTest {
        // Given
        val surfSpotId = "spot-123"
        val priceCents = 1000
        val expectedSessionId = "session-456"
        coEvery { repository.createSession(surfSpotId, priceCents, "2026-05-22", null, null) } returns Result.success(expectedSessionId)

        // When
        val result = useCase(surfSpotId, priceCents, "2026-05-22", null, null)

        // Then
        assertEquals(Result.success(expectedSessionId), result)
    }

    @Test
    fun `invoke should return failure when repository fails`() = runTest {
        // Given
        val surfSpotId = "spot-123"
        val priceCents = 1000
        val exception = Exception("Failed to create session")
        coEvery { repository.createSession(surfSpotId, priceCents, "2026-05-22", null, null) } returns Result.failure(exception)

        // When
        val result = useCase(surfSpotId, priceCents, "2026-05-22", null, null)

        // Then
        assertEquals(Result.failure<String>(exception), result)
    }
}
