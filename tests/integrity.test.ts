import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { TEMPLATES, generateModelEvents } from "../src/lib/engines/events";
import { simulateSessionPrices } from "../src/lib/engines/pricing";
import { markToMarket } from "../src/lib/engines/trading";
import { ASSETS } from "../src/lib/universe";
import { sql } from "../src/lib/db";
import { executePortfolioOrder, loadBook, runClaimedRivalTurn } from "../src/lib/game/service";
import { seedFundamentals } from "../src/lib/fundamentals";
import { applyOwnerAction, recordGoogleSignIn } from "../src/lib/access-control";
import { assertCursorAppIdAllowed, usesGoogleAccess } from "../src/lib/owner";
import { guestMode } from "../src/lib/access";

const assets = ASSETS.filter((asset) => ["NVDA", "AMD"].includes(asset.ticker));

describe("generator version and news sign", () => {
  it("keeps old-version event magnitudes reproducible and new-version signs aligned with templates", () => {
    const seeds = ["seed-a", "seed-b", "seed-c", "seed-d"];
    for (const seed of seeds) {
      const oldEvents = generateModelEvents({
        seed,
        sessionIndex: 1,
        scenarioId: "ai-boom",
        assets,
        intensity: "high",
        generatorVersion: 1,
      });
      const again = generateModelEvents({
        seed,
        sessionIndex: 1,
        scenarioId: "ai-boom",
        assets,
        intensity: "high",
        generatorVersion: 1,
      });
      expect(again.map((event) => event.magnitude)).toEqual(oldEvents.map((event) => event.magnitude));

      const nextEvents = generateModelEvents({
        seed,
        sessionIndex: 1,
        scenarioId: "ai-boom",
        assets,
        intensity: "high",
        generatorVersion: 2,
      });
      for (const event of nextEvents) {
        const template = Object.values(TEMPLATES)
          .flat()
          .find((item) => item.headline === event.headline);
        if (template) expect(Math.sign(event.magnitude)).toBe(template.sign);
        if (event.headline.includes("raises")) expect(event.magnitude).toBeGreaterThan(0);
        if (event.headline.includes("cuts")) expect(event.magnitude).toBeLessThan(0);
      }
    }
  });

  it("gives each stock its own company headline in generator version 3", () => {
    const universe = ASSETS.filter((asset) => ["NVDA", "AMD", "INTC", "AVGO"].includes(asset.ticker));
    const events = generateModelEvents({
      seed: "stock-news",
      sessionIndex: 1,
      scenarioId: "custom-hybrid",
      assets: universe,
      intensity: "medium",
      generatorVersion: 3,
    });
    const company = events.filter((event) => event.scope === "company");
    expect(company).toHaveLength(universe.length);
    const headlines = company.map((event) => event.headline);
    expect(new Set(headlines).size).toBe(headlines.length);
    for (const asset of universe) {
      const own = company.find((event) => event.exposures.some((row) => row.ticker === asset.ticker && row.exposure === 1));
      expect(own?.headline.includes(asset.name)).toBe(true);
      expect(own?.summary.includes(asset.ticker)).toBe(true);
      expect(Math.sign(own?.magnitude ?? 0)).toBe(own?.sentiment === "positive" ? 1 : -1);
    }
  });

  it("replays old-version prices from the same seed and events", () => {
    const events = generateModelEvents({
      seed: "replay-seed",
      sessionIndex: 1,
      scenarioId: "bull-market",
      assets,
      intensity: "medium",
      generatorVersion: 1,
    });
    const first = simulateSessionPrices({
      seed: "replay-seed",
      sessionIndex: 1,
      scenarioId: "bull-market",
      volatility: "medium",
      eventIntensity: "medium",
      assets,
      previousCloses: { NVDA: 100, AMD: 100 },
      events,
    });
    const second = simulateSessionPrices({
      seed: "replay-seed",
      sessionIndex: 1,
      scenarioId: "bull-market",
      volatility: "medium",
      eventIntensity: "medium",
      assets,
      previousCloses: { NVDA: 100, AMD: 100 },
      events: generateModelEvents({
        seed: "replay-seed",
        sessionIndex: 1,
        scenarioId: "bull-market",
        assets,
        intensity: "medium",
        generatorVersion: 1,
      }),
    });
    expect(second.bars.map((bar) => bar.close)).toEqual(first.bars.map((bar) => bar.close));
  });
});

describe("cursor app id production guard", () => {
  it("throws in production, allows preview, and leaves unset behaviour unchanged", () => {
    vi.stubEnv("CURSOR_APP_ID", "grok-app");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => assertCursorAppIdAllowed()).toThrow(/CURSOR_APP_ID/);
    expect(() => usesGoogleAccess()).toThrow(/CURSOR_APP_ID/);
    expect(() => guestMode()).toThrow(/CURSOR_APP_ID/);

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(() => assertCursorAppIdAllowed()).not.toThrow();
    expect(usesGoogleAccess()).toBe(false);

    vi.stubEnv("CURSOR_APP_ID", undefined);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    expect(usesGoogleAccess()).toBe(true);
    vi.unstubAllEnvs();
  });
});

async function seedBook() {
  const gameId = randomUUID();
  const sessionId = randomUUID();
  const portfolioId = randomUUID();
  await sql(
    `insert into games (
      id, owner_sub, owner_stage, name, status, scenario, base_currency, starting_capital,
      start_date, end_date, current_session_index, volatility, event_intensity, market_conditions_mode,
      benchmark_ticker, max_position_pct, allow_fractional, seed, generator_version, data_source, data_note, ai_mode
    ) values ($1,'tester','production','Integrity','active','bull-market','USD',100000,'2026-12-22','2026-12-24',0,'medium','medium','manual','QQQ',20,true,'seed',2,'yahoo','test','deterministic')`,
    [gameId],
  );
  await sql(
    `insert into market_sessions (id, game_id, session_index, session_date, status, input_state, output_state, market_return)
     values ($1,$2,0,'2026-12-22','open','{}','{}',0)`,
    [sessionId, gameId],
  );
  await sql(`insert into game_assets (game_id, ticker, name, asset_type, sector, beta) values ($1,'NVDA','NVIDIA','stock','Semiconductors',1.2)`, [gameId]);
  await sql(
    `insert into market_prices (game_id, session_id, ticker, open, high, low, close, volume, previous_close, components)
     values ($1,$2,'NVDA',100,100,100,100,0,100,'{}')`,
    [gameId, sessionId],
  );
  await sql(`insert into portfolios (id, game_id, participant, display_name) values ($1,$2,'player','You')`, [portfolioId, gameId]);
  await sql(`insert into cash_balances (portfolio_id, currency, amount) values ($1,'USD',100000)`, [portfolioId]);
  await sql(
    `insert into transactions (id, game_id, portfolio_id, entry_type, quantity_delta, cash_delta, realized_pnl, memo)
     values ($1,$2,$3,'OPENING_CASH',0,100000,0,'open')`,
    [randomUUID(), gameId, portfolioId],
  );
  return { gameId, sessionId, portfolioId };
}

describe("ledger and position integrity", () => {
  it("throws when cash does not reconcile with the ledger", async () => {
    const book = await seedBook();
    await sql(`update cash_balances set amount = 1 where portfolio_id = $1`, [book.portfolioId]);
    await expect(loadBook(book.portfolioId, { NVDA: 100 }, 100000)).rejects.toThrow(book.portfolioId);
  });

  it("uses the last recorded price when the current price map is missing a ticker", async () => {
    const book = await seedBook();
    await sql(`update cash_balances set amount = 90000 where portfolio_id = $1`, [book.portfolioId]);
    await sql(
      `insert into transactions (id, game_id, portfolio_id, entry_type, ticker, quantity_delta, cash_delta, realized_pnl, memo)
       values ($1,$2,$3,'BUY','NVDA',100,-10000,0,'buy')`,
      [randomUUID(), book.gameId, book.portfolioId],
    );
    await sql(`insert into positions (portfolio_id, ticker, quantity, average_cost) values ($1,'NVDA',100,100)`, [book.portfolioId]);
    const loaded = await loadBook(book.portfolioId, {}, 100000);
    expect(loaded.positions[0]?.price).toBe(100);
  });

  it("records a rejected rival order with its reason on the decision", async () => {
    const book = await seedBook();
    const samId = randomUUID();
    await sql(`insert into portfolios (id, game_id, participant, display_name) values ($1,$2,'sam','SAM Ltd.')`, [samId, book.gameId]);
    await sql(`insert into cash_balances (portfolio_id, currency, amount) values ($1,'USD',100000)`, [samId]);
    await sql(
      `insert into transactions (id, game_id, portfolio_id, entry_type, quantity_delta, cash_delta, realized_pnl, memo)
       values ($1,$2,$3,'OPENING_CASH',0,100000,0,'open')`,
      [randomUUID(), book.gameId, samId],
    );
    const fundamentals = seedFundamentals("NVDA", "stock");
    await sql(
      `insert into company_fundamentals (
        game_id, session_id, ticker, revenue_growth, gross_margin, operating_margin, fcf_margin, debt_to_cash, pe_ratio, analyst_revision
      ) values ($1,$2,'NVDA',$3,$4,$5,$6,$7,$8,$9)`,
      [
        book.gameId,
        book.sessionId,
        fundamentals.revenueGrowth,
        fundamentals.grossMargin,
        fundamentals.operatingMargin,
        fundamentals.fcfMargin,
        fundamentals.debtToCash,
        fundamentals.peRatio,
        fundamentals.analystRevision,
      ],
    );
    await sql(`delete from market_prices where session_id = $1`, [book.sessionId]);
    await runClaimedRivalTurn(
      book.gameId,
      book.sessionId,
      "sam",
      {
        id: book.gameId,
        starting_capital: "100000",
        max_position_pct: "20",
        allow_fractional: true,
        scenario: "bull-market",
        volatility: "medium",
        benchmark_ticker: "QQQ",
      } as never,
      samId,
    );
    const rows = await sql<{ decision: { rejectedOrders?: { ticker: string; reason: string }[]; thesis?: string } | string }>(
      `select decision from ai_decisions where portfolio_id = $1`,
      [samId],
    );
    const decision = typeof rows[0]?.decision === "string" ? JSON.parse(rows[0].decision) : rows[0]?.decision;
    expect(decision?.rejectedOrders?.length ?? 0).toBeGreaterThan(0);
    expect(decision?.rejectedOrders?.[0]?.reason).toMatch(/price|tradable|rejected|limit|cash|zero/i);
    expect(decision?.thesis ?? "").not.toMatch(/buy NVDA/i);
  });

  it("rejects a later buy that would exceed the position cap", async () => {
    const book = await seedBook();
    const game = {
      id: book.gameId,
      max_position_pct: "20",
      allow_fractional: true,
    };
    await executePortfolioOrder({
      game: game as never,
      sessionId: book.sessionId,
      portfolioId: book.portfolioId,
      ticker: "NVDA",
      side: "buy",
      quantity: 120,
    });
    await expect(
      executePortfolioOrder({
        game: game as never,
        sessionId: book.sessionId,
        portfolioId: book.portfolioId,
        ticker: "NVDA",
        side: "buy",
        quantity: 180,
      }),
    ).rejects.toThrow(/limit/);
  });

  it("throws from markToMarket when a held ticker has no price", () => {
    expect(() => markToMarket(1000, [{ ticker: "NVDA", quantity: 1, averageCost: 100 }], {})).toThrow(/NVDA/);
  });
});

describe("rejection reasons", () => {
  it("stores a reason and stores null for an empty reason", async () => {
    const suffix = randomUUID();
    vi.stubEnv("ARENA_OWNER_EMAIL", `owner-${suffix}@example.com`);
    const owner = await recordGoogleSignIn({
      googleSub: `owner-${suffix}`,
      email: `owner-${suffix}@example.com`,
      emailVerified: true,
      displayName: "Owner",
    });
    const first = await recordGoogleSignIn({
      googleSub: `reject-${suffix}`,
      email: `reject-${suffix}@example.com`,
      emailVerified: true,
      displayName: "Reject",
    });
    const second = await recordGoogleSignIn({
      googleSub: `empty-${suffix}`,
      email: `empty-${suffix}@example.com`,
      emailVerified: true,
      displayName: "Empty",
    });
    await applyOwnerAction({ actor: owner, requestId: first.requestId, action: "reject", reason: "Not a fit" });
    await applyOwnerAction({ actor: owner, requestId: second.requestId, action: "reject", reason: "   " });
    const rows = await sql<{ id: string; rejection_reason: string | null }>(
      `select id, rejection_reason from access_requests where id in ($1, $2)`,
      [first.requestId, second.requestId],
    );
    expect(rows.find((row) => row.id === first.requestId)?.rejection_reason).toBe("Not a fit");
    expect(rows.find((row) => row.id === second.requestId)?.rejection_reason).toBeNull();
    vi.unstubAllEnvs();
  });
});
