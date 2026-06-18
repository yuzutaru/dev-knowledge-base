import Foundation

/// Data transfer object for Supabase photographer_profiles table.
public struct PhotographerProfileDTO: Decodable, Sendable, Equatable {
    public let id: String
    public let fullName: String
    public let email: String
    public let currency: String
    public let createdAt: Date
    public let userName: String
    public let payoutProvider: String?
    public let chargesEnabled: Bool?
    public let payoutsEnabled: Bool?
    public let onboardedAt: Date?
    public let stripeAccountId: String?
    public let xenditUserId: String?
    public let xenditDisbursementChannelCode: String?
    public let xenditDisbursementAccountNumber: String?
    public let xenditDisbursementAccountHolder: String?
    public let isPayablePhotographer: Bool
    public let payoutState: String?
}
