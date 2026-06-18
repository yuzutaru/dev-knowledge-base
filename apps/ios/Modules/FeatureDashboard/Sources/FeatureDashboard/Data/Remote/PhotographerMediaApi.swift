import Foundation

public protocol PhotographerMediaApi: Sendable {
    /// Requests a signed upload slot from the edge function.
    func requestUploadSlot(originalPath: String, sizeBytes: Int) async throws -> UploadSlotResponse

    /// Uploads raw bytes to the specified bucket and path.
    func uploadToStorage(bucket: String, path: String, data: Data, contentType: String, upsert: Bool) async throws

    /// Calls the `create_photographer_media` RPC. Returns the created media row id.
    func createPhotographerMedia(_ request: CreatePhotographerMediaRequest) async throws -> String

    /// Creates a new photographer session. Returns the created session id (UUID).
    func createSession(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String

    /// Fetches recent photographer sessions.
    func fetchRecentSessions(days: Int) async throws -> [RecentSessionDTO]

    /// Fetches every `photographer_media` row belonging to the given user.
    func fetchUserMedia(userId: String) async throws -> [PhotographerMediaItem]

    /// Patches every row in `ids` with the supplied session-level pricing.
    func updateSessionPricing(ids: [String], request: UpdateSessionPricingRequest) async throws

    /// Sets or clears the per-photo custom price on a single row.
    func updateCustomPrice(id: String, customPriceCents: Int?) async throws

    /// Deletes the given rows from the `photographer_media` table.
    func deleteMedia(ids: [String]) async throws

    /// Deletes a single object from the specified storage bucket.
    /// Errors are tolerated by callers — storage cleanup is best-effort.
    func deleteStorageObject(bucket: String, path: String) async throws

    /// Returns a time-limited signed URL to read a private storage object.
    func createSignedURL(path: String, bucket: String, expiresInSeconds: Int) async throws -> URL

    /// Fetches photographer dashboard stats from RPC.
    func fetchDashboardStats() async throws -> DashboardStatsDTO

    /// Triggers the generate preview edge function for the given media ID.
    func generatePreview(mediaId: String) async throws -> GeneratePreviewResponse

    /// Triggers the generate preview video edge function for the given media ID.
    func generatePreviewVideo(mediaId: String) async throws -> GeneratePreviewResponse
}
