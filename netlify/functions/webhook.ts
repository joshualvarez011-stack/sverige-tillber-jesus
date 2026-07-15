/**
 * STJ — Stripe-webhook som egen Netlify Function
 *
 * Ligger MEDVETET separat från api.ts: signaturverifieringen kräver den
 * exakta råa request-bodyn, och Netlify base64-kodar ibland bodyn
 * (event.isBase64Encoded). Här hanteras båda fallen explicit — detta är
 * den klassiska fallgropen som annars får webhooks att faila tyst.
 *
 * URL i Stripe Dashboard: https://DIN-SAJT.netlify.app/webhook
 * (redirect i netlify.toml pekar till /.netlify/functions/webhook)
 *
 * Miljövariabler:
 *   STRIPE_SECRET_KEY
 *   STRIPE_WEBHOOK_SECRET  (whsec_..., från Stripe Dashboard → Webhooks)
 */
import type { Handler } from "@netlify/functions";
import Stripe from "stripe";

const stripeSecretKey =
  process.env.STRIPE_SECRET_KEY ||
  "sk_test_51TtFQnBXu8L4mAM45iODDxx3sIwgITQv2ORqKQfimZOZYMUz4fEd9fyZtr3EH0epnB66HUqD2ZFLLnwRi3enMs4r005Fz2o4jZ";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";

const stripe = new Stripe(stripeSecretKey);

export const handler: Handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  if (!webhookSecret) {
    console.warn("STRIPE_WEBHOOK_SECRET saknas — webhook ignoreras.");
    return { statusCode: 400, body: "Webhook secret not configured" };
  }

  const signature =
    event.headers["stripe-signature"] || event.headers["Stripe-Signature"];
  if (!signature) {
    return { statusCode: 400, body: "Missing stripe-signature header" };
  }

  // KRITISKT: exakt rå body — avkoda base64 när Netlify har kodat den.
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body ?? "", "base64")
    : Buffer.from(event.body ?? "", "utf8");

  let stripeEvent: Stripe.Event;
  try {
    stripeEvent = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    );
  } catch (err) {
    console.error("Webhook-signaturen kunde inte verifieras:", err);
    return { statusCode: 400, body: "Webhook signature verification failed" };
  }

  switch (stripeEvent.type) {
    case "checkout.session.completed": {
      const session = stripeEvent.data.object as Stripe.Checkout.Session;
      console.log("✅ Betalning genomförd:", {
        id: session.id,
        belopp: (session.amount_total ?? 0) / 100 + " kr",
        epost: session.customer_details?.email,
        namn: session.customer_details?.name,
      });
      // TODO: koppla på orderhantering här — skicka bekräftelsemail,
      // notifiera teamet (t.ex. via e-post/Slack), logga till Google Sheet.
      break;
    }
    case "checkout.session.expired":
      console.log("Checkout-session löpte ut:", stripeEvent.data.object.id);
      break;
    default:
      break;
  }

  return { statusCode: 200, body: JSON.stringify({ received: true }) };
};
