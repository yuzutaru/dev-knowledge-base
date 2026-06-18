import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const visionApiKey = Deno.env.get("GOOGLE_VISION_API_KEY");

const PREVIEWS_BUCKET = "content-previews";
const MAX_RESULTS = 50;
// Minimum detection confidence to consider a face in a candidate photo
const MIN_CANDIDATE_CONFIDENCE = 0.5;
// Minimum similarity score to include in results
export const MIN_SIMILARITY_THRESHOLD = 0.30;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}
if (!visionApiKey) {
  throw new Error("GOOGLE_VISION_API_KEY is required");
}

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

// ── Types ─────────────────────────────────────────────────────────────

type LandmarkPoint = { x: number; y: number };
type FaceLandmarks = Record<string, LandmarkPoint>;
type FaceEntry = {
  bbox: { x: number; y: number; w: number; h: number };
  landmarks: FaceLandmarks;
  angles: { roll: number; pan: number; tilt: number };
  detection_confidence: number;
  landmarking_confidence: number;
  joy_likelihood: string;
  sorrow_likelihood: string;
};
type CachedFaceData = {
  faces: FaceEntry[];
  face_count: number;
  image_dimensions: { width: number; height: number } | null;
};

type VisionLandmark = {
  type?: string;
  position?: { x?: number; y?: number; z?: number };
};
type VisionFaceAnnotation = {
  boundingPoly?: { vertices?: Array<{ x?: number; y?: number }> };
  fdBoundingPoly?: { vertices?: Array<{ x?: number; y?: number }> };
  landmarks?: VisionLandmark[];
  rollAngle?: number;
  panAngle?: number;
  tiltAngle?: number;
  detectionConfidence?: number;
  landmarkingConfidence?: number;
};

// ── Face Geometry Comparison ──────────────────────────────────────────

function dist(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/**
 * Compute normalized face geometry ratios from landmarks.
 * All distances are normalized by inter-eye distance to be scale-invariant.
 */
function computeGeometryRatios(landmarks: FaceLandmarks): number[] | null {
  const leftEye = landmarks["left_eye"];
  const rightEye = landmarks["right_eye"];
  const noseTip = landmarks["nose_tip"];
  const mouthLeft = landmarks["mouth_left"];
  const mouthRight = landmarks["mouth_right"];
  const mouthCenter = landmarks["mouth_center"];

  if (!leftEye || !rightEye || !noseTip) return null;

  const interEyeDist = dist(leftEye, rightEye);
  if (interEyeDist < 1) return null; // too small, unreliable

  const ratios: number[] = [];

  // Eye midpoint
  const eyeMidpoint = {
    x: (leftEye.x + rightEye.x) / 2,
    y: (leftEye.y + rightEye.y) / 2,
  };

  // 1. Nose-to-eye-midpoint distance / inter-eye distance
  ratios.push(dist(noseTip, eyeMidpoint) / interEyeDist);

  // 2. Mouth width / inter-eye distance (if available)
  if (mouthLeft && mouthRight) {
    ratios.push(dist(mouthLeft, mouthRight) / interEyeDist);
  }

  // 3. Nose-to-mouth-center distance / inter-eye distance
  if (mouthCenter) {
    ratios.push(dist(noseTip, mouthCenter) / interEyeDist);
  }

  // 4. Left eye to nose / inter-eye distance
  ratios.push(dist(leftEye, noseTip) / interEyeDist);

  // 5. Right eye to nose / inter-eye distance
  ratios.push(dist(rightEye, noseTip) / interEyeDist);

  // 6. Face aspect ratio from bbox (if chin + forehead available)
  const chin = landmarks["chin_gnathion"];
  const forehead = landmarks["forehead_glabella"];
  if (chin && forehead) {
    const faceHeight = dist(chin, forehead);
    ratios.push(faceHeight / interEyeDist);
  }

  return ratios;
}

/**
 * Compare two sets of geometry ratios. Returns a similarity score [0, 1].
 */
export function compareGeometry(ratiosA: number[], ratiosB: number[]): number {
  const len = Math.min(ratiosA.length, ratiosB.length);
  if (len === 0) return 0;

  let totalDiff = 0;
  for (let i = 0; i < len; i++) {
    const diff = Math.abs(ratiosA[i] - ratiosB[i]);
    // Normalize diff: small diffs → high score, large diffs → low score
    // Using exponential decay: e^(-diff * k)
    totalDiff += Math.exp(-diff * 3);
  }

  return totalDiff / len;
}

/**
 * Compare face angles (roll, pan, tilt). Returns a similarity score [0, 1].
 * We're comparing the general orientation — not exact match.
 */
export function compareAngles(
  anglesA: { roll: number; pan: number; tilt: number },
  anglesB: { roll: number; pan: number; tilt: number },
): number {
  // Angle differences in degrees
  const rollDiff = Math.abs(anglesA.roll - anglesB.roll);
  const panDiff = Math.abs(anglesA.pan - anglesB.pan);
  const tiltDiff = Math.abs(anglesA.tilt - anglesB.tilt);

  // Weighted average of angle similarities (pan is less important for surfing photos)
  const rollSim = Math.exp(-rollDiff / 20);
  const panSim = Math.exp(-panDiff / 30);
  const tiltSim = Math.exp(-tiltDiff / 20);

  return (rollSim * 0.3 + panSim * 0.3 + tiltSim * 0.4);
}

/**
 * Compare AI assistance filters (hair, gender, clothing) for bonus scoring.
 */
export function compareFilters(
  searchFilters: { hair?: string; gender?: string; top_colour?: string; bottom_colour?: string; stance?: string; surfboard_type?: string },
  mediaAiTags: Record<string, string> | null,
): number {
  if (!mediaAiTags) return 0;

  let matchCount = 0;
  let filterCount = 0;

  const check = (filterVal: string | undefined | null, tagVal: string | undefined, isGender = false) => {
    if (!filterVal || filterVal === "" || filterVal === "Any") return;
    filterCount++;
    if (!tagVal) return;
    const fv = filterVal.toLowerCase();
    const tv = tagVal.toLowerCase();
    
    if (isGender) {
      const fIsMale = fv.includes("male") && !fv.includes("female");
      const fIsFemale = fv.includes("female");
      const tIsMale = tv.includes("male") && !tv.includes("female");
      const tIsFemale = tv.includes("female");

      if ((fIsMale && tIsFemale) || (fIsFemale && tIsMale)) {
        return; // Mismatch, no matchCount increment
      }
    }
    
    if (tv.includes(fv) || fv.includes(tv)) matchCount++;
  };

  check(searchFilters.gender, mediaAiTags.gender, true);
  check(searchFilters.hair, mediaAiTags.hair);
  check(searchFilters.top_colour, mediaAiTags.top_color);
  check(searchFilters.bottom_colour, mediaAiTags.bottom_color);
  check(searchFilters.stance, mediaAiTags.stance);
  check(searchFilters.surfboard_type, mediaAiTags.surfboard_type);

  return filterCount > 0 ? matchCount / filterCount : 0;
}

/**
 * Perform hard elimination on key filters (hair, gender).
 * Returns true if the candidate should be excluded.
 */
export function shouldExcludeByFilters(
  searchFilters: { hair?: string; gender?: string; top_colour?: string; bottom_colour?: string; stance?: string; surfboard_type?: string },
  mediaAiTags: Record<string, string> | null,
): boolean {
  if (!mediaAiTags) return false; // No tags → can't exclude, let it through

  const isExplicitMismatch = (filterVal: string | undefined | null, tagVal: string | undefined, isGender = false): boolean => {
    if (!filterVal || filterVal === "" || filterVal === "Any" || filterVal.toLowerCase().includes("default")) return false;
    if (!tagVal || tagVal.toLowerCase().includes("default") || tagVal.toLowerCase() === "not sure") return false;

    const fv = filterVal.toLowerCase();
    const tv = tagVal.toLowerCase();

    if (isGender) {
      const fIsMale = fv.includes("male") && !fv.includes("female");
      const fIsFemale = fv.includes("female");
      const tIsMale = tv.includes("male") && !tv.includes("female");
      const tIsFemale = tv.includes("female");

      if ((fIsMale && tIsFemale) || (fIsFemale && tIsMale)) {
        return true; // Explicit mismatch
      }
    }

    // Neither contains the other → mismatch
    return !(tv.includes(fv) || fv.includes(tv));
  };

  // Hard-exclude on hair and gender (high-confidence distinguishing features)
  if (isExplicitMismatch(searchFilters.hair, mediaAiTags.hair)) return true;
  if (isExplicitMismatch(searchFilters.gender, mediaAiTags.gender, true)) return true;

  return false;
}

/**
 * Compute an overall match score between a selfie face and a candidate face.
 */
export function computeMatchScore(
  selfieFace: FaceEntry,
  candidateFace: FaceEntry,
  searchFilters: Record<string, string | null>,
  mediaAiTags: Record<string, string> | null,
): number {
  const selfieRatios = computeGeometryRatios(selfieFace.landmarks);
  const candidateRatios = computeGeometryRatios(candidateFace.landmarks);

  let geometryScore = 0;
  if (selfieRatios && candidateRatios) {
    geometryScore = compareGeometry(selfieRatios, candidateRatios);
  }

  // Angle comparison (lower weight — surfing photos have varied angles)
  const angleScore = compareAngles(selfieFace.angles, candidateFace.angles);

  // Filter bonus
  const filterScore = compareFilters(searchFilters, mediaAiTags);

  // Detection confidence weight
  const confidenceWeight = candidateFace.detection_confidence;

  // Weighted combination:
  // - 50% face geometry (most important)
  // - 10% angle similarity
  // - 30% filter matches
  // - 10% detection confidence
  const score = (
    geometryScore * 0.50 +
    angleScore * 0.10 +
    filterScore * 0.30 +
    confidenceWeight * 0.10
  );

  return Math.min(1, Math.max(0, score));
}

// ── Vision API Face Detection ─────────────────────────────────────────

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

async function detectFacesFromBytes(imageBytes: Uint8Array): Promise<VisionFaceAnnotation[]> {
  const body = {
    requests: [{
      image: { content: bytesToBase64(imageBytes) },
      features: [{ type: "FACE_DETECTION", maxResults: 5 }],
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
  const json = await res.json();
  const r0 = json.responses?.[0];
  if (r0?.error?.message) {
    throw new Error(`Vision API error: ${r0.error.message}`);
  }
  return r0?.faceAnnotations ?? [];
}

function visionAnnotationToFaceEntry(face: VisionFaceAnnotation): FaceEntry {
  const verts = face.fdBoundingPoly?.vertices ?? face.boundingPoly?.vertices ?? [];
  const xs = verts.map((v) => v.x ?? 0);
  const ys = verts.map((v) => v.y ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  const landmarkMap: Record<string, LandmarkPoint> = {};
  for (const lm of face.landmarks ?? []) {
    if (lm.type && lm.position) {
      landmarkMap[lm.type.toLowerCase()] = {
        x: Math.round(lm.position.x ?? 0),
        y: Math.round(lm.position.y ?? 0),
      };
    }
  }

  return {
    bbox: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    landmarks: landmarkMap,
    angles: {
      roll: face.rollAngle ?? 0,
      pan: face.panAngle ?? 0,
      tilt: face.tiltAngle ?? 0,
    },
    detection_confidence: face.detectionConfidence ?? 0,
    landmarking_confidence: face.landmarkingConfidence ?? 0,
    joy_likelihood: "UNKNOWN",
    sorrow_likelihood: "UNKNOWN",
  };
}

// ── Main Handler ──────────────────────────────────────────────────────

if (import.meta.main) {
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // Authenticate the caller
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

  // Parse request body
  const body = await req.json().catch(() => null);
  const searchId = body?.search_id;
  if (!searchId || !UUID_RE.test(searchId)) {
    return jsonResponse({ error: "`search_id` (uuid) is required" }, 400);
  }

  // Fetch the search request
  const { data: searchReq, error: searchError } = await admin
    .from("search_requests")
    .select("*")
    .eq("id", searchId)
    .maybeSingle();

  if (searchError) {
    return jsonResponse({ error: `Failed to load search request: ${searchError.message}` }, 500);
  }
  if (!searchReq) {
    return jsonResponse({ error: "Search request not found" }, 404);
  }
  if (searchReq.uploader_id !== user.id) {
    return jsonResponse({ error: "Not the owner of this search request" }, 403);
  }
  if (searchReq.status === "completed") {
    return jsonResponse({ status: "already_completed", match_count: (searchReq.results_json || []).length });
  }

  // Mark as processing
  await admin
    .from("search_requests")
    .update({ status: "processing" })
    .eq("id", searchId);

  try {
    // ── 1. Download the selfie ────────────────────────────────────────
    if (!searchReq.storage_path) {
      throw new Error("No selfie uploaded for this search request");
    }

    const selfieDl = await admin.storage
      .from("search-media")
      .download(searchReq.storage_path);

    if (selfieDl.error || !selfieDl.data) {
      throw new Error(`Failed to download selfie: ${selfieDl.error?.message ?? "missing"}`);
    }
    const selfieBytes = new Uint8Array(await selfieDl.data.arrayBuffer());

    // ── 2. Detect faces in the selfie ─────────────────────────────────
    const selfieFaces = await detectFacesFromBytes(selfieBytes);
    if (selfieFaces.length === 0) {
      // No face detected in the selfie — complete with empty results
      await admin
        .from("search_requests")
        .update({
          status: "completed",
          results_json: [],
          error_message: "No face detected in the uploaded selfie. Please upload a clear, front-facing photo.",
          processed_at: new Date().toISOString(),
        })
        .eq("id", searchId);

      return jsonResponse({ status: "completed", match_count: 0, message: "No face detected in selfie" });
    }

    // Use the most prominent face (highest confidence)
    const primarySelfieFace = selfieFaces
      .map(visionAnnotationToFaceEntry)
      .sort((a, b) => b.detection_confidence - a.detection_confidence)[0];

    // ── 3. Query candidate photos ─────────────────────────────────────
    // Build date range filter
    const capturedAt = searchReq.captured_at;
    // Search last 3 days from the captured_at date
    const searchEndDate = new Date(capturedAt);
    const searchStartDate = new Date(searchEndDate);
    searchStartDate.setDate(searchStartDate.getDate() - 3);

    let query = admin
      .from("photographer_media")
      .select(`
        id, photographer_id, media_type, original_path,
        preview_image_path, preview_clip_path, preview_ready,
        ai_tags, ai_face_data, price_cents, captured_at,
        session_id,
        photographer_sessions!inner (
          id, surf_spot_id, single_photo_price_cents,
          photographer_id
        )
      `)
      .in("media_type", ["photo", "video"])
      .not("ai_face_data", "is", null)
      .gte("captured_at", searchStartDate.toISOString())
      .lte("captured_at", searchEndDate.toISOString())
      .eq("photographer_sessions.surf_spot_id", searchReq.surf_spot_id);

    // Time filters (optional)
    if (searchReq.time_from) {
      query = query.gte("captured_at", `${searchStartDate.toISOString().split('T')[0]}T${searchReq.time_from}`);
    }

    const { data: candidates, error: candidateError } = await query.limit(500);

    if (candidateError) {
      throw new Error(`Failed to query candidates: ${candidateError.message}`);
    }

    if (!candidates || candidates.length === 0) {
      await admin
        .from("search_requests")
        .update({
          status: "completed",
          results_json: [],
          processed_at: new Date().toISOString(),
        })
        .eq("id", searchId);

      return jsonResponse({ status: "completed", match_count: 0, message: "No candidate photos found for this location and date range" });
    }

    // ── 4. Score each candidate ───────────────────────────────────────
    const searchFilters = {
      hair: searchReq.hair,
      gender: searchReq.gender,
      top_colour: searchReq.top_colour,
      bottom_colour: searchReq.bottom_colour,
      stance: searchReq.stance,
      surfboard_type: searchReq.surfboard_type,
    };

    type ScoredResult = {
      photoId: string;
      sessionId: string;
      perPhotoPrice: number;
      watermarkedUrl: string;
      sessionName: string;
      photographerName: string;
      confidence: number;
      mediaType?: string;
      previewClipUrl?: string;
    };

    const scoredResults: ScoredResult[] = [];

    for (const candidate of candidates) {
      const faceData = candidate.ai_face_data as CachedFaceData | null;
      if (!faceData || faceData.face_count === 0) continue;

      // Hard-exclude on filter mismatch
      const aiTags = candidate.ai_tags as Record<string, string> | null;
      if (shouldExcludeByFilters(searchFilters, aiTags)) continue;

      // Find the best-matching face in this candidate photo
      let bestScore = 0;
      for (const candidateFace of faceData.faces) {
        if (candidateFace.detection_confidence < MIN_CANDIDATE_CONFIDENCE) continue;

        const score = computeMatchScore(
          primarySelfieFace,
          candidateFace,
          searchFilters,
          candidate.ai_tags as Record<string, string> | null,
        );

        bestScore = Math.max(bestScore, score);
      }

      if (bestScore < MIN_SIMILARITY_THRESHOLD) continue;

      // Determine the preview URL
      const session = (candidate as any).photographer_sessions;
      const previewPath = candidate.preview_image_path;
      const previewClipPath = candidate.preview_clip_path;

      let watermarkedUrl = "";
      if (previewPath) {
        const { data: pub } = admin.storage
          .from(PREVIEWS_BUCKET)
          .getPublicUrl(previewPath);
        watermarkedUrl = pub.publicUrl;
      }

      let previewClipUrl = "";
      if (previewClipPath) {
        const { data: pub } = admin.storage
          .from(PREVIEWS_BUCKET)
          .getPublicUrl(previewClipPath);
        previewClipUrl = pub.publicUrl;
      }

      const perPhotoPrice = candidate.price_cents ?? session?.single_photo_price_cents ?? 0;

      scoredResults.push({
        photoId: candidate.id,
        sessionId: candidate.session_id,
        perPhotoPrice,
        watermarkedUrl,
        sessionName: `Session`, // Session name derived from spot
        photographerName: "", // Will be populated if needed
        confidence: Math.round(bestScore * 100) / 100,
        mediaType: candidate.media_type,
        previewClipUrl,
      });
    }

    // Sort by confidence descending, take top N
    scoredResults.sort((a, b) => b.confidence - a.confidence);
    const topResults = scoredResults.slice(0, MAX_RESULTS);

    // ── 5. Enrich results with photographer names ─────────────────────
    const photographerIds = [...new Set(candidates
      .filter(c => topResults.some(r => r.photoId === c.id))
      .map(c => c.photographer_id))];

    if (photographerIds.length > 0) {
      const { data: profiles } = await admin
        .from("photographer_profiles")
        .select("id, full_name, user_name")
        .in("id", photographerIds);

      if (profiles) {
        const profileMap = new Map(profiles.map(p => [p.id, p]));
        for (const result of topResults) {
          const candidate = candidates.find(c => c.id === result.photoId);
          if (candidate) {
            const profile = profileMap.get(candidate.photographer_id);
            if (profile) {
              result.photographerName = profile.full_name || profile.user_name || "Photographer";
            }
          }
        }
      }
    }

    // ── 6. Update search request with results ─────────────────────────
    await admin
      .from("search_requests")
      .update({
        status: "completed",
        results_json: topResults,
        processed_at: new Date().toISOString(),
      })
      .eq("id", searchId);

    return jsonResponse({
      status: "completed",
      match_count: topResults.length,
    });

  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("face-match-search failed:", err);

    await admin
      .from("search_requests")
      .update({
        status: "failed",
        error_message: detail,
        processed_at: new Date().toISOString(),
      })
      .eq("id", searchId);

    return jsonResponse({ error: `Search failed: ${detail}` }, 500);
  }
});
}
