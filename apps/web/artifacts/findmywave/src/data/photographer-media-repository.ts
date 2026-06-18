import {
  createSession as apiCreateSession,
  deleteSession as apiDeleteSession,
  uploadSession as apiUploadSession,
} from "@workspace/api-client-react";
import type {
  PhotographerSessionRequest,
  PhotographerSessionResponse,
} from "@workspace/api-client-react";
import type { UploadMediaItem, UploadMetadata } from "../domain/models/upload-media";

export interface PhotographerMediaRepository {
  createSession(body: PhotographerSessionRequest): Promise<PhotographerSessionResponse>;
  deleteSession(sessionId: string): Promise<void>;
  uploadSession(item: UploadMediaItem, userId: string, metadata: UploadMetadata): Promise<string>;
}

export class SupabasePhotographerMediaRepository implements PhotographerMediaRepository {
  createSession(body: PhotographerSessionRequest): Promise<PhotographerSessionResponse> {
    return apiCreateSession(body);
  }

  deleteSession(sessionId: string): Promise<void> {
    return apiDeleteSession(sessionId);
  }

  uploadSession(item: UploadMediaItem, userId: string, metadata: UploadMetadata): Promise<string> {
    return apiUploadSession(item, userId, metadata);
  }
}
