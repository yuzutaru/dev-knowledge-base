import XCTest
@testable import FeatureDashboard
import Core

final class PhotographerMediaRepoImplTests: XCTestCase {
    
    private var sut: PhotographerMediaRepoImpl!
    private var session: URLSession!
    
    override func setUp() {
        super.setUp()
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [MockURLProtocol.self]
        session = URLSession(configuration: config)
        
        sut = PhotographerMediaRepoImpl(
            baseURL: "https://test.supabase.co",
            apiKey: "test-api-key",
            tokenProvider: { "test-token" },
            session: session
        )
    }
    
    override func tearDown() {
        sut = nil
        session = nil
        MockURLProtocol.requestHandler = nil
        super.tearDown()
    }
    
    func test_fetchUserMedia_constructsCorrectURLAndDecodesResponse() async throws {
        // Given
        let userId = "user-123"
        
        MockURLProtocol.requestHandler = { request in
            let absoluteURL = request.url?.absoluteString ?? ""
            XCTAssertEqual(request.url?.host, "test.supabase.co")
            XCTAssertTrue(absoluteURL.contains("my_uploaded_media"))
            XCTAssertTrue(absoluteURL.contains("media_type"))
            XCTAssertTrue(absoluteURL.contains("eq.photo"))
            XCTAssertTrue(absoluteURL.contains("order"))
            XCTAssertTrue(absoluteURL.contains("created_at.desc"))
            XCTAssertEqual(request.httpMethod, "GET")
            XCTAssertEqual(request.value(forHTTPHeaderField: "apikey"), "test-api-key")
            
            let response = HTTPURLResponse(
                url: request.url!,
                statusCode: 200,
                httpVersion: nil,
                headerFields: nil
            )!
            let responseData = """
            [
                {
                    "id": "1",
                    "photographer_id": "\(userId)",
                    "session_id": "session-1",
                    "media_type": "photo",
                    "original_path": "path/1.jpg",
                    "preview_image_path": "preview/1.jpg",
                    "size_bytes": 1024,
                    "width": 800,
                    "height": 600,
                    "mime_type": "image/jpeg",
                    "captured_at": "2023-01-01T12:00:00Z",
                    "created_at": "2023-01-01T12:00:00Z"
                }
            ]
            """.data(using: .utf8)!
            return (response, responseData)
        }
        
        // When
        do {
            let items = try await sut.fetchUserMedia(userId: userId)
            // Then
            XCTAssertEqual(items.count, 1)
            XCTAssertEqual(items.first?.id, "1")
        } catch {
            XCTFail("fetchUserMedia failed with error: \(error)")
        }
    }

    func test_createSession_constructsCorrectURLAndBody() async throws {
        // Given
        let expectedURLString = "https://test.supabase.co/rest/v1/photographer_sessions"
        let expectedBody: [String: Any] = [
            "surf_spot_id": "spot-123",
            "single_photo_price_cents": 1500
        ]
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Prefer"), "return=representation")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Accept"), "application/vnd.pgrst.object+json")
            
            let bodyData = self.readBody(request)

            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertEqual(body["surf_spot_id"] as? String, expectedBody["surf_spot_id"] as? String)
            XCTAssertEqual(body["single_photo_price_cents"] as? Int, expectedBody["single_photo_price_cents"] as? Int)
            
            let response = HTTPURLResponse(
                url: request.url!,
                statusCode: 201,
                httpVersion: nil,
                headerFields: nil
            )!
            let responseData = """
            {
                "id": "session-uuid",
                "surf_spot_id": "spot-123",
                "single_photo_price_cents": 1500
            }
            """.data(using: .utf8)!
            return (response, responseData)
        }
        
        // When
        let sessionId = try await sut.createSession(surfSpotId: "spot-123", singlePhotoPriceCents: 1500, surfDate: "2026-05-22", timeFrom: nil, timeTo: nil)
        
        // Then
        XCTAssertEqual(sessionId, "session-uuid")
    }

    func test_requestUploadSlot_constructsCorrectURLAndBody() async throws {
        // Given
        let expectedURLString = "https://test.supabase.co/functions/v1/photographer-upload-slot"
        let path = "test/path.jpg"
        let size = 1024
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            
            let bodyData = self.readBody(request)
            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertEqual(body["original_path"] as? String, path)
            XCTAssertEqual(body["size_bytes"] as? Int, size)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            let responseData = """
            {
                "reservation_id": "res-123",
                "original_path": "\(path)",
                "upload_token": "token-abc",
                "reservation_expires_at": "2026-05-04T12:00:00Z",
                "quota_bytes": 10000,
                "used_bytes": 500,
                "remaining_bytes": 9500
            }
            """.data(using: .utf8)!
            return (response, responseData)
        }
        
        // When
        let response = try await sut.requestUploadSlot(originalPath: path, sizeBytes: size)
        
        // Then
        XCTAssertEqual(response.reservationId, "res-123")
        XCTAssertEqual(response.uploadToken, "token-abc")
    }

    func test_uploadToStorage_constructsCorrectURLAndBody() async throws {
        // Given
        let filename = "test.jpg"
        let expectedURLString = "https://test.supabase.co/storage/v1/object/content-originals/\(filename)"
        let testData = "test-data".data(using: .utf8)!
        let contentType = "image/jpeg"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), contentType)
            XCTAssertNil(request.value(forHTTPHeaderField: "x-upsert"))
            XCTAssertEqual(self.readBody(request), testData)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.uploadToStorage(bucket: "content-originals", path: filename, data: testData, contentType: contentType, upsert: false)
    }

    func test_uploadToStorage_withUpsert_constructsCorrectHeaders() async throws {
        // Given
        let filename = "test-preview.jpg"
        let expectedURLString = "https://test.supabase.co/storage/v1/object/content-previews/\(filename)"
        let testData = "test-data".data(using: .utf8)!
        let contentType = "image/jpeg"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), contentType)
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-upsert"), "true")
            XCTAssertEqual(self.readBody(request), testData)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.uploadToStorage(bucket: "content-previews", path: filename, data: testData, contentType: contentType, upsert: true)
    }

    func test_createPhotographerMedia_constructsCorrectURLAndBody() async throws {
        // Given
        let expectedURLString = "https://test.supabase.co/rest/v1/rpc/create_photographer_media"
        let req = CreatePhotographerMediaRequest(
            mediaType: .photo,
            originalPath: "path/to.jpg",
            sessionId: "session-123",
            singlePhotoPriceCents: 1500,
            currency: "USD",
            bundleTiers: [],
            reservationId: "res-123",
            capturedAt: "2026-05-04T12:00:00Z",
            captureTimezone: "UTC"
        )
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            
            let bodyData = self.readBody(request)
            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertEqual(body["p_media_type"] as? String, req.mediaType.rawValue)
            XCTAssertEqual(body["p_session_id"] as? String, req.sessionId)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, "\"media-uuid\"".data(using: .utf8)!)
        }
        
        // When
        let mediaId = try await sut.createPhotographerMedia(req)
        
        // Then
        XCTAssertEqual(mediaId, "media-uuid")
    }

    func test_generatePreview_constructsCorrectURLAndDecodesResponse() async throws {
        // Given
        let expectedURLString = "https://test.supabase.co/functions/v1/generate-preview"
        let mediaId = "media-123"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            let responseData = """
            {
                "preview_path": "preview.jpg",
                "public_url": "https://example.com/preview.jpg",
                "face_count": 2,
                "bytes": 2048
            }
            """.data(using: .utf8)!
            return (response, responseData)
        }
        
        // When
        let response = try await sut.generatePreview(mediaId: mediaId)
        
        // Then
        XCTAssertEqual(response.previewPath, "preview.jpg")
        XCTAssertEqual(response.faceCount, 2)
        XCTAssertEqual(response.bytes, 2048)
    }

    func test_updateSessionPricing_constructsCorrectURL() async throws {
        // Given
        let ids = ["id-1", "id-2"]
        let updateReq = UpdateSessionPricingRequest(
            singlePhotoPriceCents: 1500,
            currency: "USD",
            bundleTiers: []
        )
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.host, "test.supabase.co")
            XCTAssertEqual(request.url?.path, "/rest/v1/photographer_media")
            XCTAssertEqual(request.httpMethod, "PATCH")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Prefer"), "return=minimal")
            
            let bodyData = self.readBody(request)
            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertEqual(body["single_photo_price_cents"] as? Int, 1500)
            XCTAssertEqual(body["currency"] as? String, "USD")
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 204, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.updateSessionPricing(ids: ids, request: updateReq)
    }

    func test_updateCustomPrice_set_constructsCorrectURL() async throws {
        // Given
        let expectedURLString = "https://test.supabase.co/rest/v1/rpc/update_media_price"
        let mediaId = "media-123"
        let price = 500
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            
            let bodyData = self.readBody(request)
            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertEqual(body["p_media_id"] as? String, mediaId)
            XCTAssertEqual(body["p_price_cents"] as? Int, price)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.updateCustomPrice(id: mediaId, customPriceCents: price)
    }

    func test_updateCustomPrice_clear_constructsCorrectURL() async throws {
        // Given
        let mediaId = "media-123"
        let expectedURLString = "https://test.supabase.co/rest/v1/photographer_media?id=eq.\(mediaId)"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "PATCH")
            
            let bodyData = self.readBody(request)
            let body = try! JSONSerialization.jsonObject(with: bodyData) as! [String: Any]
            XCTAssertTrue(body["custom_price_cents"] is NSNull)
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 204, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.updateCustomPrice(id: mediaId, customPriceCents: nil)
    }

    func test_deleteMedia_constructsCorrectURL() async throws {
        // Given
        let ids = ["id-1", "id-2"]
        
        MockURLProtocol.requestHandler = { request in
            let absoluteURL = request.url?.absoluteString ?? ""
            XCTAssertEqual(request.url?.host, "test.supabase.co")
            XCTAssertEqual(request.url?.path, "/rest/v1/photographer_media")
            XCTAssertTrue(absoluteURL.contains("id=in.") && absoluteURL.contains("id-1") && absoluteURL.contains("id-2"))
            XCTAssertEqual(request.httpMethod, "DELETE")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Prefer"), "return=minimal")
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 204, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.deleteMedia(ids: ids)
    }

    func test_deleteStorageObject_constructsCorrectURL() async throws {
        // Given
        let filename = "test.jpg"
        let expectedURLString = "https://test.supabase.co/storage/v1/object/content-originals/\(filename)"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "DELETE")
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When
        try await sut.deleteStorageObject(bucket: "content-originals", path: filename)
    }

    func test_createSignedURL_constructsCorrectURLAndDecodesResponse() async throws {
        // Given
        let path = "test.jpg"
        let bucket = "content-previews"
        let expectedURLString = "https://test.supabase.co/storage/v1/object/sign/\(bucket)/\(path)"
        
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.absoluteString, expectedURLString)
            XCTAssertEqual(request.httpMethod, "POST")
            
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            let responseData = """
            {
                "signedURL": "/object/sign/test-path?token=abc"
            }
            """.data(using: .utf8)!
            return (response, responseData)
        }
        
        // When
        let url = try await sut.createSignedURL(path: path, bucket: bucket, expiresInSeconds: 60)
        
        // Then
        XCTAssertEqual(url.absoluteString, "https://test.supabase.co/storage/v1/object/sign/test-path?token=abc")
    }

    func test_requestUploadSlot_serverError_throwsAppError() async throws {
        // Given
        MockURLProtocol.requestHandler = { request in
            let response = HTTPURLResponse(url: request.url!, statusCode: 500, httpVersion: nil, headerFields: nil)!
            return (response, Data())
        }
        
        // When/Then
        do {
            _ = try await sut.requestUploadSlot(originalPath: "test.jpg", sizeBytes: 1024)
            XCTFail("Expected error to be thrown")
        } catch let AppError.serverError(code) {
            XCTAssertEqual(code, 500)
        } catch {
            XCTFail("Expected AppError.serverError, got \(error)")
        }
    }

    func test_generatePreview_decodingFailure_throwsDecodingFailed() async throws {
        // Given
        MockURLProtocol.requestHandler = { request in
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, "invalid-json".data(using: .utf8)!)
        }
        
        // When/Then
        do {
            _ = try await sut.generatePreview(mediaId: "media-123")
            XCTFail("Expected error to be thrown")
        } catch AppError.decodingFailed {
            // Success
        } catch {
            XCTFail("Expected AppError.decodingFailed, got \(error)")
        }
    }

    private func readBody(_ request: URLRequest) -> Data {
        if let httpBody = request.httpBody {
            return httpBody
        } else if let stream = request.httpBodyStream {
            stream.open()
            var data = Data()
            let bufferSize = 1024
            let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
            while stream.hasBytesAvailable {
                let read = stream.read(buffer, maxLength: bufferSize)
                if read > 0 {
                    data.append(buffer, count: read)
                } else if read < 0 {
                    break
                }
            }
            buffer.deallocate()
            stream.close()
            return data
        }
        return Data()
    }
}

// MARK: - MockURLProtocol

private final class MockURLProtocol: URLProtocol {
    static var requestHandler: ((URLRequest) throws -> (HTTPURLResponse, Data))?

    override class func canInit(with request: URLRequest) -> Bool {
        return true
    }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest {
        return request
    }

    override func startLoading() {
        guard let handler = MockURLProtocol.requestHandler else {
            fatalError("Handler is unavailable.")
        }
        
        do {
            let (response, data) = try handler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}
}
