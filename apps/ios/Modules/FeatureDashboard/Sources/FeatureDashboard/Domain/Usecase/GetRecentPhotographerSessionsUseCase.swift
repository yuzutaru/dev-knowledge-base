import Foundation

public struct GetRecentPhotographerSessionsUseCase: Sendable {
    private let repo: PhotographerMediaApi

    public init(repo: PhotographerMediaApi) {
        self.repo = repo
    }

    public func callAsFunction(days: Int = 30) async throws -> [PhotographerSession] {
        let dtos = try await repo.fetchRecentSessions(days: days)
        return dtos.map { dto in
            let fallbackDate = dto.surfDate ?? String(dto.createdAt?.prefix(10) ?? "")
            let timeOfDay = dto.timeFrom ?? "morning"
            
            return PhotographerSession(
                id: dto.sessionId,
                surfSpotId: dto.spotName ?? "unknown",
                surfDate: fallbackDate,
                timeOfDay: timeOfDay,
                singlePhotoPriceCents: dto.singlePhotoPriceCents ?? 0,
                currency: dto.currency ?? "USD",
                bundleTiers: dto.bundles ?? [],
                items: [],
                surfSpot: nil,
                spotName: dto.spotName,
                spotFlag: dto.spotFlag,
                mediaCount: dto.mediaCount,
                latestCapturedAt: dto.latestCapturedAt,
                previewImagePath: dto.previewImagePath
            )
        }
    }
}
