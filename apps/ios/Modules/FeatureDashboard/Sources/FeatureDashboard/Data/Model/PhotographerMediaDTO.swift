import Foundation

/// Data transfer object for Supabase `photographer_media` rows.
/// Maps snake_case JSON columns to Swift properties.
struct PhotographerMediaDTO: Decodable, Sendable {
    let id: String
    let mediaType: String
    let originalPath: String
    let surfSpotId: String?
    
    // New fields from JSON
    let photographerId: String?
    let sessionId: String?
    let reservationId: String?
    let sizeBytes: Int?
    let expiresAt: String?
    
    let previewImagePath: String?
    let previewClipPath: String?
    let previewReady: Bool?
    let resizePreviewPath: String?
    let resizeReady: Bool?
    let durationMs: Int?
    let capturedAt: String?
    let captureTimezone: String?
    let aiTags: [String: String]?

    // Denormalised spot metadata returned by `my_uploaded_media` RPC.
    let spotName: String?
    let spotFlag: String?

    // Existing fields (optional to avoid decoding errors if missing in new RPC)
    let surfDate: String?
    let timeOfDay: String?
    let singlePhotoPriceCents: Int?
    let currency: String?
    let bundleTiers: [BundleTierDTO]?
    let customPriceCents: Int?
    
    let createdAt: String?

    enum CodingKeys: String, CodingKey {
        case id
        case mediaType = "media_type"
        case originalPath = "original_path"
        case surfSpotId = "surf_spot_id"
        
        case photographerId = "photographer_id"
        case sessionId = "session_id"
        case reservationId = "reservation_id"
        case sizeBytes = "size_bytes"
        case expiresAt = "expires_at"
        
        case previewImagePath = "preview_image_path"
        case previewClipPath = "preview_clip_path"
        case previewReady = "preview_ready"
        case resizePreviewPath = "resize_preview_path"
        case resizeReady = "resize_ready"
        case durationMs = "duration_ms"
        case capturedAt = "captured_at"
        case captureTimezone = "capture_timezone"
        case aiTags = "ai_tags"

        case spotName = "spot_name"
        case spotFlag = "spot_flag"

        case surfDate = "surf_date"
        case timeOfDay = "time_of_day"
        case singlePhotoPriceCents = "single_photo_price_cents"
        case currency
        case bundleTiers = "bundles"
        case customPriceCents = "price_cents"
        case createdAt = "created_at"
    }

    func toDomain() -> PhotographerMediaItem {
        // Parse dates manually to handle fractional seconds from Supabase
        let dateFormatter = DateFormatter()
        // Try various ISO8601 formats
        let parseDate: (String?) -> Date? = { str in
            guard let str = str else { return nil }
            // Try with fractional seconds
            let formats = [
                "yyyy-MM-dd'T'HH:mm:ss.SSSSSSZZZZZ",
                "yyyy-MM-dd'T'HH:mm:ss.SSSSSZZZZZ",
                "yyyy-MM-dd'T'HH:mm:ss.SSSSZZZZZ",
                "yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ",
                "yyyy-MM-dd'T'HH:mm:ssZZZZZ"
            ]
            for format in formats {
                dateFormatter.dateFormat = format
                if let date = dateFormatter.date(from: str) {
                    return date
                }
            }
            return nil
        }

        let capturedAtDate = parseDate(capturedAt)
        let createdAtDate = parseDate(createdAt)

        // Derive surfDate and timeOfDay if missing
        let date: String
        if let surfDate = surfDate {
            date = surfDate
        } else if let capturedAtDate = capturedAtDate {
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM-dd"
            formatter.timeZone = TimeZone(identifier: captureTimezone ?? "UTC")
            date = formatter.string(from: capturedAtDate)
        } else {
            date = ""
        }
        
        let time: String
        if let timeOfDay = timeOfDay {
            time = timeOfDay
        } else if let capturedAtDate = capturedAtDate {
            let hour = Calendar.current.component(.hour, from: capturedAtDate)
            time = (6..<12).contains(hour) ? "morning" : "afternoon"
        } else {
            time = "morning"
        }

        return PhotographerMediaItem(
            id: id,
            mediaType: UploadMediaType(rawValue: mediaType) ?? .photo,
            originalPath: originalPath,
            surfSpotId: surfSpotId,
            sessionId: sessionId,
            surfDate: date,
            timeOfDay: time,
            singlePhotoPriceCents: singlePhotoPriceCents ?? 0,
            currency: currency ?? "$",
            bundleTiers: (bundleTiers ?? []).map { $0.toDomain() },
            customPriceCents: customPriceCents,
            createdAt: createdAtDate ?? capturedAtDate,
            spotName: spotName,
            spotFlag: spotFlag,
            resizePreviewPath: resizePreviewPath,
            resizeReady: resizeReady ?? false
        )
    }
}

public struct BundleTierDTO: Decodable, Sendable {
    public let quantity: Int
    public let priceCents: Int

    enum CodingKeys: String, CodingKey {
        case quantity
        case priceCents = "price_cents"
    }

    public func toDomain() -> BundleTierRequest {
        BundleTierRequest(quantity: quantity, priceCents: priceCents)
    }
}
