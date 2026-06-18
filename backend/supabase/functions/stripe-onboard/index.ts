import {
  corsHeaders,
  getAppUrl,
  getServiceClient,
  jsonResponse,
  parseBearerToken,
  stripeFetch,
} from "../_shared/stripe.ts";

type StripeAccount = { id: string };
type StripeAccountLink = { url: string; expires_at: number };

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
    .select("id, email, stripe_account_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse({ error: `Failed to load profile: ${profileError.message}` }, 500);
  }
  if (!profile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }

  let body: Record<string, unknown> = {};
  try {
    body = req.headers.get("Content-Type")?.includes("application/json")
      ? await req.json()
      : {};
  } catch {
    // no body is fine
  }
  const country = (body.country as string | undefined) ?? "US";
  const returnUrlOverride = body.return_url as string | undefined;
  const refreshUrlOverride = body.refresh_url as string | undefined;

  let stripeAccountId = profile.stripe_account_id as string | null;

  if (!stripeAccountId) {
    const account = await stripeFetch<StripeAccount>("/v1/accounts", {
      body: {
        type: "express",
        country,
        email: profile.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: { photographer_id: user.id },
      },
    });
    stripeAccountId = account.id;

    const { error: updateError } = await admin
      .from("photographer_profiles")
      .update({ stripe_account_id: stripeAccountId, payout_provider: "stripe" })
      .eq("id", user.id);
    if (updateError) {
      return jsonResponse(
        { error: `Failed to persist stripe_account_id: ${updateError.message}` },
        500,
      );
    }
  } else if (profile.payout_provider !== "stripe") {
    const { error: updateError } = await admin
      .from("photographer_profiles")
      .update({ payout_provider: "stripe" })
      .eq("id", user.id);
    if (updateError) {
      return jsonResponse(
        { error: `Failed to persist payout_provider: ${updateError.message}` },
        500,
      );
    }
  }

  const appUrl = getAppUrl();
  const isMobile = body.platform === "mobile" || body.source === "mobile" || 
                   returnUrlOverride?.startsWith("findmywave://") || 
                   refreshUrlOverride?.startsWith("findmywave://");

  let returnUrl = returnUrlOverride;
  let refreshUrl = refreshUrlOverride;

  if (isMobile) {
    returnUrl = `${appUrl}/photographer/onboarding/return/mobile`;
    refreshUrl = `${appUrl}/photographer/onboarding/refresh/mobile`;
  } else {
    returnUrl = returnUrl ?? `${appUrl}/photographer/onboarding/return`;
    refreshUrl = refreshUrl ?? `${appUrl}/photographer/onboarding/refresh`;
  }

  const link = await stripeFetch<StripeAccountLink>("/v1/account_links", {
    body: {
      account: stripeAccountId,
      type: "account_onboarding",
      refresh_url: refreshUrl,
      return_url: returnUrl,
    },
  });

  return jsonResponse({
    stripe_account_id: stripeAccountId,
    onboarding_url: link.url,
    expires_at: new Date(link.expires_at * 1000).toISOString(),
  });
});
