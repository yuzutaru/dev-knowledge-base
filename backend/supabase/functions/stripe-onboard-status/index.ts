import {
  corsHeaders,
  getServiceClient,
  jsonResponse,
  parseBearerToken,
  stripeFetch,
} from "../_shared/stripe.ts";

type StripeAccount = {
  id: string;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  requirements?: {
    currently_due?: string[];
    disabled_reason?: string | null;
  };
};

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

  const admin = getServiceClient();
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse({ error: "Invalid access token" }, 401);
  }
  const user = userData.user;

  const { data: profile, error: profileError } = await admin
    .from("photographer_profiles")
    .select("id, stripe_account_id, charges_enabled, payouts_enabled, onboarded_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse({ error: `Failed to load profile: ${profileError.message}` }, 500);
  }
  if (!profile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }
  if (!profile.stripe_account_id) {
    return jsonResponse({
      stripe_account_id: null,
      charges_enabled: false,
      payouts_enabled: false,
      onboarded_at: null,
      requirements_currently_due: [],
      requirements_disabled_reason: null,
    });
  }

  const account = await stripeFetch<StripeAccount>(`/v1/accounts/${profile.stripe_account_id}`);

  const chargesEnabled = account.charges_enabled;
  const payoutsEnabled = account.payouts_enabled;
  const newlyOnboarded = chargesEnabled && payoutsEnabled && !profile.onboarded_at;

  const update: Record<string, unknown> = {
    charges_enabled: chargesEnabled,
    payouts_enabled: payoutsEnabled,
  };
  if (newlyOnboarded) {
    update.onboarded_at = new Date().toISOString();
  }

  const { error: updateError } = await admin
    .from("photographer_profiles")
    .update(update)
    .eq("id", user.id);
  if (updateError) {
    return jsonResponse({ error: `Failed to update status: ${updateError.message}` }, 500);
  }

  return jsonResponse({
    stripe_account_id: profile.stripe_account_id,
    charges_enabled: chargesEnabled,
    payouts_enabled: payoutsEnabled,
    onboarded_at: newlyOnboarded ? update.onboarded_at : profile.onboarded_at,
    requirements_currently_due: account.requirements?.currently_due ?? [],
    requirements_disabled_reason: account.requirements?.disabled_reason ?? null,
  });
});
