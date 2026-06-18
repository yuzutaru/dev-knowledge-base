package com.jamesdrobitsky.dashboard.domain.usecase

import com.jamesdrobitsky.dashboard.data.model.UploadMediaItem
import com.jamesdrobitsky.dashboard.data.model.UploadMetadata
import com.jamesdrobitsky.dashboard.domain.repository.UploadSessionRepository
import io.mockk.coEvery
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UploadPhotographerMediaUseCaseTest {

    private val repository: UploadSessionRepository = mockk()
    private val useCase = UploadPhotographerMediaUseCase(repository)

    private val userId = "user-123"
    private val metadata = UploadMetadata(
        sessionId = "session-456",
        surfDate = "2026-05-09",
        timeFrom = "Any",
        timeTo = "Any",
        currency = "USD",
        bundleTiers = null,
        reservationId = null,
        capturedAt = "2026-05-09T08:00:00Z",
        captureTimezone = "Asia/Makassar"
    )

    private fun makeItem(tag: String) = UploadMediaItem(
        data = tag.toByteArray(),
        fileExtension = "jpg",
        contentType = "image/jpeg",
        mediaType = "photo"
    )

    @Test
    fun `execute returns success for each successfully uploaded item`() = runTest {
        val item1 = makeItem("a")
        val item2 = makeItem("b")
        coEvery { repository.uploadSession(item1, userId, metadata) } returns Result.success("media-1")
        coEvery { repository.uploadSession(item2, userId, metadata) } returns Result.success("media-2")

        val results = useCase.execute(listOf(item1, item2), userId, metadata)

        assertEquals(2, results.size)
        assertEquals(Result.success("media-1"), results[0])
        assertEquals(Result.success("media-2"), results[1])
    }

    @Test
    fun `execute returns failure for failed items while succeeding others`() = runTest {
        val item1 = makeItem("a")
        val item2 = makeItem("b")
        val error = Exception("Upload failed")
        coEvery { repository.uploadSession(item1, userId, metadata) } returns Result.success("media-1")
        coEvery { repository.uploadSession(item2, userId, metadata) } returns Result.failure(error)

        val results = useCase.execute(listOf(item1, item2), userId, metadata)

        assertEquals(2, results.size)
        assertTrue(results[0].isSuccess)
        assertTrue(results[1].isFailure)
    }

    @Test
    fun `execute processes items sequentially and returns empty list for empty input`() = runTest {
        val results = useCase.execute(emptyList(), userId, metadata)

        assertEquals(0, results.size)
    }
}
