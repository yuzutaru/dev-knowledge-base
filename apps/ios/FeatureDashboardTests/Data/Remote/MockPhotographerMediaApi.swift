//
//  MockPhotographerMediaApi.swift
//  FindMyWave
//
//  Created by Yustar Pramudana on 19/04/26.
//

import Foundation
@testable import FeatureDashboard

class MockPhotographerMediaApi: PhotographerMediaApi, @unchecked Sendable {
    var uploadError: Error?
    var rpcError: Error?
    var rpcReturn: String = "media-id-123"
    
    var generatePreviewError: Error?
    var generatePreviewResult: GeneratePreviewResponse = GeneratePreviewResponse(previewPath: "preview/path.jpg", publicUrl: "https://example.com/preview.jpg", faceCount: 2, bytes: 4096, alreadyReady: nil)
    private(set) var generatePreviewCallCount = 0
    private(set) var lastGeneratePreviewMediaId: String?

    var dashboardStatsResult: Result<DashboardStatsDTO, Error> = .success(DashboardStatsDTO(totalRevenueCents: 0, pendingPayoutCents: 0, photosSold: 0, totalSessions: 0, currency: "USD"))
    private(set) var fetchDashboardStatsCallCount = 0

    var fetchMediaResult: Result<[PhotographerMediaItem], Error> = .success([])
    var updatePricingError: Error?
    var updateCustomPriceError: Error?
    var deleteMediaError: Error?
    var deleteStorageError: Error?
    var signedURLResult: Result<URL, Error> = .success(URL(string: "https://example.com")!)

    var uploadSlotResult: Result<UploadSlotResponse, Error> = .success(UploadSlotResponse(reservationId: "", originalPath: "", uploadToken: "", reservationExpiresAt: Date(), quotaBytes: 0, usedBytes: 0, remainingBytes: 0))

    private(set) var uploadCallCount = 0
    private(set) var lastUploadBucket: String?
    private(set) var lastUploadPath: String?
    private(set) var lastUploadContentType: String?
    private(set) var lastUploadUpsert: Bool?
    private(set) var uploadedData: [String: Data] = [:] // tracks uploaded data by path
    
    private(set) var requestUploadSlotCallCount = 0
    private(set) var lastRequestUploadSlotPath: String?
    private(set) var lastRequestUploadSlotSizeBytes: Int?
    
    private(set) var rpcCallCount = 0
    private(set) var lastRequest: CreatePhotographerMediaRequest?

    private(set) var fetchUserMediaCallCount = 0
    private(set) var lastFetchUserId: String?

    private(set) var updatePricingCallCount = 0
    private(set) var lastUpdatePricingIds: [String]?
    private(set) var lastUpdatePricingRequest: UpdateSessionPricingRequest?
    
    private(set) var updateCustomPriceCallCount = 0
    private(set) var lastUpdateCustomPriceId: String?
    private(set) var lastUpdateCustomPriceValue: Int?
    
    private(set) var deleteMediaCallCount = 0
    private(set) var lastDeleteMediaIds: [String]?
    
    private(set) var deleteStorageCallCount = 0
    private(set) var lastDeleteStoragePath: String?
    private(set) var lastDeleteStorageBucket: String?
    
    private(set) var signedURLCallCount = 0
    private(set) var lastSignedURLPath: String?
    private(set) var lastSignedURLExpires: Int?

    private(set) var createSessionCallCount = 0
    private(set) var lastCreateSessionSurfSpotId: String?
    private(set) var lastCreateSessionPriceCents: Int?
    var createSessionResult: Result<String, Error> = .success("session-123")

    func requestUploadSlot(originalPath: String, sizeBytes: Int) async throws -> UploadSlotResponse {
        requestUploadSlotCallCount += 1
        lastRequestUploadSlotPath = originalPath
        lastRequestUploadSlotSizeBytes = sizeBytes
        switch uploadSlotResult {
        case .success(let response): return response
        case .failure(let error): throw error
        }
    }

    func uploadToStorage(bucket: String, path: String, data: Data, contentType: String, upsert: Bool) async throws {
        uploadCallCount += 1
        lastUploadBucket = bucket
        lastUploadPath = path
        lastUploadContentType = contentType
        lastUploadUpsert = upsert
        uploadedData[path] = data
        if let err = uploadError { throw err }
    }

    func createPhotographerMedia(_ request: CreatePhotographerMediaRequest) async throws -> String {
        rpcCallCount += 1
        lastRequest = request
        if let err = rpcError { throw err }
        return rpcReturn
    }
    
    func fetchUserMedia(userId: String) async throws -> [PhotographerMediaItem] {
        fetchUserMediaCallCount += 1
        lastFetchUserId = userId
        switch fetchMediaResult {
        case .success(let items): return items
        case .failure(let error): throw error
        }
    }

    func updateSessionPricing(ids: [String], request: UpdateSessionPricingRequest) async throws {
        updatePricingCallCount += 1
        lastUpdatePricingIds = ids
        lastUpdatePricingRequest = request
        if let err = updatePricingError { throw err }
    }
    
    func updateCustomPrice(id: String, customPriceCents: Int?) async throws {
        updateCustomPriceCallCount += 1
        lastUpdateCustomPriceId = id
        lastUpdateCustomPriceValue = customPriceCents
        if let err = updateCustomPriceError { throw err }
    }
    
    func deleteMedia(ids: [String]) async throws {
        deleteMediaCallCount += 1
        lastDeleteMediaIds = ids
        if let err = deleteMediaError { throw err }
    }
    
    func deleteStorageObject(bucket: String, path: String) async throws {
        deleteStorageCallCount += 1
        lastDeleteStorageBucket = bucket
        lastDeleteStoragePath = path
        if let err = deleteStorageError { throw err }
    }
    
    func createSignedURL(path: String, bucket: String, expiresInSeconds: Int) async throws -> URL {
        signedURLCallCount += 1
        lastSignedURLPath = path
        lastSignedURLExpires = expiresInSeconds
        switch signedURLResult {
        case .success(let url): return url
        case .failure(let error): throw error
        }
    }

    func createSession(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String {
        createSessionCallCount += 1
        lastCreateSessionSurfSpotId = surfSpotId
        lastCreateSessionPriceCents = singlePhotoPriceCents
        switch createSessionResult {
        case .success(let id): return id
        case .failure(let error): throw error
        }
    }

    func fetchDashboardStats() async throws -> DashboardStatsDTO {
        fetchDashboardStatsCallCount += 1
        switch dashboardStatsResult {
        case .success(let stats): return stats
        case .failure(let error): throw error
        }
    }

    func generatePreview(mediaId: String) async throws -> GeneratePreviewResponse {
        generatePreviewCallCount += 1
        lastGeneratePreviewMediaId = mediaId
        if let err = generatePreviewError { throw err }
        return generatePreviewResult
    }

    func generatePreviewVideo(mediaId: String) async throws -> GeneratePreviewResponse {
        generatePreviewCallCount += 1
        lastGeneratePreviewMediaId = mediaId
        if let err = generatePreviewError { throw err }
        return generatePreviewResult
    }
}
