import XCTest
import UIKit
import Core
@testable import FeatureDashboard

// MARK: - Tests

final class PhotographerMediaRepoTests: XCTestCase {

    private func makeItem() -> UploadMediaItem {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 1, height: 1))
        let image = renderer.image { _ in
            UIColor.black.setFill()
            UIRectFill(CGRect(x: 0, y: 0, width: 1, height: 1))
        }
        let data = image.jpegData(compressionQuality: 0.8)!
        
        return UploadMediaItem(
            data: data,
            contentType: "image/jpeg",
            fileExtension: "jpg",
            mediaType: .photo
        )
    }

    private func makeMetadata() -> UploadMetadata {
        UploadMetadata(
            sessionId: "session-123",
            surfDate: "2026-04-19",
            timeFrom: "Any",
            timeTo: "Any",
            currency: "USD",
            bundleTiers: [BundleTierRequest(quantity: 5, priceCents: 5000)],
            reservationId: "res-123",
            capturedAt: "2026-04-16T09:00:00.000Z",
            captureTimezone: "Asia/Makassar"
        )
    }

    func test_uploadSingle_happyPath_returnsMediaId_andCallsEndpoints() async throws {
        let api = MockPhotographerMediaApi()
        api.rpcReturn = "abc-123"
        let expectedSlot = UploadSlotResponse(
            reservationId: "res-456",
            originalPath: "user-uid/override-path.jpg",
            uploadToken: "tok",
            reservationExpiresAt: Date(),
            quotaBytes: 0,
            usedBytes: 0,
            remainingBytes: 0
        )
        api.uploadSlotResult = .success(expectedSlot)
        let sut = PhotographerMediaRepo(api: api)

        let item = makeItem()
        let id = try await sut.uploadSession(
            item: item,
            userId: "user-uid",
            metadata: makeMetadata()
        )

        XCTAssertEqual(id, "abc-123")
        XCTAssertEqual(api.requestUploadSlotCallCount, 1)
        XCTAssertEqual(api.uploadCallCount, 2) // 1 original, 1 watermarked preview
        XCTAssertEqual(api.rpcCallCount, 1)
        XCTAssertEqual(api.generatePreviewCallCount, 1)
        XCTAssertEqual(api.lastGeneratePreviewMediaId, "abc-123")
        
        XCTAssertEqual(api.lastRequestUploadSlotSizeBytes, item.data.count)
        XCTAssertEqual(api.lastUploadPath, "user-uid/abc-123-preview.jpg")
        XCTAssertEqual(api.lastRequest?.reservationId, "res-456")
        XCTAssertEqual(api.lastRequest?.originalPath, expectedSlot.originalPath)
        XCTAssertNil(api.lastRequest?.resizePreviewPath)
    }

    func test_uploadSingle_slotFailure_doesNotCallUploadOrRpc() async {
        let api = MockPhotographerMediaApi()
        api.uploadSlotResult = .failure(AppError.serverError(500))
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.uploadSession(
                item: makeItem(),
                userId: "user-uid",
                metadata: makeMetadata()
            )
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(500))
            XCTAssertEqual(api.requestUploadSlotCallCount, 1)
            XCTAssertEqual(api.uploadCallCount, 0)
            XCTAssertEqual(api.rpcCallCount, 0)
        }
    }

    func test_uploadSingle_storageFailure_doesNotCallRpc() async {
        let api = MockPhotographerMediaApi()
        api.uploadError = AppError.serverError(500)
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.uploadSession(
                item: makeItem(),
                userId: "user-uid",
                metadata: makeMetadata()
            )
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(500))
            XCTAssertEqual(api.requestUploadSlotCallCount, 1)
            XCTAssertEqual(api.rpcCallCount, 0)
        }
    }

    func test_uploadSingle_rpcFailure_surfacesError_afterSuccessfulUpload() async {
        let api = MockPhotographerMediaApi()
        api.rpcError = AppError.serverError(400)
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.uploadSession(
                item: makeItem(),
                userId: "user-uid",
                metadata: makeMetadata()
            )
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(400))
            XCTAssertEqual(api.requestUploadSlotCallCount, 1)
            XCTAssertEqual(api.uploadCallCount, 1) // Failed at RPC, only original uploaded
            XCTAssertEqual(api.rpcCallCount, 1)
        }
    }

    func test_uploadSingle_video_skipsWatermarking() async throws {
        let api = MockPhotographerMediaApi()
        api.rpcReturn = "video-123"
        let sut = PhotographerMediaRepo(api: api)

        var videoItem = makeItem()
        videoItem = UploadMediaItem(
            data: videoItem.data,
            contentType: "video/mp4",
            fileExtension: "mp4",
            mediaType: .video
        )

        let id = try await sut.uploadSession(
            item: videoItem,
            userId: "user-uid",
            metadata: makeMetadata()
        )

        XCTAssertEqual(id, "video-123")
        XCTAssertEqual(api.uploadCallCount, 1) // Only original uploaded
        XCTAssertEqual(api.generatePreviewCallCount, 0)
    }

    func test_uploadSingle_previewUploadFailure_throwsError() async {
        class FailingPreviewMock: MockPhotographerMediaApi {
            override func uploadToStorage(bucket: String, path: String, data: Data, contentType: String, upsert: Bool) async throws {
                try await super.uploadToStorage(bucket: bucket, path: path, data: data, contentType: contentType, upsert: upsert)
                if uploadCallCount == 2 {
                    throw AppError.serverError(500)
                }
            }
        }
        
        let failingApi = FailingPreviewMock()
        let failingSut = PhotographerMediaRepo(api: failingApi)

        do {
            _ = try await failingSut.uploadSession(
                item: makeItem(),
                userId: "user-uid",
                metadata: makeMetadata()
            )
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(500))
            XCTAssertEqual(failingApi.uploadCallCount, 2)
            XCTAssertEqual(failingApi.rpcCallCount, 1)
            XCTAssertEqual(failingApi.deleteMediaCallCount, 1) // Rollback deletes DB row
        }
    }

    func test_fetchUserMedia_happyPath() async throws {
        let api = MockPhotographerMediaApi()
        let expectedItems = [
            PhotographerMediaItem(
                id: "1",
                mediaType: .photo,
                originalPath: "path1",
                surfSpotId: "spot1",
                sessionId: "session-1",
                surfDate: "2026-04-19",
                timeOfDay: "morning",
                singlePhotoPriceCents: 1000,
                currency: "USD",
                bundleTiers: [],
                customPriceCents: nil,
                createdAt: Date()
            )
        ]
        api.fetchMediaResult = .success(expectedItems)
        let sut = PhotographerMediaRepo(api: api)

        let items = try await sut.fetchUserMedia(userId: "user-123")

        XCTAssertEqual(items.count, 1)
        XCTAssertEqual(items.first?.id, "1")
        XCTAssertEqual(api.fetchUserMediaCallCount, 1)
        XCTAssertEqual(api.lastFetchUserId, "user-123")
    }

    func test_updateSessionPricing_callsApiWithIds() async throws {
        let api = MockPhotographerMediaApi()
        let sut = PhotographerMediaRepo(api: api)
        let items = [
            PhotographerMediaItem(id: "id1", mediaType: .photo, originalPath: "", surfSpotId: "", sessionId: "session-123", surfDate: "", timeOfDay: "", singlePhotoPriceCents: 0, currency: "", bundleTiers: [], customPriceCents: nil, createdAt: Date()),
            PhotographerMediaItem(id: "id2", mediaType: .photo, originalPath: "", surfSpotId: "", sessionId: "session-123", surfDate: "", timeOfDay: "", singlePhotoPriceCents: 0, currency: "", bundleTiers: [], customPriceCents: nil, createdAt: Date())
        ]
        let request = UpdateSessionPricingRequest(singlePhotoPriceCents: 2000, currency: "USD", bundleTiers: [])

        try await sut.updateSessionPricing(items: items, request: request)

        XCTAssertEqual(api.updatePricingCallCount, 1)
        XCTAssertEqual(api.lastUpdatePricingIds, ["id1", "id2"])
        XCTAssertEqual(api.lastUpdatePricingRequest?.singlePhotoPriceCents, 2000)
    }

    func test_updateCustomPrice_callsApiWithId() async throws {
        let api = MockPhotographerMediaApi()
        let sut = PhotographerMediaRepo(api: api)
        let item = PhotographerMediaItem(id: "item1", mediaType: .photo, originalPath: "", surfSpotId: "", sessionId: "session-123", surfDate: "", timeOfDay: "", singlePhotoPriceCents: 0, currency: "", bundleTiers: [], customPriceCents: nil, createdAt: Date())

        try await sut.updateCustomPrice(item: item, customPriceCents: 500)

        XCTAssertEqual(api.updateCustomPriceCallCount, 1)
        XCTAssertEqual(api.lastUpdateCustomPriceId, "item1")
        XCTAssertEqual(api.lastUpdateCustomPriceValue, 500)
    }

    func test_deleteSession_callsApiDeleteMediaAndStorage() async throws {
        let api = MockPhotographerMediaApi()
        let sut = PhotographerMediaRepo(api: api)
        let items = [
            PhotographerMediaItem(id: "id1", mediaType: .photo, originalPath: "path1", surfSpotId: "", sessionId: "session-123", surfDate: "", timeOfDay: "", singlePhotoPriceCents: 0, currency: "", bundleTiers: [], customPriceCents: nil, createdAt: Date()),
            PhotographerMediaItem(id: "id2", mediaType: .photo, originalPath: "path2", surfSpotId: "", sessionId: "session-123", surfDate: "", timeOfDay: "", singlePhotoPriceCents: 0, currency: "", bundleTiers: [], customPriceCents: nil, createdAt: Date())
        ]

        try await sut.deleteSession(items: items)

        XCTAssertEqual(api.deleteMediaCallCount, 1)
        XCTAssertEqual(api.lastDeleteMediaIds, ["id1", "id2"])
        XCTAssertEqual(api.deleteStorageCallCount, 2)
        XCTAssertTrue(api.lastDeleteStoragePath == "path1" || api.lastDeleteStoragePath == "path2")
    }

    func test_signedURL_callsApi() async throws {
        let api = MockPhotographerMediaApi()
        let expectedURL = URL(string: "https://signed.com")!
        api.signedURLResult = .success(expectedURL)
        let sut = PhotographerMediaRepo(api: api)

        let url = try await sut.signedURL(forPath: "some/path", bucket: "content-originals", expiresInSeconds: 3600)

        XCTAssertEqual(url, expectedURL)
        XCTAssertEqual(api.signedURLCallCount, 1)
        XCTAssertEqual(api.lastSignedURLPath, "some/path")
        XCTAssertEqual(api.lastSignedURLExpires, 3600)
    }

    func test_uploadSingle_rpcNetworkFailure_retriesMaxAttempts() async {
        let api = MockPhotographerMediaApi()
        api.rpcError = AppError.networkUnavailable
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.uploadSession(
                item: makeItem(),
                userId: "user-uid",
                metadata: makeMetadata()
            )
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .networkUnavailable)
            XCTAssertEqual(api.requestUploadSlotCallCount, 1)
            XCTAssertEqual(api.uploadCallCount, 1) // First attempt successful (not retried)
            XCTAssertEqual(api.rpcCallCount, 3) // Retried 3 times
        }
    }

    func test_signedURL_networkFailure_retriesMaxAttempts() async {
        let api = MockPhotographerMediaApi()
        api.signedURLResult = .failure(AppError.networkUnavailable)
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.signedURL(forPath: "some/path", expiresInSeconds: 3600)
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .networkUnavailable)
            XCTAssertEqual(api.signedURLCallCount, 3) // Retried 3 times
        }
    }

    func test_fetchUserMedia_authFailure_retriesMaxAttempts() async {
        let api = MockPhotographerMediaApi()
        api.fetchMediaResult = .failure(AppError.serverError(401))
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.fetchUserMedia(userId: "user-123")
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(401))
            XCTAssertEqual(api.fetchUserMediaCallCount, 3) // Retried 3 times
        }
    }

    func test_fetchUserMedia_forbidden_retriesMaxAttempts() async {
        let api = MockPhotographerMediaApi()
        api.fetchMediaResult = .failure(AppError.serverError(403))
        let sut = PhotographerMediaRepo(api: api)

        do {
            _ = try await sut.fetchUserMedia(userId: "user-123")
            XCTFail("Expected error")
        } catch {
            XCTAssertEqual(error as? AppError, .serverError(403))
            XCTAssertEqual(api.fetchUserMediaCallCount, 3) // Retried 3 times
        }
    }
}
