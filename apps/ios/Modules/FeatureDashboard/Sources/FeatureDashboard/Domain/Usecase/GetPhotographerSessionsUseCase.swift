import Foundation

/// Fetches every media row owned by `userId` and groups them into sessions.
/// Optionally resolves each session's `surfSpot` by looking up the provided list.
public final class GetPhotographerSessionsUseCase: Sendable {
    private let repository: PhotographerMediaRepository

    public init(repository: PhotographerMediaRepository = PhotographerMediaRepo(api: PhotographerMediaRepoImpl())) {
        self.repository = repository
    }

    public func execute(userId: String, knownSpots: [SurfSpot] = []) async throws -> [PhotographerSession] {
        // 1. Fetch media items
        let items = try await repository.fetchUserMedia(userId: userId)
        
        // 2. Extract unique session IDs (optional, but good for lookup)
        let spotById = Dictionary(uniqueKeysWithValues: knownSpots.map { ($0.id, $0) })
        
        // 3. Group items and construct Domain Sessions
        var sessions: [PhotographerSession] = []
        
        let itemsBySessionId = Dictionary(grouping: items, by: { $0.sessionId ?? "unknown" })
        
        for (sessionId, sessionItems) in itemsBySessionId {
            guard let first = sessionItems.first else { continue }
            
            let surfSpotId = first.surfSpotId ?? "unknown"
            let singlePhotoPriceCents = first.singlePhotoPriceCents
            
            sessions.append(PhotographerSession(
                id: sessionId,
                surfSpotId: surfSpotId,
                surfDate: first.surfDate,
                timeOfDay: first.timeOfDay,
                singlePhotoPriceCents: singlePhotoPriceCents,
                currency: first.currency,
                bundleTiers: first.bundleTiers,
                items: sessionItems,
                surfSpot: spotById[surfSpotId],
                spotName: first.spotName,
                spotFlag: first.spotFlag
            ))
        }
        
        // Newest-first — rely on any row's createdAt, falling back to surfDate string.
        return sessions.sorted { a, b in
            switch (a.latestCreatedAt, b.latestCreatedAt) {
            case let (x?, y?): return x > y
            case (_?, nil): return true
            case (nil, _?): return false
            case (nil, nil): return a.surfDate > b.surfDate
            }
        }
    }
}
