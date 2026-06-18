import {
  corsHeaders,
  getServiceClient,
  jsonResponse,
  parseBearerToken,
  xenditFetch,
} from "../_shared/xendit.ts";

type XenditDisbursementChannel = {
  channel_code: string;
  name: string;
  currency: string;
  channel_category: string;
};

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
      { error: "Xendit onboarding is not yet available" },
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
    .select("id, xendit_user_id, xendit_disbursement_channel_code")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return jsonResponse({ error: `Failed to load profile: ${profileError.message}` }, 500);
  }
  if (!profile) {
    return jsonResponse({ error: "Photographer profile not found" }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Request body must be JSON" }, 400);
  }

  const channelCode = body.channel_code as string | undefined;
  const accountNumber = body.account_number as string | undefined;
  const accountHolder = body.account_holder_name as string | undefined;

  if (!channelCode || !accountNumber || !accountHolder) {
    return jsonResponse(
      { error: "channel_code, account_number, and account_holder_name are required" },
      400,
    );
  }

  // Validate channel_code exists and is an ID bank/ewallet channel.
  // Full account-number validation requires Xendit's paid account-inquiry add-on;
  // for MVP we validate the channel and accept the account details on trust —
  // Xendit will surface invalid account numbers at disbursement time.
  let channels: XenditDisbursementChannel[];
  try {
    channels = await xenditFetch<XenditDisbursementChannel[]>("/disbursement-channels");
  } catch (err) {
    return jsonResponse({ error: `Failed to fetch disbursement channels: ${String(err)}` }, 502);
  }

  const matched = channels.find((c) => c.channel_code === channelCode.toUpperCase());
  if (!matched) {
    return jsonResponse(
      { error: `channel_code "${channelCode}" is not a valid Xendit disbursement channel` },
      400,
    );
  }

  // Use the photographer's Supabase user id as our Xendit "user id" reference.
  // We do not create Xendit Sub-Accounts (that would require a separate Xendit
  // account per photographer). The platform's single Xendit account issues all
  // disbursements, keyed by the stored account details.
  const xenditUserId = profile.xendit_user_id ?? user.id;
  const now = new Date().toISOString();

  const { error: updateError } = await admin
    .from("photographer_profiles")
    .update({
      payout_provider: "xendit",
      xendit_user_id: xenditUserId,
      xendit_disbursement_channel_code: channelCode.toUpperCase(),
      xendit_disbursement_account_number: accountNumber,
      xendit_disbursement_account_holder: accountHolder,
      charges_enabled: true,
      payouts_enabled: true,
      onboarded_at: profile.xendit_user_id ? undefined : now,
    })
    .eq("id", user.id);

  if (updateError) {
    return jsonResponse({ error: `Failed to save onboarding details: ${updateError.message}` }, 500);
  }

  return jsonResponse({
    xendit_user_id: xenditUserId,
    channel_code: channelCode.toUpperCase(),
    channel_name: matched.name,
    charges_enabled: true,
    payouts_enabled: true,
    onboarded_at: now,
  });
});
