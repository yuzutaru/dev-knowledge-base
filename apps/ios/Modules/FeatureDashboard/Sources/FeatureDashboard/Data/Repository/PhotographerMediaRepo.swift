import Foundation
import Core

public protocol PhotographerMediaRepository: Sendable {
    /// Uploads a single file and creates its media row. Returns the created media id.
    func uploadSession(
        item: UploadMediaItem,
        userId: String,
        metadata: UploadMetadata
    ) async throws -> String

    /// Creates a new photographer session. Returns the created session id (UUID).
    func createSession(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String

    /// Fetches every media row owned by `userId`, newest-first.
    func fetchUserMedia(userId: String) async throws -> [PhotographerMediaItem]

    /// Creates a short-lived signed URL for fetching a private storage object.
    func signedURL(forPath path: String, bucket: String, expiresInSeconds: Int) async throws -> URL

    /// Patches every row in `items` with the supplied session-level pricing.
    func updateSessionPricing(
        items: [PhotographerMediaItem],
        request: UpdateSessionPricingRequest
    ) async throws

    /// Sets or clears the per-photo custom price on a single row.
    func updateCustomPrice(item: PhotographerMediaItem, customPriceCents: Int?) async throws

    /// Deletes the given rows from the `photographer_media` table and best-effort storage cleanup.
    func deleteSession(items: [PhotographerMediaItem]) async throws

    /// Fetches photographer total paid revenue in cents.
    func fetchDashboardStats() async throws -> DashboardStatsDTO
}

public final class PhotographerMediaRepo: PhotographerMediaRepository {
    private let api: PhotographerMediaApi

    public init(api: PhotographerMediaApi) {
        self.api = api
    }

    public func uploadSession(
        item: UploadMediaItem,
        userId: String,
        metadata: UploadMetadata
    ) async throws -> String {
        let fileId = UUID().uuidString
        let path = "\(userId)/\(fileId).\(item.fileExtension)"

        let slot = try await withRetry {
            try await api.requestUploadSlot(originalPath: path, sizeBytes: item.data.count)
        }

        var originalUploaded = false
        var previewsUploaded = false
        var mediaId: String? = nil

        do {
            // Local Processing (Resize and Watermark)
            var watermarkedData: Data? = nil
            var videoThumbnailData: Data? = nil
            var watermarkedVideoData: Data? = nil

            if item.mediaType == .photo {
                let photographerName = SupabaseSession.currentUserName()
                // Process watermark off main thread
                watermarkedData = try await Task.detached {
                    ImageProcessor.processWatermark(data: item.data, iconImage: CoreImages.appIconWaves, photographerName: photographerName)
                }.value
                
                if watermarkedData == nil {
                    throw AppError.unknown("Failed to process image watermark")
                }
            } else if item.mediaType == .video {
                // Validate duration
                let duration = try await VideoProcessor.videoDuration(data: item.data)
                if duration > 35 {
                    throw AppError.unknown("Video exceeds 35-second limit (\(Int(duration))s)")
                }

                let photographerName = SupabaseSession.currentUserName()
                videoThumbnailData = try await VideoProcessor.extractThumbnail(
                    from: item.data,
                    iconImage: CoreImages.appIconWaves,
                    photographerName: photographerName
                )
                watermarkedVideoData = try await VideoProcessor.watermarkVideo(
                    data: item.data,
                    iconImage: CoreImages.appIconWaves,
                    photographerName: photographerName
                )
            }

            // Upload Original
            try await withRetry {
                try await api.uploadToStorage(
                    bucket: "content-originals",
                    path: slot.originalPath,
                    data: item.data,
                    contentType: item.contentType,
                    upsert: false
                )
            }
            originalUploaded = true

            // Create Media Record
            let request = CreatePhotographerMediaRequest(
                mediaType: item.mediaType,
                originalPath: slot.originalPath,
                sessionId: metadata.sessionId,
                singlePhotoPriceCents: nil, // Price is already set in the session
                currency: metadata.currency,
                bundleTiers: metadata.bundleTiers,
                reservationId: slot.reservationId,
                capturedAt: metadata.capturedAt,
                captureTimezone: metadata.captureTimezone,
                resizePreviewPath: nil
            )
            let createdMediaId = try await withRetry {
                try await api.createPhotographerMedia(request)
            }
            mediaId = createdMediaId

            // Upload Watermarked + Resized Image directly (photos only)
            if let watermarkedData {
                let previewPath = "\(userId)/\(createdMediaId)-preview.jpg"
                try await withRetry {
                    try await api.uploadToStorage(
                        bucket: "content-previews",
                        path: previewPath,
                        data: watermarkedData,
                        contentType: "image/jpeg",
                        upsert: true
                    )
                }
                previewsUploaded = true
            }

            // Upload video thumbnail + watermarked clip (videos only)
            if let videoThumbnailData {
                let previewImagePath = "\(userId)/\(createdMediaId)-preview.jpg"
                try await withRetry {
                    try await api.uploadToStorage(
                        bucket: "content-previews",
                        path: previewImagePath,
                        data: videoThumbnailData,
                        contentType: "image/jpeg",
                        upsert: true
                    )
                }

                if let watermarkedVideoData {
                    let previewClipPath = "\(userId)/\(createdMediaId)-preview.mp4"
                    try await withRetry {
                        try await api.uploadToStorage(
                            bucket: "content-previews",
                            path: previewClipPath,
                            data: watermarkedVideoData,
                            contentType: "video/mp4",
                            upsert: true
                        )
                    }
                }
                previewsUploaded = true
            }

            if item.mediaType == .photo {
                _ = try await withRetry {
                    try await api.generatePreview(mediaId: createdMediaId)
                }
            } else if item.mediaType == .video {
                _ = try await withRetry {
                    try await api.generatePreviewVideo(mediaId: createdMediaId)
                }
            }
            
            return createdMediaId
        } catch {
            print("❌ iOS Upload failed: \(error). Initiating rollback...")

            // 1. Delete DB row if created
            if let mediaId = mediaId {
                do {
                    try await api.deleteMedia(ids: [mediaId])
                } catch {
                    print("❌ Rollback failed to delete media row [\(mediaId)]: \(error)")
                }
            }

            // 2. Delete previews if uploaded
            if previewsUploaded, let mediaId = mediaId {
                do {
                    try await api.deleteStorageObject(bucket: "content-previews", path: "\(userId)/\(mediaId)-preview.jpg")
                } catch {
                    print("❌ Rollback failed to delete preview: \(error)")
                }
                if item.mediaType == .video {
                    do {
                        try await api.deleteStorageObject(bucket: "content-previews", path: "\(userId)/\(mediaId)-preview.mp4")
                    } catch {
                        print("❌ Rollback failed to delete preview clip: \(error)")
                    }
                }
            }

            // 3. Delete original if uploaded
            if originalUploaded {
                do {
                    try await api.deleteStorageObject(bucket: "content-originals", path: slot.originalPath)
                } catch {
                    print("❌ Rollback failed to delete original storage object: \(error)")
                }
            }

            throw error
        }
    }

    public func createSession(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String {
        try await withRetry {
            try await api.createSession(surfSpotId: surfSpotId, singlePhotoPriceCents: singlePhotoPriceCents, surfDate: surfDate, timeFrom: timeFrom, timeTo: timeTo)
        }
    }

    public func fetchUserMedia(userId: String) async throws -> [PhotographerMediaItem] {
        try await withRetry {
            try await api.fetchUserMedia(userId: userId)
        }
    }

    public func updateSessionPricing(
        items: [PhotographerMediaItem],
        request: UpdateSessionPricingRequest
    ) async throws {
        let ids = items.map(\.id)
        try await withRetry {
            try await api.updateSessionPricing(ids: ids, request: request)
        }
    }

    public func updateCustomPrice(item: PhotographerMediaItem, customPriceCents: Int?) async throws {
        try await withRetry {
            try await api.updateCustomPrice(id: item.id, customPriceCents: customPriceCents)
        }
    }

    public func deleteSession(items: [PhotographerMediaItem]) async throws {
        let ids = items.map(\.id)
        try await withRetry {
            try await api.deleteMedia(ids: ids)
        }
        // Best-effort storage cleanup — log failures but don't surface them, the
        // table rows are already gone and the app state is consistent without this.
        for item in items {
            do {
                try await api.deleteStorageObject(bucket: "content-originals", path: item.originalPath)
            } catch {
                #if DEBUG
                print("[PhotographerMediaRepo] storage delete failed for \(item.originalPath): \(error)")
                #endif
            }
        }
    }

    public func fetchDashboardStats() async throws -> DashboardStatsDTO {
        try await withRetry {
            try await api.fetchDashboardStats()
        }
    }

    public func signedURL(forPath path: String, bucket: String = "content-originals", expiresInSeconds: Int) async throws -> URL {
        try await withRetry {
            try await api.createSignedURL(path: path, bucket: bucket, expiresInSeconds: expiresInSeconds)
        }
    }
}
