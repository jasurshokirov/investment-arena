# AI Investment Arena

A personal stock-market competition simulator. You, SAM Ltd., and JAS CORP start from the latest available reference quotes, then trade a fictional future. All three see the same public session information. JAS CORP uses a stricter valuation, event, and concentration screen than SAM Ltd. Prices are produced by a recorded return model. Orders are written to an immutable ledger.

This is not a broker, and it does not predict real future prices.

## What you can do

- Start a competition from a scenario template or advanced settings
- Trade stocks and ETFs, including fractional shares
- Advance sessions yourself; there is no one-hour wait
- Compare your book with SAM Ltd. and JAS CORP, and open an explanation for a rival action
- Exit the desk without ending the competition, or end it and start a new one
- Finish on a combined score that still shows the actual portfolio results

## Run locally

```bash
npm install
npm run dev
```

`npm run dev` uses an embedded Postgres-compatible database when `DATABASE_URL` is unset. Local data lives in `.pglite/`. A production server requires Postgres.

Optional environment variables:

- `OPENROUTER_API_KEY` — optional model-generated briefs and rival decisions through OpenRouter
- `OLLAMA_BASE_URL` — optional local OpenAI-compatible model server

Without an AI key, the arena uses the built-in scenario generator and SAM and JAS policies. Reference quotes come from Yahoo Finance when available, with a labeled snapshot fallback for supported tickers.

## Deploy on Vercel with Neon

You can deploy from the source folder with no GitHub connection. Choose your **personal** Vercel scope when linking the project:

```bash
npx vercel@latest login
npx vercel@latest link
```

In Vercel, [connect a Neon database](https://neon.com/docs/guides/vercel-native-integration) or set these under **Settings → Environment Variables**:

- `DATABASE_URL`: the pooled Neon connection string for the app. If your integration provides `DATABASE_URL_POOLED`, the runtime prefers it.
- `DATABASE_URL_UNPOOLED`: the direct connection string to the **same database**, for the build's SQL migrations. Set it if `DATABASE_URL` is pooled.
- `ARENA_INVITE_TOKEN`: a random 64-character lowercase hex secret. Generate it with `openssl rand -hex 32` and save it in Vercel, not in source control.
- `OPENROUTER_API_KEY`: optional. Set a key from your own OpenRouter account if you want model-generated decisions.

Set these for Production. If you also deploy previews, use a separate Neon branch and invite for them. The Vercel build applies any pending migrations. Deploy with:

```bash
npx vercel@latest deploy --prod
```

Use the production URL from Vercel and share `https://YOUR-PRODUCTION-DOMAIN/play#YOUR_INVITE_TOKEN`. Do not send the fragment as a query parameter or use the plain domain as the first-time invite. Keep any Vercel account gate off the production domain so guests can reach the invite screen. Anyone with the full link can join, so send it directly to the people you want to invite.

Guests can play on their phone without a Grok Build, Gmail, or Vercel login. Each browser gets its own guest session, which is reused on return. Bookmarks can use the plain URL after the first visit. A different browser or device starts a separate desk; clearing the session cookie or letting it expire loses access to that desk. Changing the invite token stops new guests from using the old link; it does not sign out existing guests.

A new Neon database starts empty. Neither the local `.pglite/` games nor existing games from the Grok Build app are copied by deploying. The Grok Build version still uses its own sign-in and database.

## Tests

```bash
npm test
```

## Accounting rules

- Cash, lots, and positions can be reconstructed from the transaction ledger
- Partial sales consume lots FIFO
- AI output is validated before it can affect a session or an order
- The pricing engine, not the model, writes prices
