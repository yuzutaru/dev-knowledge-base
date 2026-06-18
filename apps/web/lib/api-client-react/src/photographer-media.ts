import { customFetch } from "./custom-fetch";
import { photographerUploadSlot, generatePreview } from "./generated/api";
import type { UploadSlotRequest, UploadSlotResponse } from "./generated/api.schemas";
import type {
  CreatePhotographerMediaRequest,
  PhotographerMediaDto,
  PhotographerSessionRequest,
  PhotographerSessionResponse,
  UploadMediaItem,
  UploadMetadata,
} from "./photographer-media.schemas";
import { withRetry } from "./retry";
import { processImage } from "./image-processor";
import { extractThumbnail, watermarkVideo } from "./video-processor";

export async function generatePreviewVideo(body: { media_id: string }): Promise<unknown> {
  return customFetch<unknown>(
    (import.meta as any).env?.VITE_SUPABASE_URL + "/functions/v1/generate-preview-video",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL as string;

function restUrl(path: string): string {
  return `${supabaseUrl}/rest/v1/${path}`;
}

function storageUrl(path: string): string {
  return `${supabaseUrl}/storage/v1/object/${path}`;
}

export async function myUploadedMedia(): Promise<PhotographerMediaDto[]> {
  return customFetch<PhotographerMediaDto[]>(restUrl("rpc/my_uploaded_media"), {
    method: "POST",
  });
}

export async function createSession(
  body: PhotographerSessionRequest,
): Promise<PhotographerSessionResponse> {
  return customFetch<PhotographerSessionResponse>(
    restUrl("photographer_sessions"),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/vnd.pgrst.object+json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
    },
  );
}

export async function requestUploadSlot(
  body: UploadSlotRequest,
): Promise<UploadSlotResponse> {
  return photographerUploadSlot(body);
}

export async function uploadOriginalContent(
  path: string,
  file: Blob,
  contentType: string,
): Promise<void> {
  await customFetch<void>(storageUrl(`content-originals/${path}`), {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: file,
    responseType: "auto",
  });
}

export async function createPhotographerMedia(
  body: CreatePhotographerMediaRequest,
): Promise<unknown> {
  return customFetch<unknown>(restUrl("rpc/create_photographer_media"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteStorageObject(
  bucket: string,
  path: string,
): Promise<void> {
  await customFetch<void>(storageUrl(`${bucket}/${path}`), {
    method: "DELETE",
  });
}

export async function deleteMediaRow(mediaId: string): Promise<void> {
  await customFetch<void>(restUrl(`photographer_media?id=eq.${mediaId}`), {
    method: "DELETE",
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await customFetch<void>(restUrl(`photographer_sessions?id=eq.${sessionId}`), {
    method: "DELETE",
  });
}

export async function uploadSession(
  item: UploadMediaItem,
  userId: string,
  metadata: UploadMetadata,
): Promise<string> {
  const fileId = crypto.randomUUID();
  const path = `${userId}/${fileId}.${item.fileExtension}`;

  const slot = await withRetry(() =>
    requestUploadSlot({ original_path: path, size_bytes: item.data.size }),
  );

  let originalUploaded = false;
  let previewsUploaded = false;
  let mediaId: string | null = null;

  try {
    // 1. Upload original content directly without client-side watermarking/resizing
    await withRetry(() =>
      uploadOriginalContent(slot.original_path!, item.data, item.contentType),
    );
    originalUploaded = true;

    // 2. Create photographer media row immediately
    console.log("📤 createPhotographerMedia payload original_path:", slot.original_path!);
    const rawMediaResult = await withRetry(() =>
      createPhotographerMedia({
        p_media_type: item.mediaType,
        p_original_path: slot.original_path!,
        p_reservation_id: slot.reservation_id,
        p_session_id: metadata.sessionId,
        p_captured_at: metadata.capturedAt,
        p_capture_timezone: metadata.captureTimezone,
        p_currency: metadata.currency ?? undefined,
        p_bundle_tiers: metadata.bundleTiers ?? undefined,
      }),
    );
    console.log("📤 createPhotographerMedia raw result:", JSON.stringify(rawMediaResult));

    // Extract mediaId: RPC may return a plain string, a quoted string, or an object
    if (typeof rawMediaResult === "string") {
      mediaId = rawMediaResult.replace(/^"|"$/g, "");
    } else if (rawMediaResult && typeof rawMediaResult === "object") {
      mediaId = (rawMediaResult as Record<string, unknown>).id as string
        ?? (rawMediaResult as Record<string, unknown>).media_id as string
        ?? JSON.stringify(rawMediaResult);
    } else {
      mediaId = String(rawMediaResult);
    }
    console.log("📤 extracted mediaId:", mediaId);

    if (!mediaId || mediaId === "null" || mediaId === "undefined") {
      throw new Error(`createPhotographerMedia returned invalid media ID: ${JSON.stringify(rawMediaResult)}`);
    }

    // 3. Process image frontend (resizes, watermarks)
    if (item.mediaType === "photo") {
      try {
        const watermarkedBlob = await processImage(item.data, metadata.photographerName ?? "");
        const previewPath = `${userId}/${mediaId}-preview.jpg`;
        
        // 4. Upload watermarked image to content-previews
        await withRetry(() => customFetch<void>(
          storageUrl(`content-previews/${previewPath}`),
          {
            method: "POST",
            headers: {
              "Content-Type": "image/jpeg",
              "x-upsert": "true",
            },
            body: watermarkedBlob,
            responseType: "auto",
          }
        ));
        previewsUploaded = true;

        // 5. Generate preview server-side (blurs faces)
        await withRetry(() => generatePreview({ media_id: mediaId! }));
      } catch (err) {
        console.error("Frontend processing or blur failed:", err);
        throw err;
      }
    } else if (item.mediaType === "video") {
      try {
        const text = metadata.photographerName ?? "";
        
        // Extract thumbnail and watermark it
        const thumbnailBlob = await extractThumbnail(item.data, text);
        const previewImagePath = `${userId}/${mediaId}-preview.jpg`;
        
        await withRetry(() => customFetch<void>(
          storageUrl(`content-previews/${previewImagePath}`),
          {
            method: "POST",
            headers: { "Content-Type": "image/jpeg", "x-upsert": "true" },
            body: thumbnailBlob,
            responseType: "auto",
          }
        ));

        // Watermark the full video
        const watermarkedVideoBlob = await watermarkVideo(item.data, text);
        const previewClipPath = `${userId}/${mediaId}-preview.mp4`;
        
        await withRetry(() => customFetch<void>(
          storageUrl(`content-previews/${previewClipPath}`),
          {
            method: "POST",
            headers: { "Content-Type": watermarkedVideoBlob.type || "video/mp4", "x-upsert": "true" },
            body: watermarkedVideoBlob,
            responseType: "auto",
          }
        ));
        previewsUploaded = true;

        // Generate server-side preview (blurs faces on thumbnail)
        await withRetry(() => generatePreviewVideo({ media_id: mediaId! }));
      } catch (err) {
        console.error("Frontend video processing or blur failed:", err);
        throw err;
      }
    }

    return mediaId;
  } catch (error) {
    console.error("Upload failed, starting rollback...", error);

    // Rollback DB row first if created
    if (mediaId !== null) {
      try {
        await deleteMediaRow(mediaId);
      } catch (dbErr) {
        console.error("Rollback failed to delete media row:", dbErr);
      }
    }

    // Rollback preview images
    if (previewsUploaded && mediaId !== null) {
      if (item.mediaType === "photo" || item.mediaType === "video") {
        try {
          await deleteStorageObject("content-previews", `${userId}/${mediaId}-preview.jpg`);
        } catch (err) {
          console.error("Rollback failed to delete preview image:", err);
        }
      }
      if (item.mediaType === "video") {
        try {
          await deleteStorageObject("content-previews", `${userId}/${mediaId}-preview.mp4`);
        } catch (err) {
          console.error("Rollback failed to delete preview video:", err);
        }
      }
    }

    // Rollback original file
    if (originalUploaded && slot.original_path) {
      try {
        await deleteStorageObject("content-originals", slot.original_path);
      } catch (origErr) {
        console.error("Rollback failed to delete original file:", origErr);
      }
    }

    throw error;
  }
}
