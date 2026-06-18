import Foundation

/// A single uploaded media row (photo or video) belonging to a photographer.
/// One session groups many of these together.
public struct PhotographerMediaItem: Identifiable, Sendable, Hashable {
    public let id: String
    public let mediaType: UploadMediaType
    public let originalPath: String
    public let surfSpotId: String?
    public let sessionId: String?
    public let surfDate: String        // yyyy-MM-dd
    public let timeOfDay: String
    public let singlePhotoPriceCents: Int
    public let currency: String
    public let bundleTiers: [BundleTierRequest]
    /// Optional per-photo override — when set, this photo sells at this price
    /// regardless of the session-level single-photo price.
    public let customPriceCents: Int?
    public let createdAt: Date?
    /// Denormalised spot metadata returned directly on the media row.
    public let spotName: String?
    public let spotFlag: String?
    
    /// Resized preview metadata
    public let resizePreviewPath: String?
    public let resizeReady: Bool

    public init(
        id: String,
        mediaType: UploadMediaType,
        originalPath: String,
        surfSpotId: String?,
        sessionId: String?,
        surfDate: String,
        timeOfDay: String,
        singlePhotoPriceCents: Int,
        currency: String,
        bundleTiers: [BundleTierRequest],
        customPriceCents: Int? = nil,
        createdAt: Date? = nil,
        spotName: String? = nil,
        spotFlag: String? = nil,
        resizePreviewPath: String? = nil,
        resizeReady: Bool = false
    ) {
        self.id = id
        self.mediaType = mediaType
        self.originalPath = originalPath
        self.surfSpotId = surfSpotId
        self.sessionId = sessionId
        self.surfDate = surfDate
        self.timeOfDay = timeOfDay
        self.singlePhotoPriceCents = singlePhotoPriceCents
        self.currency = currency
        self.bundleTiers = bundleTiers
        self.customPriceCents = customPriceCents
        self.createdAt = createdAt
        self.spotName = spotName
        self.spotFlag = spotFlag
        self.resizePreviewPath = resizePreviewPath
        self.resizeReady = resizeReady
    }
}

/// A photographer session: a logical grouping of media items shot at the same
/// spot, on the same date, at the same time of day, that shares one pricing profile.
public struct PhotographerSession: Identifiable, Sendable, Hashable {
    /// Stable session id derived from spot + date + time-of-day.
    public let id: String
    public let surfSpotId: String
    public let surfDate: String
    public let timeOfDay: String
    /// Shared session-level pricing (taken from any representative item).
    public let singlePhotoPriceCents: Int
    public let currency: String
    public let bundleTiers: [BundleTierRequest]
    public let items: [PhotographerMediaItem]
    /// Resolved surf spot, if we can look it up from the spots repo.
    public let surfSpot: SurfSpot?
    /// Denormalised spot metadata returned directly on the media rows.
    public let spotName: String?
    public let spotFlag: String?
    public let mediaCount: Int?
    public let latestCapturedAt: String?
    public let previewImagePath: String?

    public init(
        id: String,
        surfSpotId: String,
        surfDate: String,
        timeOfDay: String,
        singlePhotoPriceCents: Int,
        currency: String,
        bundleTiers: [BundleTierRequest],
        items: [PhotographerMediaItem],
        surfSpot: SurfSpot? = nil,
        spotName: String? = nil,
        spotFlag: String? = nil,
        mediaCount: Int? = nil,
        latestCapturedAt: String? = nil,
        previewImagePath: String? = nil
    ) {
        self.id = id
        self.surfSpotId = surfSpotId
        self.surfDate = surfDate
        self.timeOfDay = timeOfDay
        self.singlePhotoPriceCents = singlePhotoPriceCents
        self.currency = currency
        self.bundleTiers = bundleTiers
        self.items = items
        self.surfSpot = surfSpot
        self.spotName = spotName
        self.spotFlag = spotFlag
        self.mediaCount = mediaCount
        self.latestCapturedAt = latestCapturedAt
        self.previewImagePath = previewImagePath
    }

    public var photoCount: Int { items.isEmpty ? (mediaCount ?? 0) : items.filter { $0.mediaType == .photo }.count }
    public var videoCount: Int { items.isEmpty ? 0 : items.filter { $0.mediaType == .video }.count }
    public var itemCount: Int { items.isEmpty ? (mediaCount ?? 0) : items.count }

    /// Most recent item's createdAt, used for sorting newest-first.
    public var latestCreatedAt: Date? {
        if let d = latestCapturedAt, let date = ISO8601DateFormatter().date(from: d) {
            return date
        }
        return items.compactMap(\.createdAt).max()
    }
}

extension Array where Element == PhotographerMediaItem {
    /// Groups media items into sessions by (surfSpotId + surfDate + timeOfDay).
    /// Uses the first item of each group as the source of session-level pricing.
    public func groupedIntoSessions(resolvingSpot: (String) -> SurfSpot? = { _ in nil }) -> [PhotographerSession] {
        // Keep insertion order stable while grouping.
        var orderedKeys: [String] = []
        var buckets: [String: [PhotographerMediaItem]] = [:]
        for item in self {
            let key = "\(item.surfSpotId)|\(item.surfDate)|\(item.timeOfDay)"
            if buckets[key] == nil {
                buckets[key] = []
                orderedKeys.append(key)
            }
            buckets[key]?.append(item)
        }
        return orderedKeys.compactMap { key -> PhotographerSession? in
            guard let items = buckets[key], let first = items.first else { return nil }
            let sId = first.surfSpotId ?? "unknown"
            return PhotographerSession(
                id: key,
                surfSpotId: sId,
                surfDate: first.surfDate,
                timeOfDay: first.timeOfDay,
                singlePhotoPriceCents: first.singlePhotoPriceCents,
                currency: first.currency,
                bundleTiers: first.bundleTiers,
                items: items,
                surfSpot: resolvingSpot(sId),
                spotName: first.spotName,
                spotFlag: first.spotFlag
            )
        }
    }
}
