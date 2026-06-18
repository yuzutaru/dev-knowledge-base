package com.jamesdrobitsky.dashboard.data.remote

import com.jamesdrobitsky.core.data.repository.SupabaseSessionRepo
import com.jamesdrobitsky.dashboard.data.model.PhotographerMediaDto
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import io.mockk.unmockkAll
import kotlinx.coroutines.test.runTest
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class PhotographerMediaRepositoryImplTest {

    private val api: PhotographerMediaApi = mockk()
    private val tokenRefreshApi: TokenRefreshApi = mockk()
    private val sessionRepo: SupabaseSessionRepo = mockk()
    private lateinit var repository: PhotographerMediaRepositoryImpl

    @Before
    fun setUp() {
        every { sessionRepo.notifySessionExpired() } returns Unit
        repository = PhotographerMediaRepositoryImpl(api, tokenRefreshApi, sessionRepo)
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun createHttpException(code: Int): HttpException {
        return HttpException(Response.error<Any>(code, "".toResponseBody(null)))
    }

    @Test
    fun `myUploadedMedia returns dto list on success`() = runTest {
        // Arrange
        val testDto = PhotographerMediaDto(
            id = "media-1",
            photographerId = "photographer-1",
            mediaType = "video",
            originalPath = "/path/original.mp4",
            previewImagePath = "/path/preview.jpg",
            resizePreviewPath = "/path/resize.jpg",
            previewClipPath = "/path/clip.mp4",
            previewReady = true,
            durationMs = 5000L,
            sessionId = "session-1",
            priceCents = 999
        )

        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.myUploadedMedia(any(), any()) } returns listOf(testDto)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isSuccess)
        assertEquals(listOf(testDto), result.getOrNull())
    }

    @Test
    fun `myUploadedMedia returns failure when token is null`() = runTest {
        // Arrange
        every { sessionRepo.getAccessToken() } returns null

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        assertEquals("Not authenticated", result.exceptionOrNull()?.message)
        coVerify(exactly = 0) { sessionRepo.notifySessionExpired() }
    }

    @Test
    fun `myUploadedMedia returns failure when api throws`() = runTest {
        // Arrange
        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.myUploadedMedia(any(), any()) } throws RuntimeException("network error")

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        assertEquals("network error", result.exceptionOrNull()?.message)
    }

    @Test
    fun `myUploadedMedia passes Bearer token to api`() = runTest {
        // Arrange
        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.myUploadedMedia(any(), any()) } returns emptyList()

        // Act
        repository.myUploadedMedia()

        // Assert
        coVerify {
            api.myUploadedMedia(
                apiKey = any(),
                authToken = "Bearer test-token"
            )
        }
    }

    @Test
    fun `myUploadedMedia triggers refresh and retry succeeds on 401`() = runTest {
        // Arrange
        val oldToken = "old-token"
        val refreshToken = "refresh-token"
        val newToken = "new-token"
        val newRefreshToken = "new-refresh-token"
        val testDto = PhotographerMediaDto(id = "media-1", photographerId = "p1", mediaType = "image", originalPath = "p", previewImagePath = "p", resizePreviewPath = "p", previewClipPath = "p", previewReady = true, durationMs = 0L, sessionId = "s1", priceCents = 100)

        every { sessionRepo.getAccessToken() } returns oldToken
        every { sessionRepo.getRefreshToken() } returns refreshToken
        coEvery { tokenRefreshApi.refreshToken(any(), any(), any()) } returns RefreshTokenResponse(newToken, newRefreshToken)
        every { sessionRepo.saveAuthSession(any(), any()) } returns Unit

        coEvery { api.myUploadedMedia(any(), "Bearer $oldToken") } throws createHttpException(401)
        coEvery { api.myUploadedMedia(any(), "Bearer $newToken") } returns listOf(testDto)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isSuccess)
        coVerify(exactly = 1) { tokenRefreshApi.refreshToken(any(), any(), any()) }
        coVerify(exactly = 1) { sessionRepo.saveAuthSession(newToken, newRefreshToken) }
        coVerify(exactly = 1) { api.myUploadedMedia(any(), "Bearer $newToken") }
    }

    @Test
    fun `myUploadedMedia fails when 401 refresh fails`() = runTest {
        // Arrange
        every { sessionRepo.getAccessToken() } returns "old-token"
        every { sessionRepo.getRefreshToken() } returns "refresh-token"
        coEvery { api.myUploadedMedia(any(), any()) } throws createHttpException(401)
        coEvery { tokenRefreshApi.refreshToken(any(), any(), any()) } throws RuntimeException("Refresh failed")

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        assertEquals("Refresh failed", result.exceptionOrNull()?.message)
    }

    @Test
    fun `myUploadedMedia fails when retry also returns 401`() = runTest {
        // Arrange
        val oldToken = "old-token"
        val newToken = "new-token"
        every { sessionRepo.getAccessToken() } returns oldToken
        every { sessionRepo.getRefreshToken() } returns "refresh-token"
        coEvery { tokenRefreshApi.refreshToken(any(), any(), any()) } returns RefreshTokenResponse(newToken, "new-refresh")
        every { sessionRepo.saveAuthSession(any(), any()) } returns Unit

        coEvery { api.myUploadedMedia(any(), any()) } throws createHttpException(401)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        assertTrue(result.exceptionOrNull() is HttpException)
        assertEquals(401, (result.exceptionOrNull() as HttpException).code())
        coVerify(exactly = 2) { api.myUploadedMedia(any(), any()) }
        coVerify(exactly = 1) { sessionRepo.notifySessionExpired() }
    }

    @Test
    fun `myUploadedMedia does not retry on non-401 non-5xx HttpException`() = runTest {
        // Arrange
        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.myUploadedMedia(any(), any()) } throws createHttpException(403)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        coVerify(exactly = 0) { tokenRefreshApi.refreshToken(any(), any(), any()) }
        coVerify(exactly = 1) { api.myUploadedMedia(any(), any()) }
    }

    @Test
    fun `myUploadedMedia retries and succeeds after 5xx`() = runTest {
        // Arrange
        val testDto = PhotographerMediaDto(id = "media-1", photographerId = "p1", mediaType = "image", originalPath = "p", previewImagePath = "p", resizePreviewPath = "p", previewClipPath = "p", previewReady = true, durationMs = 0L, sessionId = "s1", priceCents = 100)
        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.myUploadedMedia(any(), any()) } throwsMany listOf(createHttpException(500), createHttpException(503)) andThen listOf(testDto)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isSuccess)
        assertEquals(listOf(testDto), result.getOrNull())
        coVerify(exactly = 3) { api.myUploadedMedia(any(), any()) }
    }

    @Test
    fun `refreshTokenAndSave triggers session expired event on 400 error`() = runTest {
        // Arrange
        val refreshToken = "expired-refresh-token"
        every { sessionRepo.getAccessToken() } returns "old-token"
        every { sessionRepo.getRefreshToken() } returns refreshToken

        coEvery { api.myUploadedMedia(any(), any()) } throws createHttpException(401)
        coEvery { tokenRefreshApi.refreshToken(any(), any(), any()) } throws createHttpException(400)

        // Act
        val result = repository.myUploadedMedia()

        // Assert
        assertTrue(result.isFailure)
        coVerify(exactly = 1) { tokenRefreshApi.refreshToken(any(), any(), any()) }
        coVerify(exactly = 1) { sessionRepo.notifySessionExpired() }
    }

    @Test
    fun `getSignedUrl returns expected URL from api`() = runTest {
        // Arrange
        val path = "test/path.jpg"
        val expectedRelative = "/object/sign/test/path.jpg"
        val jsonElement = kotlinx.serialization.json.JsonObject(
            mapOf("signedURL" to kotlinx.serialization.json.JsonPrimitive(expectedRelative))
        )
        every { sessionRepo.getAccessToken() } returns "test-token"
        coEvery { api.createSignedUrl(any(), any(), any(), any(), any()) } returns jsonElement

        // Act
        val result = repository.getSignedUrl(path)

        // Assert
        assertTrue(result.isSuccess)
        assertTrue(result.getOrNull()?.endsWith(expectedRelative) == true)
    }
}
