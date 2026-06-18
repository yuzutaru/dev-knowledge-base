import type { PhotographerMediaRepository } from "../../data/photographer-media-repository";
import type { UploadMediaItem, UploadMetadata } from "../models/upload-media";

export type UploadItemResult =
  | { success: true; id: string }
  | { success: false; error: Error };

export class UploadPhotographerMediaUseCase {
  constructor(private readonly repository: PhotographerMediaRepository) {}

  async execute(
    items: UploadMediaItem[],
    userId: string,
    metadata: UploadMetadata,
  ): Promise<UploadItemResult[]> {
    const results: UploadItemResult[] = [];
    for (const item of items) {
      try {
        const id = await this.repository.uploadSession(item, userId, metadata);
        results.push({ success: true, id });
      } catch (error) {
        results.push({
          success: false,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }
    return results;
  }
}
