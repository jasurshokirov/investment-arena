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

The app uses an embedded Postgres-compatible database when `DATABASE_URL` is unset. Local data lives in `.pglite/`.

Optional environment variables:

- `OPENROUTER_API_KEY` — free-model briefs and SAM decisions through OpenRouter
- `OLLAMA_BASE_URL` — optional local OpenAI-compatible model server
- `ARENA_ACCESS_PASSWORD` — when set, the desk asks for this password before it opens

## Deploy on Vercel

Vercel does not provide the Grok Build sign-in or database. Before the first deploy, add these environment variables in the Vercel project:

- `DATABASE_URL` — a Postgres connection string. Use the pooled string for the app if your provider gives one, and keep the direct string in `DATABASE_URL_UNPOOLED` for migrations.
- `ARENA_ACCESS_PASSWORD` — a password only you know. The published desk stays closed until this is set.
- `OPENROUTER_API_KEY` — optional. Without it, SAM Ltd. and JAS CORP use their built-in policies.

The production build runs the SQL migrations against that database. Local competitions stored in `.pglite/` are not copied to Vercel.

Without an AI key, the arena uses a deterministic scenario model and a research-style SAM policy. Live quotes come from Yahoo Finance when that request succeeds. If it fails and every selected ticker is in the labeled reference snapshot, the game starts from that snapshot and says so. Company news and FRED series are not wired in this release.

## Tests

```bash
npm test
```

## Accounting rules

- Cash, lots, and positions can be reconstructed from the transaction ledger
- Partial sales consume lots FIFO
- AI output is validated before it can affect a session or an order
- The pricing engine, not the model, writes prices
