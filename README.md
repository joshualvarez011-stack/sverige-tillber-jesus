# Sverige Tillber Jesus — Webshop (helt på Netlify)

Hela shoppen körs nu på **en enda Netlify-site**: statiska sidor + Netlify
Functions för Stripe. Ingen separat backend, inga cold starts på 30 sekunder,
noll kronor i månaden vid er skala.

```
stj-netlify/
├── index.html / butik.html / produkt.html / tack.html
├── public/                  # bilder, video, logga
├── src/                     # cart.js, catalog.js, config.js
├── netlify/functions/
│   ├── api.ts               # /api/products, /create-checkout-session (Express via serverless-http)
│   └── webhook.ts           # Stripe-webhook (egen funktion, hanterar rå/base64-body)
├── products.json            # Enda sanningskällan för produkter & priser
├── netlify.toml             # Build, functions, redirects
└── package.json
```

**Routing** (via `netlify.toml`): `/api/*` och `/create-checkout-session` går
till api-funktionen, `/webhook` till webhook-funktionen, och `/butik`,
`/tack`, `/produkt/*` mappas till respektive HTML-sida.

---

## Varför gick inte zip-filen att öppna i Netlify?

Zip-filen var felfri — men **Netlify Drop (dra-och-släpp) tar bara emot
färdigbyggda statiska filer**. Den kör aldrig `npm run build` och stödjer
inte Functions. Källkod deployas via **GitHub** (rekommenderat) eller
**Netlify CLI** — båda beskrivs nedan.

---

## Köra lokalt

```bash
npm install
npx netlify-cli dev      # eller: npm i -g netlify-cli && netlify dev
```

`netlify dev` startar Vite **och** funktionerna tillsammans på
http://localhost:8888 med samma redirects som i produktion — hela flödet
inkl. checkout fungerar lokalt (testnyckeln används som fallback).

Testkort: `4242 4242 4242 4242`, valfritt framtida datum, valfri CVC.

> `npm run dev:vite` startar bara Vite (snabbt för ren design-pill) — då
> fungerar inte checkout, men produkterna visas ändå tack vare den
> inbundlade katalogen.

---

## Deploy — steg för steg

### Alternativ A: via GitHub (rekommenderat — auto-deploy vid varje push)

1. Skapa ett GitHub-repo och pusha projektet:
   ```bash
   git init && git add -A && git commit -m "STJ webshop"
   git remote add origin https://github.com/DITT-KONTO/stj-webshop.git
   git push -u origin main
   ```
2. [app.netlify.com](https://app.netlify.com) → **Add new site → Import an
   existing project** → välj repot.
3. Netlify läser `netlify.toml` automatiskt — fälten fylls i själva
   (build: `npm run build`, publish: `dist`, functions: `netlify/functions`).
   Klicka **Deploy**.
4. Lägg in miljövariabler: **Site configuration → Environment variables**:

   | Variabel | Värde | Var hittar jag den? |
   |---|---|---|
   | `STRIPE_SECRET_KEY` | `sk_test_...` (senare `sk_live_...`) | Stripe Dashboard → Developers → API keys |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_...` | Steg "Webhook" nedan — lägg till då |

5. **Trigga en ny deploy** efter att variablerna lagts in
   (Deploys → Trigger deploy) — miljövariabler bakas in vid build.

### Alternativ B: via Netlify CLI (utan GitHub)

```bash
npm install
npx netlify-cli login
npx netlify-cli init          # skapa/koppla site
npx netlify-cli env:set STRIPE_SECRET_KEY sk_test_...
npx netlify-cli deploy --prod # bygger + deployar sidor OCH funktioner
```

### Registrera Stripe-webhooken (efter första deployen)

1. Stripe Dashboard → **Developers → Webhooks → Add endpoint**
2. URL: `https://DIN-SAJT.netlify.app/webhook`
3. Event: **`checkout.session.completed`** (+ gärna `checkout.session.expired`)
4. Kopiera **Signing secret** (`whsec_...`) → lägg in som
   `STRIPE_WEBHOOK_SECRET` i Netlify → trigga ny deploy.
5. Verifiera: **Send test webhook** i Stripe, eller gör ett testköp — öppna
   Netlify → **Logs → Functions → webhook** och leta efter
   `✅ Betalning genomförd`.

### Testa hela flödet

1. Öppna sajten → Butik → lägg en produkt i varukorgen → **Till kassan**
2. Betala med `4242 4242 4242 4242`
3. Du ska landa på `/tack.html` och varukorgen ska vara tom
4. Kontrollera webhook-loggen i Netlify (Functions → webhook)

---

## Gå live med riktiga betalningar

1. Aktivera Stripe-kontot (företagsuppgifter, bankkonto).
2. Byt `STRIPE_SECRET_KEY` i Netlify till live-nyckeln.
3. Skapa en **ny** webhook-endpoint i live-läge (samma URL) — live och test
   har olika signing secrets — och uppdatera `STRIPE_WEBHOOK_SECRET`.
4. Trigga ny deploy, gör ett riktigt köp för lågt belopp, verifiera flödet.

## Ändra produkter/priser

Redigera `products.json` → committa → Netlify deployar om. Både sidorna och
Stripe-beloppen läser från samma fil (priserna slås alltid upp server-side i
funktionen, så de kan inte manipuleras i webbläsaren).

## Bra att veta

- **Gratisgränser:** 125 000 funktionsanrop/mån och 100 GB bandbredd — ni
  lär inte komma i närheten. Skulle hero-videon dra mycket bandbredd vid en
  stor kampanj syns det i Netlify → Usage.
- **Cold starts:** funktioner kallstartar på ~0,1–0,8 s — omärkbart i ett
  checkout-flöde.
- **Nycklar:** committa aldrig live-nycklar. Testnyckeln i koden är bara en
  lokal fallback; i produktion gäller alltid miljövariabeln.
- **Orderhantering:** koppla på e-post/notiser i `netlify/functions/webhook.ts`
  vid `checkout.session.completed` (se TODO-kommentaren).
