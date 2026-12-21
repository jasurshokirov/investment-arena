# AI Investment Arena

A personal stock-market competition simulator. You and SAM Ltd. start from the latest available reference quotes, then trade a fictional future. The player and SAM see the same public session information. Prices are produced by a recorded return model. Orders are written to an immutable ledger.

This is not a broker, and it does not predict real future prices.

## What you can do

- Start a competition from a scenario template or advanced settings
- Trade stocks and ETFs, including fractional shares
- Advance sessions yourself; there is no one-hour wait
- Compare your book with SAM Ltd. and open an explanation for a SAM action
- Finish on a combined score that still shows the actual portfolio results

## Run locally

```bash
npm install
npm run dev
```

The app uses an embedded Postgres-compatible database when `DATABASE_URL` is unset. Local data lives in `.pglite/`.

Optional environment variables:

- `OPENROUTER_API_KEY` — free-model briefs and SAM decisions through OpenRouter
- `FINNHUB_API_KEY` — reserved for company news when a key is available
- `FRED_API_KEY` — reserved for economic series when a key is available
- `OLLAMA_BASE_URL` — optional local OpenAI-compatible model server

Without an AI key, the arena uses a deterministic scenario model and a research-style SAM policy. Live quotes come from Yahoo Finance when that request succeeds. If it fails and every selected ticker is in the labeled reference snapshot, the game starts from that snapshot and says so.

## Tests

```bash
npm test
```

## Accounting rules

- Cash, lots, and positions can be reconstructed from the transaction ledger
- Partial sales consume lots FIFO
- AI output is validated before it can affect a session or an order
- The pricing engine, not the model, writes prices
