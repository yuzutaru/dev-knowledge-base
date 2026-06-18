import {
  corsHeaders,
  getServiceClient,
  jsonResponse,
  parseBearerToken,
} from "../_shared/xendit.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // TODO: Xendit integration pending — skip all processing
  if (req.method === "POST") {
    return jsonResponse(
      { error: "Xendit onboarding status is not yet available" },
      501,
    );
  }

  const token = parseBearerToken(req.headers.get("Authorization"));
  if (!token) {
    return jsonResponse({ error: "Missing Authorization bearer token" }, 401);
  }

  const admin = getServiceClient();
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse({ error: "Invalid access token" }, 401);
  }
  const user = userData.user;

  const { data: profile, error: profileError } = await admin
    .from("photographer_profiles")
    .select(
      "id, xendit_user_id, xendit_disbursement_channel_code, xendit_disbursement_account_holder, charges_enabled, payouts_enabled, onboarded_at",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse({ error: `Failed to load profile: ${profileError.message}` }, 500);
  }
  if (!profile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }

  // Xendit onboarding is synchronous (no external redirect) so status
  // is entirely derived from the persisted DB flags set by xendit-onboard.
  return jsonResponse({
    xendit_user_id: profile.xendit_user_id ?? null,
    channel_code: profile.xendit_disbursement_channel_code ?? null,
    account_holder: profile.xendit_disbursement_account_holder ?? null,
    charges_enabled: profile.charges_enabled ?? false,
    payouts_enabled: profile.payouts_enabled ?? false,
    onboarded_at: profile.onboarded_at ?? null,
  });
});
