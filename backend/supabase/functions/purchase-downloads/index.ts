import { getServiceClient, jsonResponse } from "../_shared/stripe.ts";

type Request = { provider_payment_id?: string };
type PathItem = { media_id: string; media_type: string; original_path: string };
type Paths = {
  purchase_id: string;
  photographer_id: string;
  session_id: string;
  paid_at: string;
  items: PathItem[];
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SIGNED_URL_TTL_SECONDS = 604800; // 7 days

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const body = (await req.json().catch(() => null)) as Request | null;
  if (!body?.provider_payment_id || typeof body.provider_payment_id !== "string") {
    return jsonResponse({ error: "`provider_payment_id` is required" }, 400);
  }

  const admin = getServiceClient();

  const { data: pathsData, error: pathsError } = await admin.rpc("purchase_download_paths", {
    p_provider_payment_id: body.provider_payment_id,
  });
  if (pathsError) {
    const status = pathsError.code === "P0002" ? 404 : pathsError.code === "42501" ? 409 : 400;
    return jsonResponse({ error: pathsError.message }, status);
  }
  const paths = pathsData as Paths;

  const downloads = await Promise.all(
    paths.items.map(async (item) => {
      const { data: signed, error: signError } = await admin.storage
        .from("content-originals")
        .createSignedUrl(item.original_path, SIGNED_URL_TTL_SECONDS);
      return {
        media_id: item.media_id,
        media_type: item.media_type,
        signed_url: signError ? null : signed?.signedUrl ?? null,
        error: signError?.message ?? null,
      };
    }),
  );

  return jsonResponse({
    purchase_id: paths.purchase_id,
    paid_at: paths.paid_at,
    expires_in_seconds: SIGNED_URL_TTL_SECONDS,
    downloads,
  });
});
