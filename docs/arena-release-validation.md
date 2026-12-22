# AI Investment Arena — release validation

Date: 22 December 2026

## A. Executive summary

This pass re-checked the previous audit, the undeployed PR fixes, and the live Vercel app. The earlier session-skip bug was real on the old production build. The patched code is now deployed from `jasurshokirov/investment-arena` commit `2f64042781c7c6357b4abe9c65554cdbf6cebcd8`.

Fixed and retested:
- Concurrent Next day requests no longer skip a session.
- Short games score realized session volatility and downside deviation without annualizing.
- SAM and JAS CORP now have distinct deterministic strategies, and their theses name the orders they chose.
- The live three-day book reconciled.

Still incomplete:
- Production has no `OPENROUTER_API_KEY`, so rival decisions used the deterministic fallback. That fallback is labeled.
- Preview deployments fail because preview has no Postgres URL.
- Finnhub and FRED remain unconnected.
- Interrupted-advance recovery and cross-user advance were not fully exercised on production.

Release recommendation: **NOT READY**.

The patched app is live and the second playtest ran, but the mandatory AI criterion is not met while production never calls a model provider.

## B. Technical audit

Architecture is unchanged: Next.js desk, route handlers, game service, Yahoo opening quotes, return-based prices, FIFO ledger, SAM Ltd. and JAS CORP.

Database migrations: `001` through `005`. `005` changes `advance_locks` to a primary key of `(game_id, from_session_index)`.

Deployed versus local at the start of this pass:
- Live production was still the pre-fix build.
- Local branch `cursor/arena-audit-p0-p1-256a` already contained the first fix set.
- After this pass, production commit is `2f64042`.

Baseline classification before this pass's new edits:
- Trading ledger: working and verified on the first live playtest.
- Session advance on production: broken under concurrency.
- Session advance on the local fix branch: working but insufficiently tested.
- Scoring: partially implemented. The 20% risk component could collapse, and the metric was annualized.
- OpenRouter: implemented, not active in production.
- Deterministic fallback: working, previously easy to confuse with model output.
- Finnhub/FRED: missing.
- Invite gate: working and left in place.

## C. Defect register

| ID | Severity | Description | Root cause | Fix | Test | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | P0 | Overlapping Next day skipped a session | Status lock released before a late request re-read the game | Conditional update on session index, `advance_locks`, required `fromSessionIndex` | Local 10-way burst; live 10-way burst | Fixed and verified |
| D2 | P0 | Interrupted advance could leave rivals or the session index unfinished | Session write and rival turns were separate | Existing next session now completes rival turns and equity before returning | Code inspection; not crash-injected on production | Partially verified |
| D3 | P1 | Risk component clamped to 0 | `50 + sharpe * 12` | Short-horizon vol and downside score | Synthetic portfolios A-E | Fixed and verified |
| D4 | P1 | One-day risk was scaled return | `return * sqrt(252)` fallback | One-session history is labeled insufficient; risk score stays 50 | Unit test | Fixed and verified |
| D5 | P1 | Production AI unused | No OpenRouter key on Vercel | Fallback labeled `deterministic-fallback` | Live playtest `aiMode` | Open |
| D6 | P1 | SAM thesis could name an untraded ticker | Thesis used the top score, not the orders | Thesis lists chosen orders | Live day-1 thesis | Fixed and verified |
| D7 | P1 | Rivals lacked prior thesis memory | Prompt/context omitted history | Prior decisions and previous thesis included | Live day-2 SAM thesis | Fixed and verified |
| D8 | P2 | Preview deploy fails | Preview env has no database URL | None in this pass | Vercel preview log | Open |
| D9 | P2 | Finnhub/FRED absent | Never wired | Labels remain explicit | Live data note | Open, accepted |

## D. Scoring documentation

Weights remain 50/20/20/10.

- Return score: `clamp(50 + totalReturnPct * 2.5)`
- Risk score, when at least two session returns exist: `clamp(100 - realizedVolatilityPct * 6 - downsideDeviationPct * 4)`
- Realized volatility: sample standard deviation of session equity returns, in percent, not annualized
- Downside deviation: root-mean-square of negative session returns, in percent
- Drawdown score: `clamp(100 - maxDrawdownPct * 4)`
- Benchmark score: `clamp(50 + benchmarkRelativePct * 2.5)`
- Fewer than two session returns: risk method `insufficient-history`, risk score 50

Synthetic results from `tests/trading.test.ts`:

| Book | Realized vol | Risk score | Return |
| --- | ---: | ---: | ---: |
| Conservative | lower than aggressive | higher than aggressive | small positive |
| Aggressive | higher | lower | larger and noisier |
| Losing | n/a | n/a | negative, higher downside than stable |
| Stable | low | higher than aggressive | near zero |
| Cash | 0 | 100 | 0 |

The live three-day books no longer share a zero risk component:
- Player risk score 92.6, realized vol 1.15%
- SAM risk score 90.1, realized vol 1.42%
- JAS risk score 93.4, realized vol 0.92%

## E. AI rival documentation

SAM is a momentum and revision desk. It weights recent return and analyst revision more heavily, takes profits after a stretched gain, and refuses new buys when the shared tape is weak.

JAS CORP is a quality and valuation desk. It penalizes chasing a one-day rise without event support, and it keeps name, sector, and cash limits.

Both receive current prices, events, fundamentals, cash, positions, and their own prior decisions. They do not receive future prices or the player's orders.

On the live playtest, `aiMode` was `deterministic-fallback`. Day 1 SAM bought NVDA, TSM, and MU and said so. Day 2 SAM bought AMD and cited the previous thesis. JAS held on day 2. That is distinct behavior, not proof of model intelligence.

## F. Playtest report

Second live game: `8f1ec20f-f531-41d1-9d9c-55f5aca00d38`
Configuration: ¥5,000,000, JPY, high volatility, high event intensity, NVDA AMD MRVL MU AVGO TSM, benchmark SMH, sessions 22-24 Dec 2026.
No Expert mode exists. High volatility was not labeled Expert.

Day 1:
- Yahoo anchors: NVDA ¥22,877.64, AMD ¥81,673.04, MRVL ¥28,289.73
- Bought 74.308364 NVDA at 22,889.0788 and 15.917125 AMD at 81,713.8765
- Cash after buys: ¥1,998,500.01

Day 2:
- NVDA cut its operating outlook and fell 2.43%. AMD rose 2.47%.
- Sold 37.154182 NVDA at 22,309.6824, realized P/L −¥21,527

Day 3:
- Held. AMD outlook raise. Ending equity ¥5,060,231.82

| Metric | Previous live test | Patched live test |
| --- | ---: | ---: |
| Player return | −2.56% | +1.20% |
| SAM return | −1.86% | +1.03% |
| JAS return | −1.33% | +0.55% |
| Player drawdown | 3.21% | 0.19% |
| SAM drawdown | 2.99% | 0.47% |
| JAS drawdown | 2.25% | 0.37% |
| Player score | 45.4 | 71.3 |
| SAM score | 46.7 | 70.4 |
| JAS score | 48.1 | 70.4 |

A better three-day return is not evidence that the model is better. The useful comparison is that sessions advanced once, books reconciled, and scores separated risk.

Live concurrency: ten advance requests from session 0 returned either the in-progress session 0 view or session 1. The committed book ended on session 1, with two price rows, not three.

## G. Accounting report

Live cash identity:
`5,000,000 - 1,700,850 - 1,300,649.99 + 828,898 = 2,827,398.01`

Live equity identity:
`2,827,398.01 + 1,364,017.28 + 868,816.53 = 5,060,231.82`

Local checks:
- Duplicate client order id did not fill twice.
- Two concurrent oversized buys were rejected and cash stayed reconciled.
- Unit tests cover FIFO, fractional shares, and ledger reconstruction.

## H. Deployment report

- Branch: `main`
- Commit: `2f64042781c7c6357b4abe9c65554cdbf6cebcd8`
- GitHub: `jasurshokirov/investment-arena`
- Production deployment: `investment-arena-dbzoyci8g-jasurs.vercel.app`
- Alias: `https://investment-arena.vercel.app`
- Build: Ready
- Production verification: missing `fromSessionIndex` returns 400; game create, orders, concurrent advance, finish, and reopen succeeded
- Preview deployment failed: `migrate: connect a PostgreSQL database before deploying to Vercel`

## I. Remaining risks

- No production model provider, so rival quality is the deterministic policy only.
- Crash recovery for a stuck `advancing` game is implemented with a 120-second stale lock, but a killed process was not injected on production.
- A second signed-in user advancing someone else's game was not tested on production. Ownership checks exist in `loadOwnedGame`.
- Preview environments cannot migrate without database variables.
- Invite access remains required.
- Fundamentals are still seeded model state.
- Three sessions are too few for a stable volatility estimate. The UI says so.

## Verification executed

- `npm test`: 15 passed
- `npx tsc --noEmit`: passed
- `npm run lint`: passed
- `npm run build`: passed
- Local API: missing session index rejected; 10 concurrent advances committed one session; stale retry did not skip; double finish completed once
- Live API and second three-day playtest on the patched production deployment
