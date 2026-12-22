# AI Investment Arena audit — 22 December 2026

This report records a live audit of the deployed app at `https://investment-arena.vercel.app` and the code on `main` at `c40f24b`. Later sections record the P0/P1 fixes made after that audit. Production has not been redeployed with those fixes yet.

The playtest used the live Vercel app. Results below are from that application, not from an offline simulation.

## Executive assessment

The Arena is a working personal simulator: live Yahoo opening quotes, fictional later sessions, ledger-based trading, and two rival books. It is not production-ready against the stated standard.

Verified strengths:
- Opening prices came from Yahoo Finance and were labeled as live reference quotes.
- Later sessions were labeled fictional.
- Cash, fills, and equity reconciled on the clean three-day book.
- Reopening a game did not regenerate rivals or rewrite orders.
- Combined scores could be recalculated independently and matched the app.

Verified failures:
- Two overlapping Next day requests skipped a session on the live app.
- Production rival decisions ran on the deterministic fallback. OpenRouter was not active.
- SAM explanations named a ticker that SAM had not necessarily traded.
- Fundamentals are seeded model state, not live filings.
- Finnhub and FRED are not connected.

## Architecture

```mermaid
flowchart TD
  UI[Next.js desk UI] --> API[Route handlers]
  API --> Auth[Guest cookie or local identity]
  API --> Game[Game service]
  Game --> Quotes[Yahoo quotes with snapshot fallback]
  Game --> Events[Scenario events or optional AI brief]
  Game --> Prices[Return model]
  Game --> Trade[FIFO fill engine]
  Game --> Rivals[SAM Ltd. and JAS CORP]
  Rivals --> AI[OpenRouter or Ollama]
  Rivals --> Fallback[Deterministic policies]
  Game --> DB[(Postgres or local PGlite)]
  Trade --> Ledger[Immutable transactions]
```

Frontend: App Router pages under `src/app`, desk UI in `src/components/arena`.
Backend: route handlers under `src/app/api`, game logic in `src/lib/game/service.ts`.
Database: users, games, sessions, prices, events, fundamentals, portfolios, cash, lots, positions, orders, executions, transactions, AI decisions, equity points, results, guest sessions.

## Data sources

| Data | Source on the live playtest | Label |
| --- | --- | --- |
| Opening stock prices | Yahoo Finance | Live reference quotes |
| USD/JPY | Yahoo Finance | Used to convert the JPY book |
| Later session prices | Internal return model | Fictional |
| News | Scenario model | Scenario model |
| Fundamentals | Seeded values that evolve with the session | Model state, not filings |
| Finnhub | Not connected | Missing |
| FRED | Not connected | Missing |
| Snapshot fallback | Present in code | Used only if Yahoo fails and every ticker is in the snapshot |

## Three-day live playtest

Requested setup that the app does not have:
- There is no Expert difficulty. The playtest used high volatility and high event intensity.
- The player is the human desk, not JAS CORP. JAS CORP is a rival.
- The rival is SAM Ltd., not SAM Holdings.

Clean game: `e29d2177-89b3-40e5-ab9e-bc0dcabc7946`
Capital: ¥5,000,000. Universe: NVDA, AMD, MRVL, MU, AVGO, TSM. Benchmark: SMH. Sessions: 22–24 Dec 2026.

### Day 1

Yahoo anchors, in JPY: NVDA 22,874.38, AMD 81,661.42, MRVL 28,285.70.
AMD had a company headline: Advanced Micro Devices cuts its operating outlook.
Decision: buy NVDA and MRVL, skip AMD.
Fills:
- BUY 74.318954 NVDA at 22,885.8172, cash −1,700,850
- BUY 45.959619 MRVL at 28,299.8429, cash −1,300,650
Ending cash ¥1,998,500. Slippage, not a fee, caused the extra ¥1,500.

SAM bought NVDA, MU, and TSM. JAS bought NVDA, MU, AVGO, and TSM.

### Day 2

Prices: NVDA −0.21%, AMD +0.65%, MRVL +2.95%, TSM +4.64%.
The Day 1 AMD cut did not force AMD down the next session.
Decision: hold. No new order.
Player equity ¥5,033,376.62.

### Day 3

Broad semiconductor decline. NVDA −6.91%, MRVL −3.32%, SMH −7.89%. Positive AI-spending headlines were still on the tape.
Decision: hold. One-session selloff did not by itself break the NVDA quality thesis, and cash was already about 40% of the book.

### Final comparison

| Book | Ending equity | Return | Max drawdown | Combined score | Rank |
| --- | --- | --- | --- | --- | --- |
| JAS CORP | ¥4,933,271.05 | −1.33% | 2.25% | 48.1 | 1 |
| SAM Ltd. | ¥4,907,216.19 | −1.86% | 2.99% | 46.7 | 2 |
| Player | ¥4,871,779.26 | −2.56% | 3.21% | 45.4 | 3 |

Player cash ¥1,998,500. Holdings: NVDA and MRVL. Realized P/L ¥0. Unrealized P/L −¥128,220.74. Trades: 2. Fees: 0. Slippage: 5 bps each way.

Independent checks:
- Cash = 5,000,000 − 1,700,850 − 1,300,650 = 1,998,500
- Equity = cash + NVDA market value + MRVL market value
- Combined scores recalculated from the stored equity curves matched the app

A first live game, `d638e543-b4d8-4294-963b-dded53264f28`, was discarded for scoring because two concurrent advance requests moved it from session 1 to session 3.

## Scoring model

Weights remain 50% return, 20% risk-adjusted performance, 20% drawdown control, 10% benchmark-relative result.

- Return score: `clamp(50 + totalReturnPct * 2.5)`
- Risk: Sharpe-like annualized mean/stdev of session equity returns when at least two returns exist
- One-session fallback: `sessionReturn * sqrt(252)`. That fallback is scaled return, not volatility. The UI labels it and the risk score stays 50.
- Drawdown score: `clamp(100 - maxDrawdownPct * 4)`
- Benchmark score: `clamp(50 + (portfolioReturn - benchmarkReturn) * 2.5)`

On the live three-day book, every risk-adjusted ratio was negative enough that the old `50 + ratio * 12` formula clamped the 20% risk component to 0 for all three books. The ranking still used return, drawdown, and benchmark. The weightings were not changed. The mapping was later changed to a bounded curve so a short losing path cannot erase the whole risk component.

## Findings

### P0
- Live double advance skipped a session. Status locking did not stop a second request that arrived after the first advance finished.

### P1
- Production AI mode was deterministic. Rival explanations did not say a live model was absent until this audit's later UI change.
- SAM thesis text could name a ticker that was not the order just filled.
- Rival prompts did not include prior decisions.
- Decision schema lacked bull case, bear case, and portfolio implications.
- Fundamentals are not live company filings.
- Position-limit check used post-trade cash plus pre-trade holdings, which understated equity.

### P2
- No named Expert difficulty.
- Markets page has a chart, but company metrics live on News, not beside the chart.
- Trading ticket did not show estimated remaining cash before the later fix.
- Mobile bottom nav is usable; the Next.js development badge overlaps the lower dashboard in local dev. It was not present on the production screenshots.

### P3
- Chart watermark and dense stat cards.

## Fixes implemented after the audit

- Session advance now locks on the current session index and records `advance_locks`.
- The desk sends `fromSessionIndex`. A stale Next day request does not skip ahead.
- Player orders require a client order id. Retries with the same id do not fill twice.
- Position-limit checks use post-trade cash and the new share count.
- Pricing keeps the return model and adds a shared sector shock.
- SAM and JAS theses now name the orders they actually chose.
- Rival prompts include prior decisions and forbid invented future information.
- Fallback decisions are labeled as deterministic fallback.
- Dashboard separates session facts from model interpretation.
- Trading preview shows estimated fill value and remaining cash.

## Verification after the fixes

Executed:
- `npm test`: 14 tests passed
- `npx tsc --noEmit`: passed after Next type generation
- `npm run lint`: passed
- `npm run build`: passed
- Local API playthrough: idempotent retry, concurrent advance, stale advance, insufficient cash, reopen, three-session finish
- Local browser screens at 390, 768, 1366, and 1920: pages loaded, no horizontal overflow

Not executed:
- Redeploy of these fixes to Vercel
- A second live three-day playtest on the patched production app
- OpenRouter calls, because the production playtest never left deterministic mode

## Remaining limitations

- Invite token gate is still in place, as requested, until a later change.
- Finnhub and FRED remain unconnected.
- No short selling, limit orders, or live filings.
- Production still needs a deploy and a fresh live playtest before this can be called production-ready.

## Follow-up

The patched code was later deployed and a second live playtest was run. See `docs/arena-release-validation.md`. The release remains not ready while production rival decisions use the deterministic fallback.
