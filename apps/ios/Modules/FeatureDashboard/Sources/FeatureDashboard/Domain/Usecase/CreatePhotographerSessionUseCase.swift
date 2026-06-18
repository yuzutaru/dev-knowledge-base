//
//  CreatePhotographerSessionUseCase.swift
//  FeatureDashboard
//
//  Created by Yustar Pramudana on 09/05/26.
//


import Foundation

public final class CreatePhotographerSessionUseCase: Sendable {
    private let repository: PhotographerMediaRepository

    public init(repository: PhotographerMediaRepository = PhotographerMediaRepo(api: PhotographerMediaRepoImpl())) {
        self.repository = repository
    }

    public func execute(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String {
        try await repository.createSession(surfSpotId: surfSpotId, singlePhotoPriceCents: singlePhotoPriceCents, surfDate: surfDate, timeFrom: timeFrom, timeTo: timeTo)
    }
}
