export interface UploadMediaItem {
  data: Blob;
  fileExtension: string;
  contentType: string;
  mediaType: "photo" | "video";
}

export interface UploadMetadata {
  sessionId: string;
  timeFrom?: string;
  timeTo?: string;
  currency: string | null;
  bundleTiers: BundleTierRequest[] | null;
  capturedAt: string;
  captureTimezone: string;
  photographerName?: string;
}

export interface BundleTierDto {
  count: number;
  price_cents: number;
}

export interface BundleTierRequest {
  quantity: number;
  price_cents: number;
}

export interface PhotographerMediaDto {
  id: string;
  photographer_id: string;
  media_type: string;
  original_path?: string;
  preview_image_path?: string;
  preview_clip_path?: string;
  preview_ready: boolean;
  duration_ms?: number;
  captured_at?: string;
  capture_timezone?: string;
  ai_tags?: string;
  created_at?: string;
  size_bytes?: number;
  expires_at?: string;
  session_id?: string;
  price_cents?: number;
  surf_spot_id?: string;
  surf_date?: string;
  time_of_day?: string;
  single_photo_price_cents?: number;
  currency?: string;
  bundle_tiers?: BundleTierDto[];
  custom_price_cents?: number;
  spot_name?: string;
  spot_flag?: string;
}

export interface CreatePhotographerMediaRequest {
  p_media_type: string;
  p_original_path: string;
  p_reservation_id?: string;
  p_session_id: string;
  p_captured_at: string;
  p_capture_timezone: string;
  p_single_photo_price_cents?: number;
  p_currency?: string;
  p_bundle_tiers?: BundleTierRequest[];
}

export interface PhotographerSessionRequest {
  surf_spot_id: string;
  single_photo_price_cents: number;
  surf_date: string;
  time_from?: string;
  time_to?: string;
}

export interface PhotographerSessionResponse {
  id: string;
  photographer_id: string;
  surf_spot_id: string;
  single_photo_price_cents: number;
  created_at: string;
}
