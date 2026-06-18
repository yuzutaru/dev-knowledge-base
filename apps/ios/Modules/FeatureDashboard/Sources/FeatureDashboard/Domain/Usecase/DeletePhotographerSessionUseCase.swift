import Foundation

/// Deletes every media row in a session (and best-effort cleans storage).
public final class DeletePhotographerSessionUseCase: Sendable {
    private let repository: PhotographerMediaRepository

    public init(repository: PhotographerMediaRepository = PhotographerMediaRepo(api: PhotographerMediaRepoImpl())) {
        self.repository = repository
    }

    public func execute(session: PhotographerSession) async throws {
        try await repository.deleteSession(items: session.items)
    }
}
