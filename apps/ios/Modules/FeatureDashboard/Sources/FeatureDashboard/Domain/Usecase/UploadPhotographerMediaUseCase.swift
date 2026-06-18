import Foundation

public final class UploadPhotographerMediaUseCase: Sendable {
    private let repository: PhotographerMediaRepository

    public init(repository: PhotographerMediaRepository = PhotographerMediaRepo(api: PhotographerMediaRepoImpl())) {
        self.repository = repository
    }

    /// Uploads each item sequentially, sharing the same metadata.
    /// Returns one Result per input item (in order) so partial failure is observable.
    public func execute(
        items: [UploadMediaItem],
        userId: String,
        metadata: UploadMetadata
    ) async -> [Result<String, Error>] {
        var results: [Result<String, Error>] = []
        results.reserveCapacity(items.count)
        for item in items {
            do {
                let id = try await repository.uploadSession(
                    item: item,
                    userId: userId,
                    metadata: metadata
                )
                results.append(.success(id))
            } catch {
                results.append(.failure(error))
            }
        }
        return results
    }
}
