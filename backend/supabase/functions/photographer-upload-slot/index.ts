import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const quotaBytes = 1099511627776;
const reservationTtlMs = 2 * 60 * 60 * 1000;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}

type UploadSlotRequest = {
  original_path?: string;
  size_bytes?: number;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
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
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse({ error: "Invalid access token" }, 401);
  }

  const user = userData.user;
  const { data: photographerProfile, error: photographerError } = await admin
    .from("photographer_profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (photographerError) {
    return jsonResponse(
      { error: `Failed to verify photographer role: ${photographerError.message}` },
      500,
    );
  }

  if (!photographerProfile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }

  const body = (await req.json().catch(() => null)) as UploadSlotRequest | null;
  if (!body?.original_path || typeof body.original_path !== "string") {
    return jsonResponse({ error: "`original_path` is required" }, 400);
  }
  if (!Number.isFinite(body.size_bytes) || !body.size_bytes || body.size_bytes <= 0) {
    return jsonResponse({ error: "`size_bytes` must be a positive number" }, 400);
  }

  const uidPrefix = `${user.id}/`;
  const pathPattern = new RegExp(`^${escapeRegex(uidPrefix)}[A-Za-z0-9._-]+\\.[A-Za-z0-9]+$`);
  if (!pathPattern.test(body.original_path)) {
    return jsonResponse(
      { error: "`original_path` must be a content-originals path under your auth.uid()" },
      400,
    );
  }

  const [
    { data: mediaRows, error: mediaError },
    { data: reservationRows, error: reservationError },
  ] = await Promise.all([
    admin
      .from("photographer_media")
      .select("size_bytes, reservation_id")
      .eq("photographer_id", user.id),
    admin
      .from("photographer_upload_reservations")
      .select("id, size_bytes, reservation_expires_at, original_path")
      .eq("photographer_id", user.id),
  ]);

  if (mediaError) {
    return jsonResponse({ error: `Failed to load uploaded media usage: ${mediaError.message}` }, 500);
  }
  if (reservationError) {
    return jsonResponse({ error: `Failed to load reservation usage: ${reservationError.message}` }, 500);
  }

  const usedCommittedBytes =
    mediaRows?.reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0) ?? 0;

  const activeReservationIds = new Set<string>();
  for (const row of mediaRows ?? []) {
    if (row.reservation_id) {
      activeReservationIds.add(row.reservation_id);
    }
  }

  const usedReservedBytes =
    reservationRows
      ?.filter(
        (row) =>
          new Date(row.reservation_expires_at).getTime() > Date.now() &&
          !activeReservationIds.has(row.id),
      )
      .reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0) ?? 0;

  const usedBytes = usedCommittedBytes + usedReservedBytes;
  const remainingBytes = Math.max(quotaBytes - usedBytes, 0);

  // (Quota check disabled: 1 TiB limit is effectively unlimited)
  /*
  if (body.size_bytes > remainingBytes) {
    return jsonResponse(
      {
        error: "Quota exceeded",
        quota_bytes: quotaBytes,
        used_bytes: usedBytes,
        requested_bytes: body.size_bytes,
        remaining_bytes: remainingBytes,
      },
      409,
    );
  }
  */

  const reservationExpiresAt = new Date(Date.now() + reservationTtlMs).toISOString();
  const { data: reservation, error: reservationInsertError } = await admin
    .from("photographer_upload_reservations")
    .insert({
      photographer_id: user.id,
      original_path: body.original_path,
      size_bytes: body.size_bytes,
      reservation_expires_at: reservationExpiresAt,
    })
    .select("id, reservation_expires_at")
    .single();

  if (reservationInsertError) {
    return jsonResponse(
      { error: `Failed to reserve upload slot: ${reservationInsertError.message}` },
      500,
    );
  }

  const { data: signed, error: signError } = await admin.storage
    .from("content-originals")
    .createSignedUploadUrl(body.original_path);

  if (signError || !signed?.token) {
    return jsonResponse(
      { error: `Failed to create signed upload URL: ${signError?.message ?? "unknown error"}` },
      500,
    );
  }

  return jsonResponse({
    reservation_id: reservation.id,
    original_path: body.original_path,
    upload_token: signed.token,
    reservation_expires_at: reservation.reservation_expires_at,
    quota_bytes: quotaBytes,
    used_bytes: usedBytes,
    remaining_bytes: remainingBytes - body.size_bytes,
  });
});
