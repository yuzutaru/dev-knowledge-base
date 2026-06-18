import {
  getAppUrl,
  getServiceClient,
  jsonResponse,
  parseBearerToken,
  stripeFetch,
} from "../_shared/stripe.ts";
import { centsToXenditAmount, xenditFetch } from "../_shared/xendit.ts";

// CORS for a client-facing endpoint — no provider-specific headers needed.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PaymentLinkRequest = {
  session_id?: string;
  media_ids?: string[];
  buy_all?: boolean;
  successUrlOverride?: string;
  cancelUrlOverride?: string;
};

type Quote = {
  session_id: string;
  photographer_id: string;
  currency: string;
  payout_provider: "stripe" | "xendit" | null;
  stripe_account_id: string | null;
  xendit_user_id: string | null;
  charges_enabled: boolean;
  item_count: number;
  bundle_applied: boolean;
  subtotal_cents: number;
  app_fee_cents: number;
  total_cents: number;
  line_items: Array<{
    media_id: string;
    media_type: string;
    preview_image_path: string | null;
    unit_price_cents: number;
  }>;
};

type StripeCheckoutSession = {
  id: string;
  url: string | null;
  payment_intent: string;
};

type XenditInvoice = {
  id: string;
  invoice_url: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const body = (await req.json().catch(() => null)) as PaymentLinkRequest | null;
  if (!body?.session_id || typeof body.session_id !== "string") {
    return jsonResponse({ error: "`session_id` is required" }, 400);
  }
  if (!Array.isArray(body.media_ids) || body.media_ids.length === 0) {
    return jsonResponse({ error: "`media_ids` must be a non-empty array" }, 400);
  }

  const admin = getServiceClient();

  let searcherUserId: string | null = null;
  const token = parseBearerToken(req.headers.get("Authorization"));
  if (token) {
    const { data: userData } = await admin.auth.getUser(token);
    searcherUserId = userData?.user?.id ?? null;
  }

  const { data: quoteData, error: quoteError } = await admin.rpc("quote_purchase", {
    p_session_id: body.session_id,
    p_media_ids: body.media_ids,
    p_buy_all: body.buy_all === true,
  });
  if (quoteError) {
    return jsonResponse({ error: `quote_purchase failed: ${quoteError.message}` }, 400);
  }
  const quote = quoteData as Quote;

  if (!quote?.payout_provider || !quote.charges_enabled) {
    return jsonResponse(
      { error: "Photographer is not currently accepting payments" },
      409,
    );
  }

  const { data: spotRow } = await admin
    .from("photographer_sessions")
    .select("surf_spot_id, surf_spots(name)")
    .eq("id", body.session_id)
    .maybeSingle();
  const spotName =
    (spotRow as { surf_spots?: { name?: string } } | null)?.surf_spots?.name ?? "session";

  const description = quote.bundle_applied
    ? `Bundle: ${quote.item_count} photos from ${spotName}`
    : `${quote.item_count} photo${quote.item_count > 1 ? "s" : ""} from ${spotName}`;

  // Pre-insert the purchase row so the webhook can reconcile by provider_payment_id.
  // provider_payment_id is set immediately after the provider call below.
  const { data: purchase, error: purchaseInsertError } = await admin
    .from("photographer_purchases")
    .insert({
      searcher_user_id: searcherUserId,
      photographer_id: quote.photographer_id,
      session_id: body.session_id,
      provider: quote.payout_provider,
      subtotal_cents: quote.subtotal_cents,
      app_fee_cents: quote.app_fee_cents,
      total_cents: quote.total_cents,
      currency: quote.currency,
      status: "pending",
    })
    .select("id")
    .single();
  if (purchaseInsertError) {
    return jsonResponse(
      { error: `Failed to create purchase: ${purchaseInsertError.message}` },
      500,
    );
  }

  const { error: itemsError } = await admin
    .from("photographer_purchase_items")
    .insert(
      quote.line_items.map((li) => ({
        purchase_id: purchase.id,
        media_id: li.media_id,
        unit_price_cents: li.unit_price_cents,
      })),
    );
  if (itemsError) {
    return jsonResponse(
      { error: `Failed to create purchase items: ${itemsError.message}` },
      500,
    );
  }

  const appUrl = getAppUrl();
  const successUrl = (body.successUrlOverride || `${appUrl}/orders/${purchase.id}?success=true`).replace("{purchase_id}", purchase.id);
  const cancelUrl = (body.cancelUrlOverride || `${appUrl}/search/cancel?purchase_id=${purchase.id}`).replace("{purchase_id}", purchase.id);

  if (quote.payout_provider === "stripe") {
    return await handleStripe(admin, purchase.id, quote, description, successUrl, cancelUrl);
  } else if (quote.payout_provider === "xendit") {
    // TODO: Xendit integration pending — reject for now
    return jsonResponse(
      { error: "Xendit payments are not yet available. Please use Stripe." },
      501,
    );
  } else {
    return jsonResponse(
      { error: "Unsupported payment provider" },
      400,
    );
  }
});

// deno-lint-ignore no-explicit-any
async function handleStripe(admin: any, purchaseId: string, quote: Quote, description: string, successUrl: string, cancelUrl: string) {
  if (!quote.stripe_account_id) {
    return jsonResponse({ error: "Photographer has no Stripe account configured" }, 409);
  }

  let session: StripeCheckoutSession;
  try {
    session = await stripeFetch<StripeCheckoutSession>("/v1/checkout/sessions", {
      body: {
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: quote.currency.toLowerCase(),
              product_data: { name: description },
              unit_amount: quote.total_cents,
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          transfer_group: purchaseId,
          metadata: {
            purchase_id: purchaseId,
            photographer_id: quote.photographer_id,
            session_id: quote.session_id,
          },
        },
        metadata: { purchase_id: purchaseId },
        success_url: successUrl,
        cancel_url: cancelUrl,
      },
    });
  } catch (err) {
    return jsonResponse({ error: `Stripe checkout creation failed: ${(err as Error).message}` }, 502);
  }

  const { error: updateError } = await admin
    .from("photographer_purchases")
    .update({ provider_payment_id: session.payment_intent })
    .eq("id", purchaseId);
  if (updateError) {
    return jsonResponse(
      { error: `Failed to attach payment intent id: ${updateError.message}` },
      500,
    );
  }

  return jsonResponse({
    purchase_id: purchaseId,
    provider: "stripe",
    provider_payment_id: session.payment_intent,
    payment_url: session.url,
    subtotal_cents: quote.subtotal_cents,
    app_fee_cents: quote.app_fee_cents,
    total_cents: quote.total_cents,
    currency: quote.currency,
  });
}

// deno-lint-ignore no-explicit-any
async function handleXendit(admin: any, purchaseId: string, quote: Quote, description: string, successUrl: string, cancelUrl: string) {
  const currency = quote.currency.toUpperCase();
  const amount = centsToXenditAmount(quote.total_cents, currency);

  let invoice: XenditInvoice;
  try {
    invoice = await xenditFetch<XenditInvoice>("/v2/invoices", {
      method: "POST",
      idempotencyKey: purchaseId,
      body: {
        external_id: purchaseId,
        amount,
        currency,
        description,
        success_redirect_url: successUrl,
        failure_redirect_url: cancelUrl,
        metadata: {
          purchase_id: purchaseId,
          photographer_id: quote.photographer_id,
          session_id: quote.session_id,
        },
      },
    });
  } catch (err) {
    return jsonResponse({ error: `Xendit invoice creation failed: ${(err as Error).message}` }, 502);
  }

  const { error: updateError } = await admin
    .from("photographer_purchases")
    .update({ provider_payment_id: invoice.id })
    .eq("id", purchaseId);
  if (updateError) {
    return jsonResponse(
      { error: `Failed to attach invoice id: ${updateError.message}` },
      500,
    );
  }

  return jsonResponse({
    purchase_id: purchaseId,
    provider: "xendit",
    provider_payment_id: invoice.id,
    payment_url: invoice.invoice_url,
    subtotal_cents: quote.subtotal_cents,
    app_fee_cents: quote.app_fee_cents,
    total_cents: quote.total_cents,
    currency: quote.currency,
  });
}
