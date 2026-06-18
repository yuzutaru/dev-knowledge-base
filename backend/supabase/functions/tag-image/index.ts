import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const visionApiKey = Deno.env.get("GOOGLE_VISION_API_KEY");
const geminiApiKey = Deno.env.get("GEMINI_API_KEY");

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}
if (!visionApiKey) {
  throw new Error("GOOGLE_VISION_API_KEY is required");
}
if (!geminiApiKey) {
  throw new Error("GEMINI_API_KEY is required");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Landmark = { type?: string; position?: { x?: number; y?: number; z?: number } };
type FaceAnnotation = {
  boundingPoly?: { vertices?: Array<{ x?: number; y?: number }> };
  fdBoundingPoly?: { vertices?: Array<{ x?: number; y?: number }> };
  landmarks?: Landmark[];
  rollAngle?: number;
  panAngle?: number;
  tiltAngle?: number;
  detectionConfidence?: number;
  landmarkingConfidence?: number;
  joyLikelihood?: string;
  sorrowLikelihood?: string;
  angerLikelihood?: string;
  surpriseLikelihood?: string;
};

function extractFaceData(faces: FaceAnnotation[], imgWidth?: number, imgHeight?: number) {
  const faceEntries = faces.map((face) => {
    // Extract bounding box from fdBoundingPoly (tighter) or boundingPoly
    const verts = face.fdBoundingPoly?.vertices ?? face.boundingPoly?.vertices ?? [];
    const xs = verts.map((v) => v.x ?? 0);
    const ys = verts.map((v) => v.y ?? 0);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    // Extract key landmarks into a normalized structure
    const landmarkMap: Record<string, { x: number; y: number }> = {};
    const landmarkTypes = [
      "LEFT_EYE", "RIGHT_EYE", "NOSE_TIP",
      "MOUTH_LEFT", "MOUTH_RIGHT", "MOUTH_CENTER",
      "LEFT_EAR_TRAGION", "RIGHT_EAR_TRAGION",
      "FOREHEAD_GLABELLA", "CHIN_GNATHION",
      "LEFT_EYE_LEFT_CORNER", "LEFT_EYE_RIGHT_CORNER",
      "RIGHT_EYE_LEFT_CORNER", "RIGHT_EYE_RIGHT_CORNER",
    ];

    for (const lm of face.landmarks ?? []) {
      if (lm.type && landmarkTypes.includes(lm.type) && lm.position) {
        // Convert to snake_case for consistency
        const key = lm.type.toLowerCase();
        landmarkMap[key] = {
          x: Math.round(lm.position.x ?? 0),
          y: Math.round(lm.position.y ?? 0),
        };
      }
    }

    return {
      bbox: {
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
      },
      landmarks: landmarkMap,
      angles: {
        roll: face.rollAngle ?? 0,
        pan: face.panAngle ?? 0,
        tilt: face.tiltAngle ?? 0,
      },
      detection_confidence: face.detectionConfidence ?? 0,
      landmarking_confidence: face.landmarkingConfidence ?? 0,
      joy_likelihood: face.joyLikelihood ?? "UNKNOWN",
      sorrow_likelihood: face.sorrowLikelihood ?? "UNKNOWN",
    };
  });

  return {
    faces: faceEntries,
    face_count: faceEntries.length,
    image_dimensions: imgWidth && imgHeight
      ? { width: imgWidth, height: imgHeight }
      : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const payload = await req.json();
  console.log("tag-image invoked with payload type:", payload.type, "table:", payload.table);

  if (payload.table !== "photographer_media") {
    return jsonResponse({ error: "Ignored, not photographer_media" }, 200);
  }
  if (payload.type !== "INSERT" && payload.type !== "UPDATE") {
    return jsonResponse({ error: "Ignored, not an INSERT or UPDATE" }, 200);
  }
  const record = payload.record;
  if (!record || !record.id || !record.original_path) {
    return jsonResponse({ error: "Invalid payload record" }, 400);
  }

  // If UPDATE, only run if preview_ready became true to avoid infinite loops and missing previews
  if (payload.type === "UPDATE" && record.media_type === "video") {
    const oldRecord = payload.old_record || {};
    if (!record.preview_ready || oldRecord.preview_ready) {
      return jsonResponse({ error: "Ignored, waiting for preview_ready" }, 200);
    }
  }

  if (record.media_type !== "photo" && record.media_type !== "video") {
    return jsonResponse({ message: "Not a photo or video, skipping" }, 200);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // For photo: download original from content-originals
  // For video: download thumbnail from content-previews
  const bucketName = record.media_type === "video" ? "content-previews" : "content-originals";
  const objectPath = record.media_type === "video" ? `${record.photographer_id}/${record.id}-preview.jpg` : record.original_path;

  // Create a short-lived signed URL for the image
  const { data: signed, error: signError } = await admin.storage
    .from(bucketName)
    .createSignedUrl(objectPath, 60); // 60 seconds

  if (signError || !signed?.signedUrl) {
    return jsonResponse(
      { error: `Failed to create signed URL: ${signError?.message ?? "unknown"}` },
      500,
    );
  }

  // Fetch image buffer to use with Gemini
  let imageBuffer: ArrayBuffer;
  try {
    const imgRes = await fetch(signed.signedUrl);
    if (!imgRes.ok) {
      return jsonResponse({ error: `Failed to fetch image from signed URL: ${imgRes.statusText}` }, 500);
    }
    imageBuffer = await imgRes.arrayBuffer();
  } catch (err: any) {
    return jsonResponse({ error: `Exception fetching image: ${err.message}` }, 500);
  }

  // Convert to base64 in chunks to avoid Maximum call stack size exceeded
  let binary = "";
  const bytes = new Uint8Array(imageBuffer);
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64Image = btoa(binary);

  // Call Google Vision API only for FACE_DETECTION
  const visionUrl = `https://vision.googleapis.com/v1/images:annotate?key=${visionApiKey}`;
  const visionReqBody = {
    requests: [
      {
        image: {
          content: base64Image, // Use the base64 content directly to save fetching again
        },
        features: [
          { type: "FACE_DETECTION", maxResults: 20 },
        ],
      },
    ],
  };

  try {
    const visionRes = await fetch(visionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(visionReqBody),
    });

    if (!visionRes.ok) {
      const errText = await visionRes.text();
      return jsonResponse({ error: `Vision API error: ${errText}` }, 500);
    }

    const visionData = await visionRes.json();
    const annotations = visionData.responses?.[0] || {};

    // ── AI Tags (using Gemini 2.5 Flash-Lite) ──────────────────────────────
    let ai_tags = {
      codebase: "Gemini 2.5 Flash-Lite Auto-Tag",
      top_color: "Any colour (Default)",
      bottom_color: "Any colour (Default)",
      hair: "Any hair (Default)",
      gender: "Prefer not to say (Default)",
      stance: "Not sure (Default)",
      surfboard_type: "Any type (Default)"
    };

    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${geminiApiKey}`;
      
      const prompt = `
        Analyze this surfing photo and provide specific details about the surfer.
        Return ONLY a raw JSON object with the following keys and exact string values from the allowed options. Do not use markdown blocks like \`\`\`json.
        
        Keys and allowed values:
        - top_color: (Analyze the main color of their top clothing/wetsuit. Use common simple color names like "Black", "White", "Blue", "Red", "Grey", "Green", "Yellow", "Orange", "Pink", "Purple", "Multi". If shirtless/no top, use "None")
        - bottom_color: (Analyze the main color of their bottom clothing/boardshorts/wetsuit legs. Use common simple color names like "Black", "White", "Blue", "Red", "Grey", "Green", "Yellow", "Orange", "Pink", "Purple", "Multi")
        - hair: ("Light", "Dark", "Bald/Covered")
        - gender: ("Male", "Female")
        - stance: ("Regular", "Goofy", "Not sure") -> Regular means left foot forward, Goofy means right foot forward.
        - surfboard_type: ("Shortboard", "Longboard", "Fish/Midlength", "Bodyboard", "Not sure")
        
        If you cannot determine a feature clearly, use "Not sure" (or "Prefer not to say (Default)" for gender, "Any hair (Default)" for hair, "Any colour (Default)" for colors, "Any type (Default)" for surfboard).
      `;

      const geminiReqBody = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: base64Image
                }
              }
            ]
          }
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1 // Low temperature for more consistent, factual tagging
        }
      };

      const geminiRes = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(geminiReqBody)
      });

      if (geminiRes.ok) {
        const geminiData = await geminiRes.json();
        const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
        
        if (responseText) {
          console.log("Gemini raw response:", responseText);
          try {
            const parsedTags = JSON.parse(responseText);
            // Merge with defaults to ensure all keys exist
            ai_tags = { ...ai_tags, ...parsedTags, codebase: "Gemini 2.5 Flash-Lite Auto-Tag" };
            console.log("Successfully parsed Gemini tags:", parsedTags);
          } catch (parseErr) {
            console.error("Failed to parse Gemini JSON:", responseText, parseErr);
          }
        }
      } else {
        console.error("Gemini API Error:", await geminiRes.text());
      }
    } catch (geminiErr: any) {
      console.error("Gemini invocation failed:", geminiErr.message);
    }
    
    // Update ai_tags via RPC
    console.log("Updating ai_tags for media_id", record.id, "with:", ai_tags);
    const { error: updateError } = await admin.rpc("set_media_ai_tags", {
      p_media_id: record.id,
      p_tags: ai_tags
    });

    if (updateError) {
      console.error("Failed to update ai_tags:", updateError.message);
    }

    // ── Face Data (new: cache for face matching) ──────────────────────
    const faceAnnotations: FaceAnnotation[] = annotations.faceAnnotations || [];
    
    if (faceAnnotations.length > 0) {
      const faceData = extractFaceData(faceAnnotations);

      const { error: faceUpdateError } = await admin.rpc("set_media_face_data", {
        p_media_id: record.id,
        p_face_data: faceData
      });

      if (faceUpdateError) {
        console.error("Failed to update ai_face_data:", faceUpdateError.message);
      }

      return jsonResponse({
        message: "Successfully tagged image with AI tags and face data",
        ai_tags,
        face_count: faceData.face_count,
      }, 200);
    }

    return jsonResponse({ message: "Successfully tagged image (no faces detected)", ai_tags }, 200);
  } catch (error: any) {
    return jsonResponse({ error: `Exception: ${error.message}` }, 500);
  }
});
