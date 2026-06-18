//
//  CreatePhotographerMediaRequest.swift
//  FeatureDashboard
//
//  Created by Yustar Pramudana on 19/04/26.
//

public struct CreatePhotographerMediaRequest: Sendable {
    public let mediaType: UploadMediaType
    public let originalPath: String
    public let sessionId: String
    public let singlePhotoPriceCents: Int?
    public let currency: String?
    public let bundleTiers: [BundleTierRequest]?
    
    // New fields for updated RPC
    public let reservationId: String?
    public let capturedAt: String
    public let captureTimezone: String
    public let resizePreviewPath: String?

    public init(
        mediaType: UploadMediaType,
        originalPath: String,
        sessionId: String,
        singlePhotoPriceCents: Int?,
        currency: String?,
        bundleTiers: [BundleTierRequest]?,
        reservationId: String?,
        capturedAt: String,
        captureTimezone: String,
        resizePreviewPath: String? = nil
    ) {
        self.mediaType = mediaType
        self.originalPath = originalPath
        self.sessionId = sessionId
        self.singlePhotoPriceCents = singlePhotoPriceCents
        self.currency = currency
        self.bundleTiers = bundleTiers
        self.reservationId = reservationId
        self.capturedAt = capturedAt
        self.captureTimezone = captureTimezone
        self.resizePreviewPath = resizePreviewPath
    }
}
