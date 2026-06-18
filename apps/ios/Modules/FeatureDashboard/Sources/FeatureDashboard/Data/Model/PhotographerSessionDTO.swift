import Foundation

public struct PhotographerSessionDTO: Codable, Sendable {
    public let id: String
    public let surfSpotId: String
    public let singlePhotoPriceCents: Int
    
    enum CodingKeys: String, CodingKey {
        case id
        case surfSpotId = "surf_spot_id"
        case singlePhotoPriceCents = "single_photo_price_cents"
    }
}
