import {
  centsToXenditAmount,
  corsHeaders,
  getServiceClient,
  jsonResponse,
  verifyXenditCallback,
  xenditFetch,
} from "../_shared/xendit.ts";

// Xendit invoice callback body (status = PAID means payment received)
type XenditInvoice = {
  id: string;
  external_id: string;
  status: string;
  paid_amount?: number;
  currency?: string;
  payer_email?: string;
};

// Xendit disbursement callback body
type XenditDisbursement = {
  id: string;
  external_id: string;
  status: string;
  failure_code?: string | null;
};

type XenditDisbursementResponse = {
  id: string;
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
    return jsonResponse({ received: true, skipped: true, reason: "Xendit not yet integrated" });
  }

  const callbackToken = req.headers.get("x-callback-token");
  if (!verifyXenditCallback(callbackToken)) {
    return jsonResponse({ error: "Invalid Xendit callback token" }, 401);
  }

  const rawBody = await req.text();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const admin = getServiceClient();

  // Xendit sends a webhook-id header for deduplication on invoice callbacks.
  // Disbursement callbacks use the disbursement id as the delivery key.
  const webhookId = req.headers.get("webhook-id") ?? (body.id as string | undefined) ?? rawBody.slice(0, 64);
  const eventType = body.event_type as string | undefined;

  // Route: invoice callback has a `status` field (PAID, EXPIRED) and no `event_type`.
  // Disbursement callback has `event_type` or can be detected by presence of `external_id`
  // matching an existing payout. We check status field to discriminate.
  const isInvoice = typeof body.status === "string" &&
    ["PAID", "EXPIRED", "PENDING"].includes(body.status as string) &&
    !eventType?.startsWith("disbursement");
  const isDisbursement = typeof body.status === "string" &&
    ["COMPLETED", "FAILED"].includes(body.status as string);

  const deliveryKey = isInvoice
    ? `invoice:${body.id ?? webhookId}`
    : `disbursement:${body.id ?? webhookId}`;

  // Idempotency
  const { error: dupError } = await admin
    .from("payment_webhook_events")
    .insert({ provider: "xendit", delivery_id: deliveryKey, event_type: body.status ?? "unknown" });
  if (dupError?.code === "23505") {
    return jsonResponse({ received: true, deduped: true });
  }

  try {
    if (isInvoice && body.status === "PAID") {
      await handleInvoicePaid(admin, body as unknown as XenditInvoice);
    } else if (isDisbursement) {
      await handleDisbursementCallback(admin, body as unknown as XenditDisbursement);
    }
  } catch (err) {
    return jsonResponse(
      { error: `Webhook handler error: ${(err as Error).message}` },
      500,
    );
  }

  return jsonResponse({ received: true });
});

// deno-lint-ignore no-explicit-any
async function handleInvoicePaid(admin: any, invoice: XenditInvoice) {
  // external_id on the Xendit invoice = purchase_id (set in create-payment-link)
  const { data: purchase } = await admin
    .from("photographer_purchases")
    .select("id, status, subtotal_cents, currency, photographer_id")
    .eq("provider_payment_id", invoice.id)
    .maybeSingle();

  if (!purchase || purchase.status !== "pending") return;

  await admin
    .from("photographer_purchases")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      buyer_email: invoice.payer_email ?? null,
      payout_status: "pending",
    })
    .eq("id", purchase.id);

  // Trigger payout: disburse subtotal_cents to the photographer's bank account.
  const { data: profile } = await admin
    .from("photographer_profiles")
    .select(
      "xendit_disbursement_channel_code, xendit_disbursement_account_number, xendit_disbursement_account_holder, currency",
    )
    .eq("id", purchase.photographer_id)
    .maybeSingle();

  if (
    !profile?.xendit_disbursement_channel_code ||
    !profile?.xendit_disbursement_account_number
  ) {
    await admin
      .from("photographer_purchases")
      .update({ payout_status: "failed: no disbursement account configured" })
      .eq("id", purchase.id);
    return;
  }

  const currency = (profile.currency ?? purchase.currency ?? "IDR").toUpperCase();
  const amount = centsToXenditAmount(purchase.subtotal_cents, currency);

  try {
    const disbursement = await xenditFetch<XenditDisbursementResponse>("/disbursements", {
      method: "POST",
      idempotencyKey: purchase.id,
      body: {
        external_id: purchase.id,
        bank_code: profile.xendit_disbursement_channel_code,
        account_holder_name: profile.xendit_disbursement_account_holder,
        account_number: profile.xendit_disbursement_account_number,
        description: `FindMyWave payout for purchase ${purchase.id}`,
        amount,
        currency,
      },
    });

    await admin
      .from("photographer_purchases")
      .update({ provider_payout_id: disbursement.id, payout_status: "pending" })
      .eq("id", purchase.id);
  } catch (err) {
    const reason = `failed: ${(err as Error).message}`.slice(0, 200);
    await admin
      .from("photographer_purchases")
      .update({ payout_status: reason })
      .eq("id", purchase.id);
    throw err;
  }
}

// deno-lint-ignore no-explicit-any
async function handleDisbursementCallback(admin: any, disbursement: XenditDisbursement) {
  if (disbursement.status === "COMPLETED") {
    await admin
      .from("photographer_purchases")
      .update({ payout_status: "sent" })
      .eq("provider_payout_id", disbursement.id);
  } else if (disbursement.status === "FAILED") {
    const reason = disbursement.failure_code ?? "unknown";
    await admin
      .from("photographer_purchases")
      .update({ payout_status: `failed: ${reason}` })
      .eq("provider_payout_id", disbursement.id);
  }
}
