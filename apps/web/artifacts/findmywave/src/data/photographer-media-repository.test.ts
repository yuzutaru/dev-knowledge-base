import { describe, it, expect, vi, beforeEach } from "vitest";
import { SupabasePhotographerMediaRepository } from "./photographer-media-repository";

vi.mock("@workspace/api-client-react", () => ({
  createSession: vi.fn(),
  uploadSession: vi.fn(),
}));

import {
  createSession as apiCreateSession,
  uploadSession as apiUploadSession,
} from "@workspace/api-client-react";

describe("SupabasePhotographerMediaRepository", () => {
  let repository: SupabasePhotographerMediaRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new SupabasePhotographerMediaRepository();
  });

  describe("createSession", () => {
    it("delegates to apiCreateSession with the provided body", async () => {
      const body = { surf_spot_id: "spot-001", single_photo_price_cents: 1500 };
      const expected = {
        id: "session-id",
        photographer_id: "photographer-1",
        surf_spot_id: "spot-001",
        single_photo_price_cents: 1500,
        created_at: "2026-05-09T00:00:00Z",
      };
      vi.mocked(apiCreateSession).mockResolvedValue(expected);

      const result = await repository.createSession(body);

      expect(apiCreateSession).toHaveBeenCalledWith(body);
      expect(result).toEqual(expected);
    });

    it("propagates errors from apiCreateSession", async () => {
      const body = { surf_spot_id: "spot-001", single_photo_price_cents: 1500 };
      const error = new Error("Network error");
      vi.mocked(apiCreateSession).mockRejectedValue(error);

      await expect(repository.createSession(body)).rejects.toThrow("Network error");
    });
  });

  describe("uploadSession", () => {
    const item = {
      data: new Blob(["content"], { type: "image/jpeg" }),
      fileExtension: "jpg",
      contentType: "image/jpeg",
      mediaType: "photo" as const,
    };
    const userId = "user-456";
    const metadata = {
      sessionId: "session-123",
      currency: "USD",
      bundleTiers: null,
      capturedAt: "2026-05-09T08:00:00Z",
      captureTimezone: "Asia/Makassar",
    };

    it("delegates to apiUploadSession with item, userId, and metadata", async () => {
      const expectedMediaId = "media-abc";
      vi.mocked(apiUploadSession).mockResolvedValue(expectedMediaId);

      const result = await repository.uploadSession(item, userId, metadata);

      expect(apiUploadSession).toHaveBeenCalledWith(item, userId, metadata);
      expect(result).toBe(expectedMediaId);
    });

    it("propagates errors from apiUploadSession", async () => {
      const error = new Error("Upload failed");
      vi.mocked(apiUploadSession).mockRejectedValue(error);

      await expect(repository.uploadSession(item, userId, metadata)).rejects.toThrow("Upload failed");
    });
  });
});
