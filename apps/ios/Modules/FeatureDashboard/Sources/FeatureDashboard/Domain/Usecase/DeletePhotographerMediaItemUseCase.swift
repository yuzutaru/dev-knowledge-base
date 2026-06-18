import Foundation

/// Deletes a single media item from a session (and best-effort cleans storage).
public final class DeletePhotographerMediaItemUseCase: Sendable {
    private let repository: PhotographerMediaRepository

    public init(repository: PhotographerMediaRepository = PhotographerMediaRepo(api: PhotographerMediaRepoImpl())) {
        self.repository = repository
    }

    public func execute(item: PhotographerMediaItem) async throws {
        try await repository.deleteSession(items: [item])
    }
}
