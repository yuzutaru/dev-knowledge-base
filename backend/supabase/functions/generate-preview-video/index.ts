import { createClient } from "npm:@supabase/supabase-js@2";
import {
  CompositeOperator,
  ImageMagick,
  initializeImageMagick,
  MagickFormat,
  MagickGeometry,
  Point,
} from "npm:@imagemagick/magick-wasm@0.0.30";
const wasmBytes = await Deno.readFile(
  new URL(
    "magick.wasm",
    import.meta.resolve("npm:@imagemagick/magick-wasm@0.0.30"),
  ),
);
await initializeImageMagick(wasmBytes);

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const visionApiKey = Deno.env.get("GOOGLE_VISION_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PREVIEWS_BUCKET = "content-previews";
const JPEG_QUALITY = 78;
const BBOX_PADDING_FACTOR = 0.2;
const BLUR_SIGMA_DIVISOR = 8;
const BLUR_SIGMA_MAX = 30;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}
if (!visionApiKey) {
  throw new Error("GOOGLE_VISION_API_KEY is required");
}

type GeneratePreviewRequest = { media_id?: string };

type Vertex = { x?: number; y?: number };
type FaceAnnotation = {
  boundingPoly?: { vertices?: Vertex[] };
  fdBoundingPoly?: { vertices?: Vertex[] };
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, Math.min(i + chunk, bytes.length)),
    );
  }
  return btoa(binary);
}

type BBox = { x: number; y: number; w: number; h: number };

function faceToBBox(
  face: FaceAnnotation,
  imgW: number,
  imgH: number,
): BBox | null {
  const verts = face.fdBoundingPoly?.vertices ?? face.boundingPoly?.vertices;
  if (!verts || verts.length === 0) return null;
  const xs = verts.map((v) => v.x ?? 0);
  const ys = verts.map((v) => v.y ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0 || h <= 0) return null;
  const pad = Math.round(Math.max(w, h) * BBOX_PADDING_FACTOR);
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const padW = Math.min(imgW - x, w + pad * 2);
  const padH = Math.min(imgH - y, h + pad * 2);
  if (padW <= 0 || padH <= 0) return null;
  return { x, y, w: padW, h: padH };
}

function applyFaceBlur(
  jpegBytes: Uint8Array,
  bboxes: BBox[],
): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    try {
      ImageMagick.read(jpegBytes, (main) => {
        for (const box of bboxes) {
          const sigma = Math.min(
            BLUR_SIGMA_MAX,
            Math.max(4, Math.round(Math.max(box.w, box.h) / BLUR_SIGMA_DIVISOR)),
          );
          ImageMagick.read(jpegBytes, (patch) => {
            patch.crop(new MagickGeometry(box.x, box.y, box.w, box.h));
            patch.resetPage();
            patch.gaussianBlur(0, sigma);
            main.composite(patch, CompositeOperator.Over, new Point(box.x, box.y));
          });
        }
        main.quality = JPEG_QUALITY;
        main.write(MagickFormat.Jpeg, (data) => {
          resolve(new Uint8Array(data));
        });
      });
    } catch (err) {
      reject(err);
    }
  });
}

function imageDimensions(
  jpegBytes: Uint8Array,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    try {
      ImageMagick.read(jpegBytes, (img) => {
        resolve({ width: img.width, height: img.height });
      });
    } catch (err) {
      reject(err);
    }
  });
}

async function detectFaces(jpegBytes: Uint8Array): Promise<FaceAnnotation[]> {
  const body = {
    requests: [{
      image: { content: bytesToBase64(jpegBytes) },
      features: [{ type: "FACE_DETECTION", maxResults: 50 }],
    }],
  };
  const res = await fetch(
    `https://vision.googleapis.com/v1/images:annotate?key=${visionApiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Vision API ${res.status}: ${text || res.statusText}`);
  }
  const json = await res.json() as {
    responses?: Array<{ faceAnnotations?: FaceAnnotation[]; error?: { message?: string } }>;
  };
  const r0 = json.responses?.[0];
  if (r0?.error?.message) {
    throw new Error(`Vision API error: ${r0.error.message}`);
  }
  return r0?.faceAnnotations ?? [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const token = parseBearerToken(req.headers.get("Authorization"));
  if (!token) {
    return jsonResponse({ error: "Missing Authorization bearer token" }, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse({ error: "Invalid access token" }, 401);
  }
  const user = userData.user;

  const { data: profile, error: profileError } = await admin
    .from("photographer_profiles")
    .select("id, full_name, user_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse(
      { error: `Failed to verify photographer role: ${profileError.message}` },
      500,
    );
  }
  if (!profile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }

  const body = (await req.json().catch(() => null)) as GeneratePreviewRequest | null;
  const mediaId = body?.media_id;
  if (!mediaId || !UUID_RE.test(mediaId)) {
    return jsonResponse({ error: "`media_id` (uuid) is required" }, 400);
  }

  const { data: media, error: mediaError } = await admin
    .from("photographer_media")
    .select("id, photographer_id, media_type, original_path, preview_image_path, preview_clip_path, preview_ready")
    .eq("id", mediaId)
    .maybeSingle();

  if (mediaError) {
    return jsonResponse(
      { error: `Failed to load media: ${mediaError.message}` },
      500,
    );
  }
  if (!media) {
    return jsonResponse({ error: "Media not found" }, 404);
  }
  if (media.photographer_id !== user.id) {
    return jsonResponse({ error: "Not the owner of this media" }, 403);
  }
  if (media.media_type !== "video") {
    return jsonResponse(
      { error: "generate-preview-video is video-only" },
      400,
    );
  }

  const previewImagePath = `${user.id}/${media.id}-preview.jpg`;
  const previewClipPath = `${user.id}/${media.id}-preview.mp4`;

  if (media.preview_ready && media.preview_image_path && media.preview_clip_path) {
    const { data: pub } = admin.storage
      .from(PREVIEWS_BUCKET)
      .getPublicUrl(media.preview_image_path);
    return jsonResponse({
      preview_image_path: media.preview_image_path,
      preview_clip_path: media.preview_clip_path,
      public_url: pub.publicUrl,
      already_ready: true,
    });
  }

  // 1. Download pre-watermarked thumbnail from storage
  const originalDl = await admin.storage
    .from(PREVIEWS_BUCKET)
    .download(previewImagePath);

  if (originalDl.error || !originalDl.data) {
    return jsonResponse(
      { error: `Failed to download thumbnail: ${originalDl.error?.message ?? "missing"}` },
      500,
    );
  }
  const originalBytes = new Uint8Array(await originalDl.data.arrayBuffer());

  // 2. Skip resize since frontend already resized it
  const resizedJpeg = originalBytes;

  // 3. Detect faces via Google Vision API
  let faces: FaceAnnotation[];
  try {
    faces = await detectFaces(resizedJpeg);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("Vision call failed:", err);
    return jsonResponse({ error: `Face detection failed: ${detail}` }, 502);
  }

  // 4. Blur faces on the resized image if any are found
  const { width, height } = await imageDimensions(resizedJpeg);
  const bboxes = faces
    .map((f) => faceToBBox(f, width, height))
    .filter((b): b is BBox => b !== null);

  let blurredBytes: Uint8Array;
  if (bboxes.length === 0) {
    blurredBytes = resizedJpeg;
  } else {
    try {
      blurredBytes = await applyFaceBlur(resizedJpeg, bboxes);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error("Face blur composite failed:", err);
      return jsonResponse({ error: `Face blur composite failed: ${detail}` }, 500);
    }
  }

  // 5. Upload final image to previews bucket
  const { error: uploadError } = await admin.storage
    .from(PREVIEWS_BUCKET)
    .upload(previewImagePath, blurredBytes, {
      contentType: "image/jpeg",
      upsert: true,
    });

  if (uploadError) {
    return jsonResponse(
      { error: `Failed to upload preview thumbnail: ${uploadError.message}` },
      500,
    );
  }

  // 6. Update photographer_media row
  const { error: updateError } = await admin
    .from("photographer_media")
    .update({ 
      preview_image_path: previewImagePath, 
      preview_clip_path: previewClipPath,
      preview_ready: true 
    })
    .eq("id", media.id);

  if (updateError) {
    return jsonResponse(
      { error: `Failed to update media row: ${updateError.message}` },
      500,
    );
  }

  const { data: pub } = admin.storage
    .from(PREVIEWS_BUCKET)
    .getPublicUrl(previewImagePath);

  return jsonResponse({
    preview_image_path: previewImagePath,
    preview_clip_path: previewClipPath,
    public_url: pub.publicUrl,
    face_count: bboxes.length,
    bytes: blurredBytes.byteLength,
  });
});
