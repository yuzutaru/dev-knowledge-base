import {
  corsHeaders,
  getServiceClient,
  jsonResponse,
  stripeFetch,
  verifyStripeSignature,
  getAppUrl,
} from "../_shared/stripe.ts";

type StripeCheckoutSession = {
  id: string;
  payment_intent: string;
  customer_details?: { email?: string | null };
  amount_total?: number;
};

type StripePaymentIntent = {
  id: string;
  status: string;
  latest_charge?: StripeCharge | string | null;
};

type StripeCharge = {
  id: string;
  transfer?: string | null;
  payment_intent?: string | null;
};

type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const signature = req.headers.get("stripe-signature");
  const rawBody = await req.text();

  const ok = await verifyStripeSignature(rawBody, signature);
  if (!ok) {
    return jsonResponse({ error: "Invalid Stripe webhook signature" }, 401);
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const admin = getServiceClient();
  const eventType = event.type;
  const eventId = event.id;

  // Idempotency: dedupe by Stripe event id.
  const { error: dupError } = await admin
    .from("payment_webhook_events")
    .insert({ provider: "stripe", delivery_id: eventId, event_type: eventType });
  if (dupError?.code === "23505") {
    return jsonResponse({ received: true, deduped: true });
  }

  try {
    if (eventType === "checkout.session.completed") {
      await handleCheckoutCompleted(admin, event.data.object as unknown as StripeCheckoutSession);
    } else if (eventType === "payment_intent.payment_failed") {
      await handlePaymentFailed(admin, event.data.object as unknown as StripePaymentIntent);
    } else if (eventType === "charge.refunded") {
      await handleChargeRefunded(admin, event.data.object as unknown as StripeCharge);
    }
    // All other events: acknowledge with 200 so Stripe doesn't retry.
  } catch (err) {
    return jsonResponse(
      { error: `Webhook handler error: ${(err as Error).message}` },
      500,
    );
  }

  return jsonResponse({ received: true });
});

// deno-lint-ignore no-explicit-any
async function handleCheckoutCompleted(admin: any, session: StripeCheckoutSession & { metadata?: { purchase_id?: string } }) {
  const paymentIntentId = session.payment_intent;
  if (!paymentIntentId) return;

  const purchaseId = session.metadata?.purchase_id;
  
  let query = admin
    .from("photographer_purchases")
    .select("id, status, subtotal_cents, currency, photographer_profiles(stripe_account_id)");
    
  if (purchaseId) {
    query = query.eq("id", purchaseId);
  } else {
    query = query.eq("provider_payment_id", paymentIntentId);
  }

  const { data: purchase, error: purchaseError } = await query.maybeSingle();

  console.log("Lookup purchase by purchaseId:", purchaseId, "or paymentIntentId:", paymentIntentId);
  if (purchaseError) console.error("Error finding purchase:", purchaseError);
  console.log("Purchase found:", purchase);

  if (!purchase || purchase.status !== "pending") {
    console.log("Aborting: purchase is null or status is not pending. Status:", purchase?.status);
    return;
  }

  // Update provider_payment_id if it was missing (e.g. if deferred intent creation was used)
  await admin
    .from("photographer_purchases")
    .update({ provider_payment_id: paymentIntentId })
    .eq("id", purchase.id)
    .is("provider_payment_id", null);

  const buyerEmail = session.customer_details?.email ?? null;

  let chargeId: string | null = null;
  try {
    const pi = await stripeFetch<StripePaymentIntent>(
      `/v1/payment_intents/${paymentIntentId}?expand[]=latest_charge`,
    );
    const charge = typeof pi.latest_charge === "object" && pi.latest_charge !== null
      ? pi.latest_charge as StripeCharge
      : null;
    chargeId = charge?.id ?? null;
  } catch {
    // Non-fatal
  }

  // Create manual transfer for cross-border compatibility
  let payoutId: string | null = null;
  let payoutStatus = "pending";
  
  const profile = Array.isArray(purchase.photographer_profiles) 
    ? purchase.photographer_profiles[0] 
    : purchase.photographer_profiles;
  const stripeAccountId = profile?.stripe_account_id;

  if (stripeAccountId) {
    try {
      const transfer = await stripeFetch<{ id: string }>("/v1/transfers", {
        method: "POST",
        body: {
          amount: purchase.subtotal_cents,
          currency: purchase.currency.toLowerCase(),
          destination: stripeAccountId,
          transfer_group: purchase.id,
          ...(chargeId ? { source_transaction: chargeId } : {}),
          metadata: { purchase_id: purchase.id },
        },
      });
      payoutId = transfer.id;
      payoutStatus = "paid";
    } catch (err) {
      console.error(`Failed to transfer to ${stripeAccountId}:`, err);
      payoutStatus = "failed";
    }
  } else {
    payoutStatus = "failed";
  }

  const { error: updateError } = await admin
    .from("photographer_purchases")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      buyer_email: buyerEmail,
      provider_charge_id: chargeId,
      provider_payout_id: payoutId,
      payout_status: payoutStatus,
    })
    .eq("id", purchase.id);
    
  if (updateError) {
    console.error("Failed to update purchase status to paid:", updateError);
  } else {
    console.log("Successfully updated purchase to paid:", purchase.id);
  }

  // Send email receipt via Resend if configured
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  if (resendApiKey && buyerEmail) {
    try {
      const appUrl = getAppUrl();
      const receiptUrl = `${appUrl}/orders/${purchase.id}`;
      
      let downloadLinksHtml = "";
      try {
        const { data: pathsData } = await admin.rpc("purchase_download_paths", {
          p_provider_payment_id: paymentIntentId,
        });
        
        if (pathsData && pathsData.items) {
          const downloads = await Promise.all(
            pathsData.items.map(async (item: any, i: number) => {
              const { data: signed } = await admin.storage
                .from("content-originals")
                .createSignedUrl(item.original_path, 604800); // 7 days
              return { url: signed?.signedUrl, index: i + 1 };
            })
          );
          
          downloadLinksHtml = `
            <div style="margin: 30px 0; padding: 20px; background: #f8f9fa; border-radius: 8px;">
              <h3 style="margin-top: 0; color: #333;">Direct Downloads (Valid for 7 days)</h3>
              <ul style="list-style: none; padding: 0;">
                ${downloads.filter(d => d.url).map(d => `
                  <li style="margin-bottom: 10px;">
                    <a href="${d.url}" style="color: #007bff; text-decoration: none; font-weight: bold;">Download Photo ${d.index} &rarr;</a>
                  </li>
                `).join("")}
              </ul>
            </div>
          `;
        }
      } catch (err) {
        console.error("Failed to generate direct download links for email:", err);
      }
      
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: Deno.env.get("RESEND_FROM_EMAIL") || "FindMyWave <onboarding@resend.dev>",
          to: [buyerEmail],
          subject: "Your FindMyWave Order is Ready!",
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Thank you for your purchase!</h2>
              <p>Your high-resolution photos are now ready to be downloaded.</p>
              ${downloadLinksHtml}
              <div style="margin: 30px 0;">
                <a href="${receiptUrl}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                  View & Download Photos
                </a>
              </div>
              <p style="color: #666; font-size: 14px;">If the button doesn't work, copy and paste this link into your browser:<br>
              <a href="${receiptUrl}">${receiptUrl}</a></p>
            </div>
          `,
        }),
      });
      
      if (!res.ok) {
        console.error("Failed to send email receipt:", await res.text());
      } else {
        console.log(`Receipt sent to ${buyerEmail}`);
      }
    } catch (err) {
      console.error("Error sending receipt email:", err);
    }
  }
}

// deno-lint-ignore no-explicit-any
async function handlePaymentFailed(admin: any, pi: StripePaymentIntent) {
  await admin
    .from("photographer_purchases")
    .update({ status: "failed" })
    .eq("provider_payment_id", pi.id)
    .eq("status", "pending");
}

// deno-lint-ignore no-explicit-any
async function handleChargeRefunded(admin: any, charge: StripeCharge) {
  // Charge carries the payment_intent id, which is our provider_payment_id.
  const piId = charge.payment_intent;
  if (!piId) return;

  await admin
    .from("photographer_purchases")
    .update({ status: "refunded", refunded_at: new Date().toISOString() })
    .eq("provider_payment_id", piId)
    .eq("status", "paid");
}
