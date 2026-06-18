import { getServiceClient, jsonResponse } from "../_shared/stripe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const body = (await req.json().catch(() => null));
  if (!body?.purchase_id || typeof body.purchase_id !== "string") {
    return jsonResponse({ error: "`purchase_id` is required" }, 400);
  }

  const admin = getServiceClient();

  const { data: purchase, error: purchaseError } = await admin
    .from("photographer_purchases")
    .select("id, buyer_email, total_cents, status, provider_payment_id")
    .eq("id", body.purchase_id)
    .maybeSingle();

  if (purchaseError) {
    return jsonResponse({ error: purchaseError.message }, 500);
  }

  if (!purchase) {
    return jsonResponse({ error: "Order not found" }, 404);
  }

  return jsonResponse(purchase);
});
