/**
 * STJ — API som Netlify Function
 *
 * Samma Express-logik som tidigare backend, inlindad i serverless-http.
 * Nås via redirects i netlify.toml:
 *   /api/products             → /.netlify/functions/api/products
 *   /api/products/:slug       → /.netlify/functions/api/products/:slug
 *   /create-checkout-session  → /.netlify/functions/api/create-checkout-session
 *
 * Miljövariabler (sätts i Netlify → Site settings → Environment variables):
 *   STRIPE_SECRET_KEY — obligatorisk i produktion (sk_test_/sk_live_)
 *
 * Ingen CORS behövs: frontend och funktioner ligger på samma domän.
 */
import express from "express";
import serverless from "serverless-http";
import Stripe from "stripe";
import productsData from "../../products.json";

const stripeSecretKey =
  process.env.STRIPE_SECRET_KEY ||
  // Testnyckel som lokal fallback — sätt alltid miljövariabeln i produktion.
  "sk_test_51TtFQnBXu8L4mAM45iODDxx3sIwgITQv2ORqKQfimZOZYMUz4fEd9fyZtr3EH0epnB66HUqD2ZFLLnwRi3enMs4r005Fz2o4jZ";

const stripe = new Stripe(stripeSecretKey);

type Product = {
  slug: string;
  name: string;
  price: number; // SEK
  image: string;
  shortDescription: string;
  description: string;
  details: string[];
  sizes: string[] | null;
  badge: string | null;
};

const PRODUCTS: Product[] = productsData.products as Product[];
const CURRENCY = productsData.currency || "sek";

const findProduct = (slug: string) => PRODUCTS.find((p) => p.slug === slug);

/** Sajtens publika URL — Netlify sätter URL automatiskt i produktion. */
function siteUrl(req: express.Request): string {
  const fromEnv = process.env.URL || process.env.DEPLOY_PRIME_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string) || "http";
  return `${proto}://${req.get("host")}`;
}

const app = express();
app.use(express.json());

const router = express.Router();

/* ==========================================================
   VIKTIGT: Netlify skickar den URSPRUNGLIGA request-sökvägen
   (t.ex. "/api/products") till funktionen — INTE den omskrivna
   destinationen från netlify.toml ("/.netlify/functions/api/products").
   Routerna nedan matchar därför de riktiga frontend-sökvägarna
   direkt, och routern monteras på roten ("/"), inte på ett
   /.netlify/functions/api-prefix.
   ========================================================== */

/* ---------- Hälsokoll ---------- */
router.get("/api/health", (_req, res) => {
  res.json({ ok: true, products: PRODUCTS.length });
});

/* ---------- Produktkatalog ---------- */
router.get("/api/products", (_req, res) => {
  res.json({ currency: CURRENCY, products: PRODUCTS });
});

router.get("/api/products/:slug", (req, res) => {
  const product = findProduct(req.params.slug);
  if (!product) {
    res.status(404).json({ error: "Produkten hittades inte" });
    return;
  }
  res.json(product);
});

/* ---------- Stripe Checkout ----------
   Klienten skickar bara slug/size/quantity — priserna slås alltid upp
   i products.json på serversidan så beloppen inte kan manipuleras. */
router.post("/create-checkout-session", async (req, res) => {
  try {
    const items = req.body?.items;

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Varukorgen är tom" });
      return;
    }
    if (items.length > 20) {
      res.status(400).json({ error: "För många rader i varukorgen" });
      return;
    }

    const origin = siteUrl(req);
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

    for (const item of items) {
      const product = findProduct(String(item?.slug ?? ""));
      if (!product) {
        res.status(400).json({ error: `Okänd produkt: ${item?.slug}` });
        return;
      }

      const quantity = Math.floor(Number(item?.quantity));
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > 10) {
        res.status(400).json({ error: "Ogiltigt antal (1–10 per rad)" });
        return;
      }

      let size: string | null = null;
      if (product.sizes) {
        size = String(item?.size ?? "");
        if (!product.sizes.includes(size)) {
          res
            .status(400)
            .json({ error: `Välj en giltig storlek för ${product.name}` });
          return;
        }
      }

      lineItems.push({
        price_data: {
          currency: CURRENCY,
          product_data: {
            name: size ? `${product.name} — Storlek ${size}` : product.name,
            images: [origin + product.image],
          },
          unit_amount: product.price * 100, // öre
        },
        quantity,
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      success_url: `${origin}/tack.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/butik.html`,
      shipping_address_collection: {
        allowed_countries: ["SE", "NO", "DK", "FI"],
      },
      locale: "sv",
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    res.status(502).json({
      error: "Kunde inte starta betalningen. Försök igen om en stund.",
    });
  }
});

/* Montera routern på roten — se kommentaren ovanför router-definitionen
   för varför INTE ett /.netlify/functions/api-prefix används här. */
app.use(router);

export const handler = serverless(app);



Fix routing in the API function
