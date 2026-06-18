import Foundation
import Core

public final class PhotographerMediaRepoImpl: PhotographerMediaApi {
    private let baseURL: String
    private let apiKey: String
    private let tokenProvider: @Sendable () async -> String?
    private let session: URLSession
    private let decoder: JSONDecoder

    public init(
        baseURL: String = SupabaseConfig.baseURL,
        apiKey: String = SupabaseConfig.anonPublic,
        tokenProvider: @Sendable @escaping () async -> String? = { SupabaseSession.currentAccessToken() },
        session: URLSession = AuthenticatedURLSession.shared
    ) {
        self.baseURL = baseURL
        self.apiKey = apiKey
        self.tokenProvider = tokenProvider
        self.session = session
        self.decoder = {
            let d = JSONDecoder()
            d.dateDecodingStrategy = .iso8601
            return d
        }()
    }

    public func requestUploadSlot(originalPath: String, sizeBytes: Int) async throws -> UploadSlotResponse {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/functions/v1/photographer-upload-slot")!
        
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
        let body: [String: Any] = [
            "original_path": originalPath,
            "size_bytes": sizeBytes
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ requestUploadSlot Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        
        do {
            return try decoder.decode(UploadSlotResponse.self, from: data)
        } catch {
            #if DEBUG
            print("❌ requestUploadSlot Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }

    public func uploadToStorage(bucket: String, path: String, data: Data, contentType: String, upsert: Bool) async throws {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/storage/v1/object/\(bucket)/\(path)")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue(contentType, forHTTPHeaderField: "Content-Type")
        if upsert {
            request.setValue("true", forHTTPHeaderField: "x-upsert")
        }
        request.httpBody = data

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ uploadToStorage Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
    }

    public func createPhotographerMedia(_ req: CreatePhotographerMediaRequest) async throws -> String {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/rest/v1/rpc/create_photographer_media")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        var body: [String: Any] = [
            "p_media_type": req.mediaType.rawValue,
            "p_original_path": req.originalPath,
            "p_reservation_id": req.reservationId as Any,
            "p_session_id": req.sessionId,
            "p_captured_at": req.capturedAt,
            "p_capture_timezone": req.captureTimezone,
        ]
        
        if let resizePreviewPath = req.resizePreviewPath {
            body["p_resize_preview_path"] = resizePreviewPath
        }
        
        if let price = req.singlePhotoPriceCents {
            body["p_single_photo_price_cents"] = price
        }
        if let currency = req.currency {
            body["p_currency"] = currency
        }
        if let tiers = req.bundleTiers {
            body["p_bundle_tiers"] = tiers.map { [
                "quantity": $0.quantity,
                "price_cents": $0.priceCents
            ] }
        }
        
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ createPhotographerMedia Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }

        // RPC returns the new row id (either a bare JSON string or a JSON object).
        if let str = try? JSONDecoder().decode(String.self, from: data) {
            return str
        }
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let id = obj["id"] as? String {
            return id
        }
        // Fallback: return raw body as string if it looks like a plain UUID.
        if let raw = String(data: data, encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "\"")),
           !raw.isEmpty {
            return raw
        }
        throw AppError.decodingFailed
    }



    public func createSession(surfSpotId: String, singlePhotoPriceCents: Int, surfDate: String, timeFrom: String?, timeTo: String?) async throws -> String {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/rest/v1/photographer_sessions")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/vnd.pgrst.object+json", forHTTPHeaderField: "Accept")
        request.setValue("return=representation", forHTTPHeaderField: "Prefer")

        var body: [String: Any] = [
            "surf_spot_id": surfSpotId,
            "single_photo_price_cents": singlePhotoPriceCents,
            "surf_date": surfDate
        ]
        if let timeFrom = timeFrom {
            body["time_from"] = timeFrom
        }
        if let timeTo = timeTo {
            body["time_to"] = timeTo
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ createSession Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }

        do {
            let sessionDTO = try decoder.decode(PhotographerSessionDTO.self, from: data)
            return sessionDTO.id
        } catch {
            #if DEBUG
            print("❌ createSession Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }

    // MARK: - Fetch

    public func fetchRecentSessions(days: Int) async throws -> [RecentSessionDTO] {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/rest/v1/rpc/my_recent_photographer_sessions")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        
        let body: [String: Any] = ["days": days]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ fetchRecentSessions Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        
        do {
            return try decoder.decode([RecentSessionDTO].self, from: data)
        } catch {
            #if DEBUG
            print("❌ fetchRecentSessions Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }

    public func fetchUserMedia(userId: String) async throws -> [PhotographerMediaItem] {
        let token = await tokenProvider() ?? ""
        #if DEBUG
        print("🔑 fetchUserMedia Access Token: \(token)")
        #endif
        var components = URLComponents(string: "\(baseURL)/rest/v1/rpc/my_uploaded_media")!
        // The RPC returns only the current user's media.
        // We filter for photos and videos and maintain newest-first ordering.
        components.queryItems = [
            URLQueryItem(name: "media_type", value: "in.(photo,video)"),
            URLQueryItem(name: "order", value: "created_at.desc"),
        ]
        var request = URLRequest(url: components.url!)
        request.httpMethod = "GET"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ fetchUserMedia Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        #if DEBUG
        if let jsonString = String(data: data, encoding: .utf8) {
            print("✅ fetchUserMedia Response: \(jsonString)")
        }
        #endif
        do {
            let dtos = try decoder.decode([PhotographerMediaDTO].self, from: data)
            return dtos.map { $0.toDomain() }
        } catch is DecodingError {
            throw AppError.decodingFailed
        }
    }

    // MARK: - Update pricing
    public func updateSessionPricing(ids: [String], request req: UpdateSessionPricingRequest) async throws {
        guard !ids.isEmpty else { return }
        let token = await tokenProvider() ?? ""
        var components = URLComponents(string: "\(baseURL)/rest/v1/photographer_media")!
        // Supabase `in.(a,b,c)` filter — PostgREST accepts a comma-separated list.
        let csv = ids.joined(separator: ",")
        components.queryItems = [
            URLQueryItem(name: "id", value: "in.(\(csv))")
        ]
        var request = URLRequest(url: components.url!)
        request.httpMethod = "PATCH"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("return=minimal", forHTTPHeaderField: "Prefer")

        let body: [String: Any] = [
            "single_photo_price_cents": req.singlePhotoPriceCents,
            "currency": req.currency,
            "bundle_tiers": req.bundleTiers.map { [
                "quantity": $0.quantity,
                "price_cents": $0.priceCents
            ] }
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ updateSessionPricing Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
    }

    public func updateCustomPrice(id: String, customPriceCents: Int?) async throws {
        let token = await tokenProvider() ?? ""

        if let price = customPriceCents {
            let url = URL(string: "\(baseURL)/rest/v1/rpc/update_media_price")!
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.setValue(apiKey, forHTTPHeaderField: "apikey")
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")

            let body: [String: Any] = [
                "p_media_id": id,
                "p_price_cents": price
            ]
            request.httpBody = try JSONSerialization.data(withJSONObject: body)

            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse,
                  (200..<300).contains(http.statusCode) else {
                let code = (response as? HTTPURLResponse)?.statusCode ?? -1
                #if DEBUG
                if let errorMsg = String(data: data, encoding: .utf8) {
                    print("❌ updateMediaPrice Error [\(code)]: \(errorMsg)")
                }
                #endif
                throw AppError.serverError(code)
            }
            #if DEBUG
            if let jsonString = String(data: data, encoding: .utf8) {
                print("✅ updateMediaPrice Response: \(jsonString)")
            }
            #endif
        } else {
            // Clear the custom price override via direct PATCH.
            var components = URLComponents(string: "\(baseURL)/rest/v1/photographer_media")!
            components.queryItems = [URLQueryItem(name: "id", value: "eq.\(id)")]
            var request = URLRequest(url: components.url!)
            request.httpMethod = "PATCH"
            request.setValue(apiKey, forHTTPHeaderField: "apikey")
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.setValue("return=minimal", forHTTPHeaderField: "Prefer")

            let body: [String: Any] = ["custom_price_cents": NSNull()]
            request.httpBody = try JSONSerialization.data(withJSONObject: body)

            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse,
                  (200..<300).contains(http.statusCode) else {
                let code = (response as? HTTPURLResponse)?.statusCode ?? -1
                #if DEBUG
                if let errorMsg = String(data: data, encoding: .utf8) {
                    print("❌ updateCustomPrice (clear) Error [\(code)]: \(errorMsg)")
                }
                #endif
                throw AppError.serverError(code)
            }
        }
    }

    // MARK: - Delete

    public func deleteMedia(ids: [String]) async throws {
        guard !ids.isEmpty else { return }
        let token = await tokenProvider() ?? ""
        var components = URLComponents(string: "\(baseURL)/rest/v1/photographer_media")!
        let csv = ids.joined(separator: ",")
        components.queryItems = [
            URLQueryItem(name: "id", value: "in.(\(csv))")
        ]
        var request = URLRequest(url: components.url!)
        request.httpMethod = "DELETE"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("return=minimal", forHTTPHeaderField: "Prefer")

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ deleteMedia Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
    }

    public func deleteStorageObject(bucket: String, path: String) async throws {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/storage/v1/object/\(bucket)/\(path)")!
        var request = URLRequest(url: url)
        request.httpMethod = "DELETE"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ deleteStorageObject Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
    }

    // MARK: - Signed URL

    public func createSignedURL(path: String, bucket: String = "content-originals", expiresInSeconds: Int) async throws -> URL {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/storage/v1/object/sign/\(bucket)/\(path)")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let body: [String: Any] = ["expiresIn": expiresInSeconds]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ createSignedURL Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        // Supabase returns { "signedURL": "/object/sign/..." } — we prepend the base.
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let relative = obj["signedURL"] as? String ?? obj["signedUrl"] as? String {
            if relative.hasPrefix("http") {
                if let url = URL(string: relative) { return url }
            }
            let cleaned = relative.hasPrefix("/") ? relative : "/" + relative
            if let url = URL(string: "\(baseURL)/storage/v1\(cleaned)") {
                return url
            }
        }
        throw AppError.decodingFailed
    }

    public func fetchDashboardStats() async throws -> DashboardStatsDTO {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/rest/v1/rpc/photographer_dashboard_stats")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ fetchDashboardStats Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        
        do {
            return try decoder.decode(DashboardStatsDTO.self, from: data)
        } catch {
            #if DEBUG
            print("❌ fetchDashboardStats Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }

    public func generatePreview(mediaId: String) async throws -> GeneratePreviewResponse {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/functions/v1/generate-preview")!
        
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
        let body: [String: Any] = [
            "media_id": mediaId
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ generatePreview Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        
        do {
            return try decoder.decode(GeneratePreviewResponse.self, from: data)
        } catch {
            #if DEBUG
            print("❌ generatePreview Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }
    public func generatePreviewVideo(mediaId: String) async throws -> GeneratePreviewResponse {
        let token = await tokenProvider() ?? ""
        let url = URL(string: "\(baseURL)/functions/v1/generate-preview-video")!
        
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(apiKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
        let body: [String: Any] = [
            "media_id": mediaId
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? -1
            #if DEBUG
            if let errorMsg = String(data: data, encoding: .utf8) {
                print("❌ generatePreviewVideo Error [\(code)]: \(errorMsg)")
            }
            #endif
            throw AppError.serverError(code)
        }
        
        do {
            return try decoder.decode(GeneratePreviewResponse.self, from: data)
        } catch {
            #if DEBUG
            print("❌ generatePreviewVideo Decoding Error: \(error)")
            #endif
            throw AppError.decodingFailed
        }
    }

}

private extension String {
    var utf8Data: Data { Data(utf8) }
}
