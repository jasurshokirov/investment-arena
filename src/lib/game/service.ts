import { randomUUID } from "node:crypto";
import { completeJson, extractJson, aiConfigured } from "../ai/provider";
import { marketBriefSchema, samDecisionSchema, type SamDecision } from "../ai/schemas";
import { sql, withTransaction } from "../db";
import { convertPrice, loadStartingQuotes } from "../data/quotes";
import { addTradingDays, todayUtc, tradingDaysInclusive } from "../engines/calendar";
import { CURRENT_GENERATOR_VERSION, generateModelEvents, type GeneratedEvent } from "../engines/events";
import { normalizeLanguage } from "../i18n";
import { localizeAnalysis, localizeDeskText, localizeEvents, localizeMacro, localizeOpeningMacro } from "../news-ja";
import { openingBars, simulateSessionPrices } from "../engines/pricing";
import { analyzePlayer } from "../engines/analysis";
import { decideJas } from "../engines/jas";
import { decideSamDeterministic } from "../engines/sam";
import { maxDrawdownPct, scorePortfolio } from "../engines/scoring";
import {
  executeFill,
  markToMarket,
  reconstructFromLedger,
  TradeError,
  type LedgerEntry,
  type Lot,
} from "../engines/trading";
import { evolveFundamentals, seedFundamentals, type Fundamentals } from "../fundamentals";
import { D, money, num } from "../money";
import { getScenario } from "../scenarios";
import { assetOrGeneric, lookupAsset, normalizeTicker } from "../universe";
import type { CreateGameInput, GameView, PublicPosition, SamAction } from "./types";

type Viewer = { sub: string; stage: string; name: string };

function id(): string {
  return randomUUID();
}

function n(value: unknown): number {
  return Number(value);
}

function isoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const text = String(value);
  const match = text.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  throw new Error(`Invalid date value: ${text}`);
}

export async function ensureUser(viewer: Viewer): Promise<void> {
  await sql(
    `insert into users (id, stage, display_name) values ($1, $2, $3)
     on conflict (id) do update set display_name = excluded.display_name`,
    [viewer.sub, viewer.stage, viewer.name],
  );
}

export async function listGames(viewer: Viewer) {
  await ensureUser(viewer);
  return sql<{
    id: string;
    name: string;
    status: string;
    scenario: string;
    session_index: number;
    updated_at: string;
  }>(
    `select id, name, status, scenario, current_session_index as session_index, updated_at
     from games where owner_sub = $1 and owner_stage = $2
     order by updated_at desc limit 20`,
    [viewer.sub, viewer.stage],
  );
}

export async function createGame(viewer: Viewer, input: CreateGameInput): Promise<string> {
  await ensureUser(viewer);
  const active = await sql<{ id: string }>(
    `select id from games where owner_sub = $1 and owner_stage = $2 and status in ('active', 'advancing') limit 1`,
    [viewer.sub, viewer.stage],
  );
  if (active[0]) {
    throw new Error("Finish or close the active competition before starting another.");
  }

  const tickers = [...new Set(input.tickers.map((ticker) => normalizeTicker(ticker)).filter(Boolean))] as string[];
  if (tickers.length < 2 || tickers.length > 16) {
    throw new Error("Choose between 2 and 16 instruments.");
  }
  const benchmark = normalizeTicker(input.benchmarkTicker);
  if (!benchmark) throw new Error("Choose a valid benchmark.");
  const needed = [...new Set([...tickers, benchmark])];
  const historical = input.startDate < todayUtc();
  const bundle = await loadStartingQuotes(needed, input.startDate, historical, input.baseCurrency === "JPY");
  const days = tradingDaysInclusive(input.startDate, input.endDate);
  if (days.length < 3 || days.length > 40) {
    throw new Error("Choose a trading window of 3 to 40 sessions.");
  }

  const gameId = id();
  const sessionId = id();
  const playerPortfolio = id();
  const samPortfolio = id();
  const jasPortfolio = id();
  const seed = id();
  const fx = input.baseCurrency === "JPY" ? bundle.fxUsdJpy : 1;
  const assets = tickers.map((ticker) => assetOrGeneric(ticker, bundle.quotes[ticker]?.name));
  const closes: Record<string, number> = {};
  for (const ticker of needed) {
    closes[ticker] = convertPrice(bundle.quotes[ticker].price, input.baseCurrency, bundle.fxUsdJpy);
  }

  const language = normalizeLanguage(input.language);
  const bars = openingBars(
    [...assets, assetOrGeneric(benchmark)],
    closes,
  );
  const fundamentals = assets.map((asset) => seedFundamentals(asset.ticker, asset.assetType));
  const openingEvents = localizeEvents(
    generateModelEvents({
      seed,
      sessionIndex: 0,
      scenarioId: input.scenario,
      assets,
      intensity: input.eventIntensity,
      generatorVersion: CURRENT_GENERATOR_VERSION,
      fundamentals,
    }),
    language,
  );

  await withTransaction(async (tx) => {
    await tx.query(
      `insert into games (
        id, owner_sub, owner_stage, name, status, scenario, base_currency, starting_capital,
        start_date, end_date, current_session_index, volatility, event_intensity, market_conditions_mode,
        benchmark_ticker, max_position_pct, allow_fractional, seed, fx_rate, data_source, data_as_of, data_note, ai_mode, generator_version, ui_language
      ) values ($1,$2,$3,$4,'active',$5,$6,$7,$8,$9,0,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [
        gameId,
        viewer.sub,
        viewer.stage,
        input.name,
        input.scenario,
        input.baseCurrency,
        input.startingCapital,
        days[0],
        days[days.length - 1],
        input.volatility,
        input.eventIntensity,
        input.marketConditionsMode,
        benchmark,
        input.maxPositionPct,
        input.allowFractional,
        seed,
        fx,
        bundle.source,
        bundle.asOf,
        bundle.note,
        aiConfigured() ? "openrouter-or-local" : "deterministic-fallback",
        CURRENT_GENERATOR_VERSION,
        language,
      ],
    );

    for (const asset of [...assets, assetOrGeneric(benchmark)]) {
      await tx.query(
        `insert into game_assets (game_id, ticker, name, asset_type, sector, beta)
         values ($1,$2,$3,$4,$5,$6) on conflict do nothing`,
        [gameId, asset.ticker, asset.name, asset.assetType, asset.sector, asset.beta],
      );
    }

    await tx.query(
      `insert into market_sessions (id, game_id, session_index, session_date, status, input_state, output_state, market_return)
       values ($1,$2,0,$3,'open',$4,$5,0)`,
      [
        sessionId,
        gameId,
        days[0],
        JSON.stringify({ source: bundle.source, quotes: closes, startDate: days[0] }),
        JSON.stringify({ prices: closes, events: openingEvents }),
      ],
    );

    for (const bar of bars) {
      await tx.query(
        `insert into market_prices (game_id, session_id, ticker, open, high, low, close, volume, previous_close, components)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          gameId,
          sessionId,
          bar.ticker,
          bar.open,
          bar.high,
          bar.low,
          bar.close,
          bar.volume,
          bar.previousClose,
          JSON.stringify(bar.components),
        ],
      );
    }

    for (const event of openingEvents) {
      await tx.query(
        `insert into market_events (id, game_id, session_id, scope, headline, summary, magnitude, exposures, source, category, sentiment, duration_sessions, impact)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [id(), gameId, sessionId, event.scope, event.headline, event.summary, event.magnitude, JSON.stringify(event.exposures), event.source, event.category ?? "market", event.sentiment ?? "mixed", event.durationSessions ?? 1, event.magnitude],
      );
    }

    for (const row of fundamentals) {
      await insertFundamentals(tx, gameId, sessionId, row);
    }

    await tx.query(`insert into macro_snapshots (game_id, session_id, payload) values ($1,$2,$3)`, [
      gameId,
      sessionId,
      JSON.stringify({
        scenario: getScenario(input.scenario).name,
        summary: localizeOpeningMacro(
          input.scenario,
          language,
          `${getScenario(input.scenario).description} Starting conditions are anchored to ${bundle.source === "yahoo" ? "live reference quotes" : "the labeled reference snapshot"}.`,
          bundle.source === "yahoo",
        ),
        dataNote: bundle.note,
      }),
    ]);

    for (const [portfolioId, participant, name] of [
      [playerPortfolio, "player", viewer.name || "You"],
      [samPortfolio, "sam", "SAM Ltd."],
      [jasPortfolio, "jas", "JAS CORP"],
    ] as const) {
      await tx.query(
        `insert into portfolios (id, game_id, participant, display_name) values ($1,$2,$3,$4)`,
        [portfolioId, gameId, participant, name],
      );
      await tx.query(`insert into cash_balances (portfolio_id, currency, amount) values ($1,$2,$3)`, [
        portfolioId,
        input.baseCurrency,
        input.startingCapital,
      ]);
      await tx.query(
        `insert into transactions (id, game_id, portfolio_id, session_id, entry_type, cash_delta, memo)
         values ($1,$2,$3,$4,'OPENING_CASH',$5,'Starting capital')`,
        [id(), gameId, portfolioId, sessionId, input.startingCapital],
      );
      await tx.query(
        `insert into equity_points (game_id, portfolio_id, session_id, session_index, equity) values ($1,$2,$3,0,$4)`,
        [gameId, portfolioId, sessionId, input.startingCapital],
      );
    }
  });

  await runCompetitorTurns(gameId, sessionId);
  await snapshotRisk(gameId, sessionId);
  return gameId;
}

export async function placeOrder(
  viewer: Viewer,
  gameId: string,
  input: { ticker: string; side: "buy" | "sell"; quantity?: number; notional?: number; clientOrderId?: string },
): Promise<void> {
  const game = await loadOwnedGame(viewer, gameId);
  if (game.status !== "active") throw new Error("Trading is closed for this session.");
  const ticker = normalizeTicker(input.ticker);
  if (!ticker) throw new Error("Invalid ticker.");
  if (!(await isUniverseTicker(gameId, ticker))) {
    throw new Error("That instrument is not in this competition.");
  }

  const session = await currentSession(gameId);
  const priceRow = await sql<{ close: string }>(
    `select close from market_prices where session_id = $1 and ticker = $2`,
    [session.id, ticker],
  );
  if (!priceRow[0]) throw new Error("No session price is available for that instrument.");
  const marketPrice = n(priceRow[0].close);
  let quantity = input.quantity;
  if ((quantity == null || quantity <= 0) && input.notional && input.notional > 0) {
    quantity = input.notional / marketPrice;
  }
  if (!quantity || !Number.isFinite(quantity) || quantity <= 0) throw new Error("Enter a quantity or cash amount.");
  if (!input.clientOrderId) throw new Error("This order is missing a client order id.");

  const portfolio = await portfolioByParticipant(gameId, "player");
  await executePortfolioOrder({
    game,
    sessionId: session.id,
    portfolioId: portfolio.id,
    ticker,
    side: input.side,
    quantity,
    clientOrderId: input.clientOrderId,
  });
  await refreshPlayerEquity(gameId, session.id, portfolio.id);
}

export async function advanceGame(viewer: Viewer, gameId: string, fromSessionIndex?: number): Promise<GameView> {
  let game = await loadOwnedGame(viewer, gameId);
  if (game.status === "completed") return getGameView(viewer, gameId);
  if (fromSessionIndex == null) throw new Error("This advance request is missing the current session index.");
  if (game.status === "advancing") {
    await recoverInterruptedAdvance(gameId);
    game = await loadOwnedGame(viewer, gameId);
    if (game.status === "advancing") return getGameView(viewer, gameId);
  }
  if (game.status !== "active") throw new Error("This competition cannot advance.");
  if (fromSessionIndex !== game.current_session_index) {
    return getGameView(viewer, gameId);
  }

  const days = tradingDaysInclusive(isoDate(game.start_date), isoDate(game.end_date));
  const nextIndex = game.current_session_index + 1;
  if (nextIndex >= days.length) {
    await finishGame(gameId);
    return getGameView(viewer, gameId);
  }

  const existing = await sql<{ id: string }>(
    `select id from market_sessions where game_id = $1 and session_index = $2`,
    [gameId, nextIndex],
  );
  if (existing[0]) {
    await completeOpenedSession(gameId, existing[0].id, nextIndex);
    return getGameView(viewer, gameId);
  }

  const locked = await sql<{ id: string }>(
    `update games set status = 'advancing', error_message = null, updated_at = now()
     where id = $1 and status = 'active' and current_session_index = $2 returning id`,
    [gameId, game.current_session_index],
  );
  if (!locked[0]) return getGameView(viewer, gameId);

  const claimed = await sql<{ game_id: string }>(
    `insert into advance_locks (game_id, from_session_index)
     values ($1, $2)
     on conflict do nothing
     returning game_id`,
    [gameId, game.current_session_index],
  );
  if (!claimed[0]) {
    await sql(`update games set status = 'active', updated_at = now() where id = $1 and status = 'advancing'`, [gameId]);
    return getGameView(viewer, gameId);
  }

  try {
    const previous = await currentSession(gameId);
    await sql(`update market_sessions set status = 'closed' where id = $1`, [previous.id]);

    const assets = await sql<{
      ticker: string;
      name: string;
      asset_type: "stock" | "etf";
      sector: string;
      beta: string;
    }>(`select ticker, name, asset_type, sector, beta from game_assets where game_id = $1`, [gameId]);
    const tradable = assets.filter((asset) => asset.ticker !== game.benchmark_ticker || assets.some((row) => row.ticker === asset.ticker));
    const previousPrices = await sql<{ ticker: string; close: string }>(
      `select ticker, close from market_prices where session_id = $1`,
      [previous.id],
    );
    const previousCloses = Object.fromEntries(previousPrices.map((row) => [row.ticker, n(row.close)]));
    const universe = assets.map((asset) => ({
      ticker: asset.ticker,
      name: asset.name,
      assetType: asset.asset_type,
      sector: asset.sector,
      beta: n(asset.beta),
    }));
    const playable = new Set(
      (
        await sql<{ ticker: string }>(`select distinct ticker from company_fundamentals where game_id = $1`, [gameId])
      ).map((row) => row.ticker),
    );

    const language = normalizeLanguage(game.ui_language);
    const priorFacts = await sql<{ ticker: string; revenue_growth: string; operating_margin: string; analyst_revision: string }>(
      `select ticker, revenue_growth, operating_margin, analyst_revision from company_fundamentals where session_id = $1`,
      [previous.id],
    );
    let events: GeneratedEvent[] = localizeEvents(
      generateModelEvents({
        seed: game.seed,
        sessionIndex: nextIndex,
        scenarioId: game.scenario,
        assets: universe.filter((asset) => playable.has(asset.ticker)),
        intensity: game.event_intensity as "low" | "medium" | "high",
        generatorVersion: game.generator_version ?? 1,
        fundamentals: priorFacts.map((row) => ({
          ticker: row.ticker,
          revenueGrowth: n(row.revenue_growth),
          operatingMargin: n(row.operating_margin),
          analystRevision: n(row.analyst_revision),
        })),
      }),
      language,
    );
    const companyEvents = events.filter((event) => event.scope === "company");
    let marketBias: number | undefined;
    let macroSummary = localizeMacro(
      game.scenario,
      nextIndex + 1,
      language,
      `${getScenario(game.scenario).description} Session ${nextIndex + 1} continues from the opening market.`,
    );
    let aiMode = game.ai_mode;

    if (game.market_conditions_mode === "ai") {
      const brief = await generateAiBrief({
        scenario: game.scenario,
        sessionDate: days[nextIndex],
        assets: universe,
        previousCloses,
        events,
        language,
      });
      if (brief) {
        events = [
          ...brief.events
            .filter((event) => event.scope !== "company")
            .map((event) => ({
              ...event,
              source: "ai" as const,
              category: event.category ?? "market",
              sentiment: event.sentiment ?? (event.magnitude >= 0 ? "positive" : "negative"),
              durationSessions: event.durationSessions ?? 2,
            })),
          ...companyEvents,
        ];
        marketBias = brief.marketBias;
        macroSummary = brief.macroSummary;
        aiMode = brief.model;
      }
    }

    const priced = simulateSessionPrices({
      seed: game.seed,
      sessionIndex: nextIndex,
      scenarioId: game.scenario,
      volatility: game.volatility as "low" | "medium" | "high",
      eventIntensity: game.event_intensity as "low" | "medium" | "high",
      assets: universe,
      previousCloses,
      events: await pricingEvents(gameId, nextIndex, events),
      marketBiasOverride: marketBias,
    });

    const sessionId = id();
    const priorFundamentals = await sql<{
      ticker: string;
      revenue_growth: string;
      gross_margin: string;
      operating_margin: string;
      fcf_margin: string;
      debt_to_cash: string;
      pe_ratio: string;
      analyst_revision: string;
    }>(`select * from company_fundamentals where session_id = $1`, [previous.id]);

    await withTransaction(async (tx) => {
      const clash = await tx.query<{ id: string }>(
        `select id from market_sessions where game_id = $1 and session_index = $2`,
        [gameId, nextIndex],
      );
      if (clash.rows[0]) return;

      await tx.query(
        `insert into market_sessions (id, game_id, session_index, session_date, status, input_state, output_state, market_return)
         values ($1,$2,$3,$4,'open',$5,$6,$7)`,
        [
          sessionId,
          gameId,
          nextIndex,
          days[nextIndex],
          JSON.stringify({ previousSessionId: previous.id, previousCloses, events }),
          JSON.stringify({
            marketReturn: priced.marketReturn,
            prices: Object.fromEntries(priced.bars.map((bar) => [bar.ticker, bar.close])),
          }),
          priced.marketReturn,
        ],
      );

      for (const bar of priced.bars) {
        await tx.query(
          `insert into market_prices (game_id, session_id, ticker, open, high, low, close, volume, previous_close, components)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            gameId,
            sessionId,
            bar.ticker,
            bar.open,
            bar.high,
            bar.low,
            bar.close,
            bar.volume,
            bar.previousClose,
            JSON.stringify(bar.components),
          ],
        );
      }

      for (const event of events) {
        await tx.query(
          `insert into market_events (id, game_id, session_id, scope, headline, summary, magnitude, exposures, source, category, sentiment, duration_sessions, impact)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            id(),
            gameId,
            sessionId,
            event.scope,
            event.headline,
            event.summary,
            event.magnitude,
            JSON.stringify(event.exposures),
            event.source,
            event.category ?? "market",
            event.sentiment ?? "mixed",
            event.durationSessions ?? 1,
            event.magnitude,
          ],
        );
      }

      for (const row of priorFundamentals) {
        const bar = priced.bars.find((item) => item.ticker === row.ticker);
        const eventShock = events.reduce((sum, event) => {
          const exposure = event.exposures.find((item) => item.ticker === row.ticker)?.exposure ?? 0;
          return sum + exposure * event.magnitude;
        }, 0);
        const evolved = evolveFundamentals(
          {
            ticker: row.ticker,
            revenueGrowth: n(row.revenue_growth),
            grossMargin: n(row.gross_margin),
            operatingMargin: n(row.operating_margin),
            fcfMargin: n(row.fcf_margin),
            debtToCash: n(row.debt_to_cash),
            peRatio: n(row.pe_ratio),
            analystRevision: n(row.analyst_revision),
          },
          bar?.components.total ?? 0,
          eventShock,
        );
        await insertFundamentals(tx, gameId, sessionId, evolved);
      }

      await tx.query(`insert into macro_snapshots (game_id, session_id, payload) values ($1,$2,$3)`, [
        gameId,
        sessionId,
        JSON.stringify({ scenario: getScenario(game.scenario).name, summary: macroSummary }),
      ]);

      await tx.query(
        `update games set status = 'active', current_session_index = $2, ai_mode = $3, updated_at = now() where id = $1`,
        [gameId, nextIndex, aiMode],
      );
    });

    const opened = await sql<{ id: string }>(
      `select id from market_sessions where game_id = $1 and session_index = $2`,
      [gameId, nextIndex],
    );
    await completeOpenedSession(gameId, opened[0].id, nextIndex);
    void tradable;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Session preparation failed.";
    await sql(`delete from advance_locks where game_id = $1 and from_session_index = $2`, [
      gameId,
      game.current_session_index,
    ]);
    await sql(`update games set status = 'active', error_message = $2, updated_at = now() where id = $1`, [
      gameId,
      message,
    ]);
    throw error;
  }

  return getGameView(viewer, gameId);
}

export async function closeGame(viewer: Viewer, gameId: string): Promise<void> {
  const game = await loadOwnedGame(viewer, gameId);
  if (game.status === "completed") return;
  await finishGame(gameId);
}

export async function getDecision(viewer: Viewer, gameId: string, decisionId: string) {
  const game = await loadOwnedGame(viewer, gameId);
  const rows = await sql<{ decision: SamDecision; thesis: string; model: string; confidence: string }>(
    `select decision, thesis, model, confidence from ai_decisions where id = $1 and game_id = $2`,
    [decisionId, gameId],
  );
  if (!rows[0]) throw new Error("Decision not found.");
  const decision = typeof rows[0].decision === "string" ? JSON.parse(rows[0].decision) : rows[0].decision;
  const language = normalizeLanguage(game.ui_language);
  const say = (text: string | null | undefined) => (text ? localizeDeskText(text, language) : text);
  return {
    model: rows[0].model,
    confidence: n(rows[0].confidence),
    thesis: say(decision.thesis),
    evidence: (decision.evidence ?? []).map((item: string) => localizeDeskText(item, language)),
    expectedCatalyst: say(decision.expectedCatalyst),
    risks: (decision.risks ?? []).map((item: string) => localizeDeskText(item, language)),
    invalidation: say(decision.invalidation),
    summary: say(decision.summary),
    marketConditions: say(decision.marketConditions ?? null),
    bullCase: (decision.bullCase ?? []).map((item: string) => localizeDeskText(item, language)),
    bearCase: (decision.bearCase ?? []).map((item: string) => localizeDeskText(item, language)),
    portfolioImplications: say(decision.portfolioImplications ?? null),
    recommendedAction: decision.recommendedAction ?? null,
    source: rows[0].model.includes("fallback") || rows[0].model.startsWith("deterministic")
      ? "deterministic-fallback"
      : "model",
  };
}

export async function getGameView(viewer: Viewer, gameId: string): Promise<GameView> {
  const game = await loadOwnedGame(viewer, gameId);
  const days = tradingDaysInclusive(isoDate(game.start_date), isoDate(game.end_date));
  const session = await currentSession(gameId);
  const [assets, prices, historyRows, player, sam, jas, events, macroRows, fundamentals, orders] = await Promise.all([
    sql<{ ticker: string; name: string; sector: string; asset_type: string }>(
      `select ticker, name, sector, asset_type from game_assets where game_id = $1 order by ticker`,
      [gameId],
    ),
    sql<{ ticker: string; close: string; previous_close: string }>(
      `select ticker, close, previous_close from market_prices where session_id = $1`,
      [session.id],
    ),
    sql<{
      ticker: string;
      session_date: string;
      open: string;
      high: string;
      low: string;
      close: string;
      volume: string;
      session_index: number;
    }>(
      `select p.ticker, s.session_date, p.open, p.high, p.low, p.close, p.volume, s.session_index
       from market_prices p join market_sessions s on s.id = p.session_id
       where p.game_id = $1 order by s.session_index`,
      [gameId],
    ),
    portfolioByParticipant(gameId, "player"),
    portfolioByParticipant(gameId, "sam"),
    portfolioByParticipantOptional(gameId, "jas"),
    sql<{
      id: string;
      scope: string;
      headline: string;
      summary: string;
      source: string;
      category: string | null;
      sentiment: string | null;
      duration_sessions: number | null;
      magnitude: string;
      exposures: { ticker: string; exposure: number }[] | string;
    }>(
      `select id, scope, headline, summary, source, category, sentiment, duration_sessions, magnitude, exposures from market_events where session_id = $1`,
      [session.id],
    ),
    sql<{ payload: Record<string, unknown> | string }>(`select payload from macro_snapshots where session_id = $1`, [session.id]),
    sql<{
      ticker: string;
      revenue_growth: string;
      gross_margin: string;
      operating_margin: string;
      pe_ratio: string;
      analyst_revision: string;
    }>(`select ticker, revenue_growth, gross_margin, operating_margin, pe_ratio, analyst_revision from company_fundamentals where session_id = $1`, [
      session.id,
    ]),
    sql<{
      id: string;
      ticker: string;
      side: string;
      quantity: string;
      status: string;
      submitted_at: string;
      participant: string;
      session_id: string;
      price: string | null;
      cash_delta: string | null;
      realized_pnl: string | null;
    }>(
      `select o.id, o.ticker, o.side, o.quantity, o.status, o.submitted_at, o.session_id, p.participant, e.price, e.cash_delta, e.realized_pnl
       from orders o
       join portfolios p on p.id = o.portfolio_id
       left join executions e on e.order_id = o.id
       where o.game_id = $1
       order by o.submitted_at desc
       limit 120`,
      [gameId],
    ),
  ]);
  const priceMap = Object.fromEntries(prices.map((row) => [row.ticker, n(row.close)]));
  const [playerBook, samBook, jasBook] = await Promise.all([
    loadBook(player.id, priceMap, n(game.starting_capital)),
    loadBook(sam.id, priceMap, n(game.starting_capital)),
    jas ? loadBook(jas.id, priceMap, n(game.starting_capital)) : Promise.resolve(null),
  ]);

  const equityRows = await sql<{
    participant: string;
    session_index: number;
    equity: string;
    session_date: string;
  }>(
    `select p.participant, e.session_index, e.equity, s.session_date
     from equity_points e
     join portfolios p on p.id = e.portfolio_id
     join market_sessions s on s.id = e.session_id
     where e.game_id = $1
     order by e.session_index`,
    [gameId],
  );
  const benchHistory = historyRows.filter((row) => row.ticker === game.benchmark_ticker);
  const benchStart = benchHistory[0] ? n(benchHistory[0].close) : 1;
  const curveMap = new Map<number, { date: string; player: number; sam: number; jas: number; benchmark: number }>();
  for (const row of equityRows) {
    const point = curveMap.get(row.session_index) ?? {
      date: isoDate(row.session_date),
      player: n(game.starting_capital),
      sam: n(game.starting_capital),
      jas: n(game.starting_capital),
      benchmark: n(game.starting_capital),
    };
    if (row.participant === "player") point.player = n(row.equity);
    if (row.participant === "sam") point.sam = n(row.equity);
    if (row.participant === "jas") point.jas = n(row.equity);
    curveMap.set(row.session_index, point);
  }
  for (const bar of benchHistory) {
    const point = curveMap.get(bar.session_index);
    if (point && benchStart > 0) {
      point.benchmark = n(game.starting_capital) * (n(bar.close) / benchStart);
    }
  }

  const samActions = await rivalActions(gameId, session.id, sam.id, "sam", samBook.positions, orders);
  const jasActions = jas && jasBook ? await rivalActions(gameId, session.id, jas.id, "jas", jasBook.positions, orders) : [];

  const previousEquity = [...curveMap.values()].at(-2)?.player ?? n(game.starting_capital);
  const resultsRow = await sql<{ payload: GameView["results"] | string }>(`select payload from game_results where game_id = $1`, [
    gameId,
  ]);
  const rawResults = resultsRow[0]
    ? typeof resultsRow[0].payload === "string"
      ? JSON.parse(resultsRow[0].payload)
      : resultsRow[0].payload
    : null;
  const results =
    rawResults?.analysis != null
      ? { ...rawResults, analysis: localizeAnalysis(rawResults.analysis, normalizeLanguage(game.ui_language)) }
      : rawResults;

  const macro = macroRows[0]
    ? typeof macroRows[0].payload === "string"
      ? JSON.parse(macroRows[0].payload)
      : macroRows[0].payload
    : {};

  return {
    id: game.id,
    name: game.name,
    status: game.status as GameView["status"],
    scenario: game.scenario,
    baseCurrency: game.base_currency,
    startingCapital: n(game.starting_capital),
    startDate: isoDate(game.start_date),
    endDate: isoDate(game.end_date),
    sessionIndex: game.current_session_index,
    sessionCount: days.length,
    sessionDate: isoDate(session.session_date),
    volatility: game.volatility,
    eventIntensity: game.event_intensity,
    benchmarkTicker: game.benchmark_ticker,
    maxPositionPct: n(game.max_position_pct),
    dataSource: game.data_source,
    dataNote: game.data_note,
    aiMode: game.ai_mode,
    language: normalizeLanguage(game.ui_language),
    errorMessage: game.error_message,
    cash: playerBook.cash,
    equity: playerBook.equity,
    invested: playerBook.invested,
    unrealizedPnl: playerBook.unrealizedPnl,
    realizedPnl: playerBook.realizedPnl,
    dailyPnl: playerBook.equity - previousEquity,
    totalPnl: playerBook.equity - n(game.starting_capital),
    totalReturnPct: ((playerBook.equity - n(game.starting_capital)) / n(game.starting_capital)) * 100,
    holdingsCount: playerBook.positions.length,
    positions: playerBook.positions,
    prices: assets
      .filter((asset) => priceMap[asset.ticker] != null)
      .map((asset) => {
        const close = priceMap[asset.ticker];
        const previous = n(prices.find((row) => row.ticker === asset.ticker)?.previous_close ?? close);
        return {
          ticker: asset.ticker,
          name: asset.name,
          sector: asset.sector,
          assetType: asset.asset_type,
          close,
          previousClose: previous,
          changePct: previous > 0 ? ((close - previous) / previous) * 100 : 0,
          history: historyRows
            .filter((row) => row.ticker === asset.ticker)
            .map((row) => ({
              date: isoDate(row.session_date),
              open: n(row.open),
              high: n(row.high),
              low: n(row.low),
              close: n(row.close),
              volume: n(row.volume),
            })),
        };
      }),
    events: events.map((event) => ({
      id: event.id,
      scope: event.scope,
      headline: event.headline,
      summary: event.summary,
      source: event.source,
      category: event.category ?? "market",
      sentiment: event.sentiment ?? "mixed",
      durationSessions: event.duration_sessions ?? 1,
      magnitude: n(event.magnitude),
      exposures: typeof event.exposures === "string" ? JSON.parse(event.exposures) : event.exposures ?? [],
    })),
    macro,
    fundamentals: fundamentals.map((row) => ({
      ticker: row.ticker,
      revenueGrowth: n(row.revenue_growth),
      grossMargin: n(row.gross_margin),
      operatingMargin: n(row.operating_margin),
      peRatio: n(row.pe_ratio),
      analystRevision: n(row.analyst_revision),
    })),
    orders: orders.map((order) => ({
      id: order.id,
      ticker: order.ticker,
      side: order.side,
      quantity: n(order.quantity),
      status: order.status,
      price: order.price == null ? null : n(order.price),
      cashDelta: order.cash_delta == null ? null : n(order.cash_delta),
      realizedPnl: order.realized_pnl == null ? null : n(order.realized_pnl),
      submittedAt: order.submitted_at,
      participant: order.participant,
    })),
    equityCurve: [...curveMap.values()],
    sam: rivalView("SAM Ltd.", samBook, n(game.starting_capital), samActions),
    jas: rivalView("JAS CORP", jasBook, n(game.starting_capital), jasActions),
    results,
  };
}

async function generateAiBrief(input: {
  scenario: string;
  sessionDate: string;
  assets: { ticker: string; name: string; sector: string }[];
  previousCloses: Record<string, number>;
  events: GeneratedEvent[];
  language?: "en" | "ja";
}) {
  const result = await completeJson(
    input.language === "ja"
      ? "You write the next market-session brief. Never output stock prices. Write macroSummary, headlines, and summaries in Japanese. Return JSON only."
      : "You generate fictional market-session assumptions for a simulator. Never output stock prices. Return JSON only.",
    JSON.stringify({
      task: "Create the next fictional session brief.",
      scenario: input.scenario,
      sessionDate: input.sessionDate,
      universe: input.assets,
      previousCloses: input.previousCloses,
      schema: {
        macroSummary: "string",
        marketBias: "number between -0.02 and 0.02",
        events: [
          {
            scope: "macro|sector|company",
            headline: "string",
            summary: "string",
            magnitude: "number between -0.05 and 0.05",
            exposures: [{ ticker: "string", exposure: "number between -1 and 1" }],
          },
        ],
      },
    }),
  );
  if (!result) return null;
  try {
    const parsed = marketBriefSchema.parse(extractJson(result.content));
    const allowed = new Set(input.assets.map((asset) => asset.ticker));
        parsed.events = parsed.events.map((event) => ({
      ...event,
      category: event.category ?? "market",
      sentiment: event.sentiment ?? (event.magnitude >= 0 ? "positive" : "negative"),
      durationSessions: event.durationSessions ?? 2,
      exposures: event.exposures.filter((row) => allowed.has(row.ticker)),
    }));
    return { ...parsed, model: result.model };
  } catch {
    return null;
  }
}

async function runCompetitorTurns(gameId: string, sessionId: string): Promise<void> {
  await migrateLegacyRival(gameId);
  await runRivalTurn(gameId, sessionId, "sam");
  const jas = await portfolioByParticipantOptional(gameId, "jas");
  if (jas) await runRivalTurn(gameId, sessionId, "jas");
}

async function migrateLegacyRival(gameId: string): Promise<void> {
  const existing = await portfolioByParticipantOptional(gameId, "jas");
  if (existing) return;
  const claimed = await sql<{ game_id: string }>(
    `insert into legacy_rival_migrations (game_id, note)
     values ($1, 'JAS CORP joined at the next explicit session advance')
     on conflict do nothing
     returning game_id`,
    [gameId],
  );
  if (!claimed[0]) return;
  await ensureRival(gameId, "jas", "JAS CORP");
}

async function ensureRival(gameId: string, participant: "jas", displayName: string): Promise<void> {
  const existing = await sql<{ id: string }>(`select id from portfolios where game_id = $1 and participant = $2`, [
    gameId,
    participant,
  ]);
  if (existing[0]) return;
  const game = (await sql<GameRow>(`select * from games where id = $1`, [gameId]))[0];
  const session = await currentSession(gameId);
  const portfolioId = id();
  await sql(`insert into portfolios (id, game_id, participant, display_name) values ($1,$2,$3,$4)`, [
    portfolioId,
    gameId,
    participant,
    displayName,
  ]);
  await sql(`insert into cash_balances (portfolio_id, currency, amount) values ($1,$2,$3)`, [
    portfolioId,
    game.base_currency,
    game.starting_capital,
  ]);
  await sql(
    `insert into transactions (id, game_id, portfolio_id, session_id, entry_type, cash_delta, memo)
     values ($1,$2,$3,$4,'OPENING_CASH',$5,'Starting capital')`,
    [id(), gameId, portfolioId, session.id, game.starting_capital],
  );
  await sql(
    `insert into equity_points (game_id, portfolio_id, session_id, session_index, equity) values ($1,$2,$3,$4,$5)`,
    [gameId, portfolioId, session.id, game.current_session_index, game.starting_capital],
  );
}

async function runRivalTurn(gameId: string, sessionId: string, participant: "sam" | "jas"): Promise<void> {
  const game = (await sql<GameRow>(`select * from games where id = $1`, [gameId]))[0];
  const portfolio = await portfolioByParticipant(gameId, participant);
  const already = await sql<{ id: string }>(
    `select id from ai_decisions where portfolio_id = $1 and session_id = $2 limit 1`,
    [portfolio.id, sessionId],
  );
  if (already[0]) return;
  const claimed = await sql<{ portfolio_id: string }>(
    `insert into rival_turn_claims (portfolio_id, session_id)
     values ($1,$2)
     on conflict do nothing
     returning portfolio_id`,
    [portfolio.id, sessionId],
  );
  if (!claimed[0]) return;
  try {
    await runClaimedRivalTurn(gameId, sessionId, participant, game, portfolio.id);
  } catch (error) {
    await sql(`delete from rival_turn_claims where portfolio_id = $1 and session_id = $2`, [portfolio.id, sessionId]);
    throw error;
  }
}

export async function runClaimedRivalTurn(
  gameId: string,
  sessionId: string,
  participant: "sam" | "jas",
  game: GameRow,
  portfolioId: string,
): Promise<void> {
  const portfolio = { id: portfolioId };
  const prices = await sql<{ ticker: string; close: string; previous_close: string }>(
    `select ticker, close, previous_close from market_prices where session_id = $1`,
    [sessionId],
  );
  const priceMap = Object.fromEntries(prices.map((row) => [row.ticker, n(row.close)]));
  const book = await loadBook(portfolio.id, priceMap, n(game.starting_capital));
  const fundamentals = await sql<{
    ticker: string;
    revenue_growth: string;
    gross_margin: string;
    operating_margin: string;
    fcf_margin: string;
    debt_to_cash: string;
    pe_ratio: string;
    analyst_revision: string;
  }>(`select * from company_fundamentals where session_id = $1`, [sessionId]);
  const events = await sql<{
    headline: string;
    summary: string;
    magnitude: string;
    exposures: { ticker: string; exposure: number }[] | string;
  }>(`select headline, summary, magnitude, exposures from market_events where session_id = $1`, [sessionId]);
  const assets = await sql<{ ticker: string; sector: string }>(`select ticker, sector from game_assets where game_id = $1`, [
    gameId,
  ]);

  const priorDecisions = await sql<{ session_id: string; thesis: string; decision: SamDecision | string }>(
    `select session_id, thesis, decision from ai_decisions where portfolio_id = $1 order by created_at`,
    [portfolio.id],
  );
  const context = {
    cash: book.cash,
    equity: book.equity,
    positions: book.positions.map((position) => ({
      ticker: position.ticker,
      quantity: position.quantity,
      marketValue: position.marketValue,
      weight: position.weight,
      unrealizedPct: position.averageCost > 0 ? ((position.price - position.averageCost) / position.averageCost) * 100 : 0,
      averageCost: position.averageCost,
    })),
    prices: priceMap,
    returns: Object.fromEntries(
      prices.map((row) => [row.ticker, n(row.previous_close) > 0 ? n(row.close) / n(row.previous_close) - 1 : 0]),
    ),
    fundamentals: fundamentals.map((row) => ({
      ticker: row.ticker,
      revenueGrowth: n(row.revenue_growth),
      grossMargin: n(row.gross_margin),
      operatingMargin: n(row.operating_margin),
      fcfMargin: n(row.fcf_margin),
      debtToCash: n(row.debt_to_cash),
      peRatio: n(row.pe_ratio),
      analystRevision: n(row.analyst_revision),
    })),
    events: events.map((event) => ({
      headline: event.headline,
      summary: event.summary,
      magnitude: n((event as { magnitude?: string | number }).magnitude ?? 0),
      exposures: typeof event.exposures === "string" ? JSON.parse(event.exposures) : event.exposures,
    })),
    sectors: Object.fromEntries(assets.map((asset) => [asset.ticker, asset.sector])),
    maxPositionPct: n(game.max_position_pct),
    scenario: game.scenario,
    volatility: game.volatility,
    priorDecisions: priorDecisions.map((row) => ({
      thesis: row.thesis,
      orders: (typeof row.decision === "string" ? JSON.parse(row.decision) : row.decision).orders ?? [],
    })),
    priorThesis: priorDecisions.at(-1)?.thesis,
  };

  let decision = participant === "jas" ? decideJas(context) : decideSamDeterministic(context);
  let model = participant === "jas" ? "deterministic-jas" : "deterministic-sam";
  const languageNote =
    normalizeLanguage(game.ui_language) === "ja"
      ? " Write thesis, summary, evidence, expectedCatalyst, risks, invalidation, and the other explanation fields in Japanese."
      : "";
  const ai = await completeJson(
    (participant === "jas"
      ? "You are JAS CORP, a stricter investment firm than a typical momentum desk. Use only public session information available now. Weigh signed event impact, sector-relative valuation, cash generation, leverage, concentration, cash, and your previous decisions. Distinguish a good company from a good price. Do not invent prices, news, or future returns. Do not copy another portfolio. Return JSON only."
      : "You are SAM Ltd., a momentum and earnings-revision desk. Use only public session information available now. Know the current portfolio before adding risk. You may hold cash, take profits, or reject a recent winner. Distinguish a good company from a good price. Do not invent prices, news, or future returns. Return JSON only.") + languageNote,
    JSON.stringify({
      cash: context.cash,
      equity: context.equity,
      positions: context.positions,
      fundamentals: context.fundamentals,
      events: context.events,
      prices: context.prices,
      priorDecisions: context.priorDecisions,
      rules: {
        maxPositionPct: participant === "jas" ? Math.min(context.maxPositionPct, 16) : context.maxPositionPct,
        maxSectorPct: participant === "jas" ? 38 : 60,
        cashFloorPct: participant === "jas" ? 15 : 8,
        longOnly: true,
        orderType: "market",
        sellAllocationMeansPercentOfPosition: true,
        buyAllocationMeansPercentOfEquity: true,
      },
    }),
  );
  if (ai) {
    try {
      decision = samDecisionSchema.parse(extractJson(ai.content));
      model = ai.model;
    } catch {
      model = participant === "jas" ? "deterministic-jas-fallback" : "deterministic-sam-fallback";
    }
  } else {
    model = participant === "jas" ? "deterministic-jas-fallback" : "deterministic-sam-fallback";
  }

  const executed: string[] = [];
  const filledOrders: { orderId: string; ticker: string; side: "buy" | "sell"; quantity: number; requestedQuantity: number }[] = [];
  const rejectedOrders: { ticker: string; side: string; reason: string }[] = [];
  for (const order of decision.orders) {
    if (order.side === "hold") continue;
    const ticker = normalizeTicker(order.ticker);
    if (!ticker || priceMap[ticker] == null || ticker === game.benchmark_ticker && !fundamentals.some((row) => row.ticker === ticker)) {
      rejectedOrders.push({ ticker: order.ticker, side: order.side, reason: "No tradable session price is available." });
      continue;
    }
    if (!fundamentals.some((row) => row.ticker === ticker) && ticker === game.benchmark_ticker) {
      rejectedOrders.push({ ticker, side: order.side, reason: "The benchmark is not tradable in this competition." });
      continue;
    }
    let requestedQuantity = 0;
    try {
      const latest = await loadBook(portfolio.id, priceMap, n(game.starting_capital));
      let quantity = 0;
      if (order.side === "buy") {
        const cap = participant === "jas" ? Math.min(n(game.max_position_pct), 16) : n(game.max_position_pct);
        const currentWeight = (latest.positions.find((position) => position.ticker === ticker)?.weight ?? 0) * 100;
        const allowed = Math.max(0, cap - currentWeight);
        const allocation = Math.min(order.allocationPct, allowed);
        if (participant === "jas" && latest.equity > 0 && latest.cash / latest.equity < 0.12 && allocation < 3) {
          rejectedOrders.push({ ticker, side: order.side, reason: "JAS cash floor blocked a small add." });
          continue;
        }
        const budget = latest.equity * (allocation / 100);
        quantity = budget / priceMap[ticker];
        requestedQuantity = (latest.equity * (order.allocationPct / 100)) / priceMap[ticker];
      } else {
        const held = latest.positions.find((position) => position.ticker === ticker)?.quantity ?? 0;
        quantity = held * Math.min(1, order.allocationPct / 100 || 1);
        requestedQuantity = held * Math.min(1, order.allocationPct / 100 || 1);
      }
      if (quantity <= 0) {
        rejectedOrders.push({ ticker, side: order.side, reason: "The order quantity was zero after risk limits." });
        continue;
      }
      const orderId = await executePortfolioOrder({
        game,
        sessionId,
        portfolioId: portfolio.id,
        ticker,
        side: order.side,
        quantity,
      });
      const fill = await sql<{ quantity: string }>(`select quantity from executions where order_id = $1`, [orderId]);
      executed.push(orderId);
      filledOrders.push({
        orderId,
        ticker,
        side: order.side,
        quantity: n(fill[0]?.quantity ?? quantity),
        requestedQuantity: requestedQuantity || quantity,
      });
    } catch (error) {
      rejectedOrders.push({
        ticker,
        side: order.side,
        reason: error instanceof Error ? error.message : "The order was rejected.",
      });
    }
  }

  const filledText = filledOrders
    .map((order) => {
      const partial = order.requestedQuantity > 0 && order.quantity + 1e-8 < order.requestedQuantity;
      const ja = normalizeLanguage(game.ui_language) === "ja";
      const side = ja ? (order.side === "buy" ? "買い" : "売り") : order.side;
      return `${partial ? (ja ? "一部" : "partial ") : ""}${side} ${order.ticker}`;
    })
    .join(normalizeLanguage(game.ui_language) === "ja" ? "、" : ", ");
  const ja = normalizeLanguage(game.ui_language) === "ja";
  const desk = participant === "jas" ? "JAS CORP" : "SAM";
  const storedDecision = {
    ...decision,
    orders: filledOrders.map((order) => ({
      ticker: order.ticker,
      side: order.side,
      allocationPct: decision.orders.find((row) => row.ticker === order.ticker && row.side === order.side)?.allocationPct ?? 0,
      orderType: "market" as const,
      orderId: order.orderId,
      quantity: order.quantity,
      partial: order.requestedQuantity > 0 && order.quantity + 1e-8 < order.requestedQuantity,
    })),
    rejectedOrders,
    filledOrders,
    thesis: filledOrders.length
      ? ja
        ? `${desk} が ${filledText} を約定しました。`
        : `${desk} filled ${filledText}.`
      : ja
        ? `${desk} は現金と既存ポジションを維持しました。試みた注文は約定しませんでした。`
        : `${desk} held cash and existing positions. No attempted order filled.`,
    summary: filledOrders.length
      ? ja
        ? `${desk} が ${filledOrders.length} 件の注文を約定しました: ${filledText}。`
        : `${desk} filled ${filledOrders.length} order${filledOrders.length === 1 ? "" : "s"}: ${filledText}.`
      : ja
        ? `${desk} は様子見です。試みた注文は約定しませんでした。`
        : `${desk} held. No attempted order filled.`,
  };

  await sql(
    `insert into ai_decisions (id, game_id, portfolio_id, session_id, model, input_state_id, decision, confidence, thesis, risk_assessment, executed_order_ids)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id(),
      gameId,
      portfolio.id,
      sessionId,
      model,
      sessionId,
      JSON.stringify(storedDecision),
      decision.confidence,
      storedDecision.thesis,
      decision.risks.join("; "),
      JSON.stringify(executed),
    ],
  );
}

export async function executePortfolioOrder(input: {
  game: GameRow;
  sessionId: string;
  portfolioId: string;
  ticker: string;
  side: "buy" | "sell";
  quantity: number;
  clientOrderId?: string;
}): Promise<string> {
  const priceRow = await sql<{ close: string }>(
    `select close from market_prices where session_id = $1 and ticker = $2`,
    [input.sessionId, input.ticker],
  );
  if (!priceRow[0]) throw new TradeError("No session price is available.");

  return withTransaction(async (tx) => {
    const cashRow = await tx.query<{ amount: string }>(
      `select amount from cash_balances where portfolio_id = $1 for update`,
      [input.portfolioId],
    );
    await tx.query(`select ticker, quantity from positions where portfolio_id = $1 for update`, [input.portfolioId]);
    if (input.clientOrderId) {
      const existingClient = await tx.query<{ id: string }>(
        `select id from orders where portfolio_id = $1 and client_order_id = $2 limit 1`,
        [input.portfolioId, input.clientOrderId],
      );
      if (existingClient.rows[0]) return existingClient.rows[0].id;
    }
    const fingerprint = `${input.ticker}|${input.side}|${Number(input.quantity).toFixed(6)}`;
    const bucket = Math.floor(Date.now() / 10000);
    const claimed = await tx.query<{ fingerprint: string }>(
      `insert into order_idempotency (portfolio_id, session_id, fingerprint, bucket)
       values ($1,$2,$3,$4)
       on conflict do nothing
       returning fingerprint`,
      [input.portfolioId, input.sessionId, fingerprint, bucket],
    );
    if (!claimed.rows[0]) {
      const prior = await tx.query<{ order_id: string | null }>(
        `select order_id from order_idempotency
         where portfolio_id = $1 and session_id = $2 and fingerprint = $3 and bucket = $4`,
        [input.portfolioId, input.sessionId, fingerprint, bucket],
      );
      if (prior.rows[0]?.order_id) return prior.rows[0].order_id;
      throw new TradeError("This order is already being processed.");
    }
    const lotRows = await tx.query<Lot>(
      `select id, ticker, quantity, remaining, cost_per_share as "costPerShare" from lots where portfolio_id = $1`,
      [input.portfolioId],
    );
    const fill = executeFill({
      side: input.side,
      ticker: input.ticker,
      quantity: input.quantity,
      marketPrice: priceRow[0].close,
      cash: cashRow.rows[0].amount,
      lots: lotRows.rows.map((lot) => ({
        id: lot.id,
        ticker: lot.ticker,
        quantity: String(lot.quantity),
        remaining: String(lot.remaining),
        costPerShare: String((lot as Lot & { costPerShare?: string }).costPerShare ?? (lot as unknown as { cost_per_share: string }).cost_per_share),
      })),
      allowFractional: input.game.allow_fractional,
      lotId: id(),
    });

    if (input.side === "buy") {
      const equityAfter = await estimateEquity(tx, input.portfolioId, input.sessionId, fill.cashAfter, input.ticker, n(fill.positionQuantity));
      const positionValue = n(fill.positionQuantity) * n(priceRow[0].close);
      if (equityAfter > 0 && positionValue / equityAfter > n(input.game.max_position_pct) / 100 + 1e-9) {
        throw new TradeError(`Position would exceed the ${input.game.max_position_pct}% limit.`);
      }
    }

    const orderId = id();
    const executionId = id();
    await tx.query(
      `insert into orders (id, game_id, portfolio_id, session_id, ticker, side, order_type, quantity, status, client_order_id)
       values ($1,$2,$3,$4,$5,$6,'market',$7,'filled',$8)`,
      [orderId, input.game.id, input.portfolioId, input.sessionId, input.ticker, input.side, fill.quantity, input.clientOrderId ?? null],
    );
    await tx.query(
      `insert into executions (id, order_id, game_id, portfolio_id, session_id, ticker, side, quantity, price, slippage, fees, cash_delta, realized_pnl, cash_before, cash_after)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        executionId,
        orderId,
        input.game.id,
        input.portfolioId,
        input.sessionId,
        input.ticker,
        input.side,
        fill.quantity,
        fill.price,
        fill.slippage,
        fill.fees,
        fill.cashDelta,
        fill.realizedPnl,
        cashRow.rows[0].amount,
        fill.cashAfter,
      ],
    );
    await tx.query(
      `insert into transactions (id, game_id, portfolio_id, execution_id, session_id, entry_type, ticker, quantity_delta, cash_delta, realized_pnl, memo)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id(),
        input.game.id,
        input.portfolioId,
        executionId,
        input.sessionId,
        input.side === "buy" ? "BUY" : "SELL",
        input.ticker,
        input.side === "buy" ? fill.quantity : D(fill.quantity).neg().toFixed(6),
        fill.cashDelta,
        fill.realizedPnl,
        `${input.side} ${fill.quantity} ${input.ticker}`,
      ],
    );
    await tx.query(`update cash_balances set amount = $2 where portfolio_id = $1`, [input.portfolioId, fill.cashAfter]);

    const existingIds = new Set(lotRows.rows.map((lot) => lot.id));
    for (const lot of fill.lots) {
      if (existingIds.has(lot.id)) {
        await tx.query(`update lots set remaining = $2 where id = $1`, [lot.id, lot.remaining]);
      } else {
        await tx.query(
          `insert into lots (id, portfolio_id, ticker, quantity, remaining, cost_per_share, execution_id)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [lot.id, input.portfolioId, lot.ticker, lot.quantity, lot.remaining, lot.costPerShare, executionId],
        );
      }
    }

    await tx.query(`delete from positions where portfolio_id = $1 and ticker = $2`, [input.portfolioId, input.ticker]);
    if (n(fill.positionQuantity) > 0) {
      await tx.query(
        `insert into positions (portfolio_id, ticker, quantity, average_cost) values ($1,$2,$3,$4)`,
        [input.portfolioId, input.ticker, fill.positionQuantity, fill.averageCost],
      );
    }
    await tx.query(
      `update order_idempotency set order_id = $5
       where portfolio_id = $1 and session_id = $2 and fingerprint = $3 and bucket = $4`,
      [input.portfolioId, input.sessionId, fingerprint, bucket, orderId],
    );
    return orderId;
  });
}

async function estimateEquity(
  tx: { query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }> },
  portfolioId: string,
  sessionId: string,
  cashAfter: string,
  ticker: string,
  nextQuantity: number,
): Promise<number> {
  const positions = await tx.query<{ ticker: string; quantity: string }>(
    `select ticker, quantity from positions where portfolio_id = $1`,
    [portfolioId],
  );
  let equity = n(cashAfter);
  let sawTicker = false;
  for (const position of positions.rows) {
    const price = await tx.query<{ close: string }>(
      `select close from market_prices where session_id = $1 and ticker = $2`,
      [sessionId, position.ticker],
    );
    const quantity = position.ticker === ticker ? nextQuantity : n(position.quantity);
    if (position.ticker === ticker) sawTicker = true;
    equity += quantity * n(price.rows[0]?.close ?? 0);
  }
  if (!sawTicker) {
    const price = await tx.query<{ close: string }>(
      `select close from market_prices where session_id = $1 and ticker = $2`,
      [sessionId, ticker],
    );
    equity += nextQuantity * n(price.rows[0]?.close ?? 0);
  }
  return equity;
}

export async function loadBook(portfolioId: string, prices: Record<string, number>, startingCapital: number) {
  const cashRow = await sql<{ amount: string }>(`select amount from cash_balances where portfolio_id = $1`, [portfolioId]);
  const positions = await sql<{ ticker: string; quantity: string; average_cost: string; name: string }>(
    `select p.ticker, p.quantity, p.average_cost, coalesce(a.name, p.ticker) as name
     from positions p
     left join portfolios pf on pf.id = p.portfolio_id
     left join game_assets a on a.game_id = pf.game_id and a.ticker = p.ticker
     where p.portfolio_id = $1`,
    [portfolioId],
  );
  const ledger = await sql<LedgerEntry>(
    `select entry_type as "entryType", ticker, quantity_delta as "quantityDelta", cash_delta as "cashDelta", realized_pnl as "realizedPnl"
     from transactions where portfolio_id = $1 order by created_at, id`,
    [portfolioId],
  );
  const reconstructed = reconstructFromLedger(
    ledger.map((entry) => ({
      entryType: entry.entryType,
      ticker: entry.ticker,
      quantityDelta: String(entry.quantityDelta),
      cashDelta: String(entry.cashDelta),
      realizedPnl: String(entry.realizedPnl),
    })),
  );
  const cash = n(reconstructed.cash);
  if (!cashRow[0] || Math.abs(cash - n(cashRow[0].amount)) > 0.02) {
    throw new Error(`Portfolio ${portfolioId} cash does not reconcile with the ledger.`);
  }
  for (const position of positions) {
    const ledgerQty = n(reconstructed.positions[position.ticker] ?? 0);
    if (Math.abs(n(position.quantity) - ledgerQty) > 1e-6) {
      throw new Error(`Portfolio ${portfolioId} positions do not reconcile with the ledger.`);
    }
  }
  for (const [ticker, quantity] of Object.entries(reconstructed.positions)) {
    if (Math.abs(n(quantity)) <= 1e-8) continue;
    const held = positions.find((position) => position.ticker === ticker);
    if (!held || Math.abs(n(held.quantity) - n(quantity)) > 1e-6) {
      throw new Error(`Portfolio ${portfolioId} positions do not reconcile with the ledger.`);
    }
  }
  const priced = await withFallbackPrices(portfolioId, prices, positions.map((position) => position.ticker));
  const marked = markToMarket(
    cash,
    positions.map((position) => ({
      ticker: position.ticker,
      quantity: position.quantity,
      averageCost: position.average_cost,
    })),
    priced,
  );
  const equity = n(marked.equity);
  const publicPositions: PublicPosition[] = positions.map((position) => {
    const price = priced[position.ticker];
    const quantity = n(position.quantity);
    const marketValue = quantity * price;
    const cost = quantity * n(position.average_cost);
    return {
      ticker: position.ticker,
      name: position.name,
      quantity,
      averageCost: n(position.average_cost),
      price,
      marketValue,
      unrealizedPnl: marketValue - cost,
      returnPct: cost > 0 ? ((marketValue - cost) / cost) * 100 : 0,
      weight: equity > 0 ? marketValue / equity : 0,
    };
  });
  void startingCapital;
  return {
    cash,
    equity,
    invested: n(marked.marketValue),
    unrealizedPnl: n(marked.unrealizedPnl),
    realizedPnl: n(reconstructed.realizedPnl),
    positions: publicPositions,
    reconstructed,
  };
}

async function refreshPlayerEquity(gameId: string, sessionId: string, portfolioId: string): Promise<void> {
  const game = (await sql<GameRow>(`select * from games where id = $1`, [gameId]))[0];
  const prices = await sql<{ ticker: string; close: string }>(
    `select ticker, close from market_prices where session_id = $1`,
    [sessionId],
  );
  const priceMap = Object.fromEntries(prices.map((row) => [row.ticker, n(row.close)]));
  const session = (await sql<{ session_index: number }>(`select session_index from market_sessions where id = $1`, [sessionId]))[0];
  const book = await loadBook(portfolioId, priceMap, n(game.starting_capital));
  await sql(
    `insert into equity_points (game_id, portfolio_id, session_id, session_index, equity)
     values ($1,$2,$3,$4,$5)
     on conflict (portfolio_id, session_id) do update set equity = excluded.equity`,
    [gameId, portfolioId, sessionId, session.session_index, book.equity],
  );
}

async function refreshEquity(gameId: string, sessionId: string): Promise<void> {
  const game = (await sql<GameRow>(`select * from games where id = $1`, [gameId]))[0];
  const prices = await sql<{ ticker: string; close: string }>(
    `select ticker, close from market_prices where session_id = $1`,
    [sessionId],
  );
  const priceMap = Object.fromEntries(prices.map((row) => [row.ticker, n(row.close)]));
  const portfolios = await sql<{ id: string }>(`select id from portfolios where game_id = $1`, [gameId]);
  const session = (await sql<{ session_index: number }>(`select session_index from market_sessions where id = $1`, [sessionId]))[0];
  for (const portfolio of portfolios) {
    const book = await loadBook(portfolio.id, priceMap, n(game.starting_capital));
    await sql(
      `insert into equity_points (game_id, portfolio_id, session_id, session_index, equity)
       values ($1,$2,$3,$4,$5)
       on conflict (portfolio_id, session_id) do update set equity = excluded.equity`,
      [gameId, portfolio.id, sessionId, session.session_index, book.equity],
    );
  }
}

async function snapshotRisk(gameId: string, sessionId: string): Promise<void> {
  const portfolios = await sql<{ id: string }>(`select id from portfolios where game_id = $1`, [gameId]);
  const prices = await sql<{ ticker: string; close: string }>(
    `select ticker, close from market_prices where session_id = $1`,
    [sessionId],
  );
  const priceMap = Object.fromEntries(prices.map((row) => [row.ticker, n(row.close)]));
  for (const portfolio of portfolios) {
    const book = await loadBook(portfolio.id, priceMap, 0);
    const curve = await sql<{ equity: string }>(
      `select equity from equity_points where portfolio_id = $1 order by session_index`,
      [portfolio.id],
    );
    const maxWeight = book.positions.reduce((max, position) => Math.max(max, position.weight), 0);
    const invested = book.positions.reduce((sum, position) => sum + position.marketValue, 0);
    await sql(
      `insert into risk_snapshots (id, game_id, portfolio_id, session_id, equity, cash, gross_exposure, max_position_weight, drawdown)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id(),
        gameId,
        portfolio.id,
        sessionId,
        book.equity,
        book.cash,
        book.equity > 0 ? invested / book.equity : 0,
        maxWeight,
        maxDrawdownPct(curve.map((point) => ({ equity: n(point.equity) }))) / 100,
      ],
    );
  }
}

async function completeOpenedSession(gameId: string, sessionId: string, sessionIndex: number): Promise<void> {
  await runCompetitorTurns(gameId, sessionId);
  await refreshEquity(gameId, sessionId);
  await snapshotRisk(gameId, sessionId);
  await sql(
    `update games set status = 'active', current_session_index = $2, updated_at = now()
     where id = $1 and current_session_index <= $2`,
    [gameId, sessionIndex],
  );
}

async function recoverInterruptedAdvance(gameId: string): Promise<void> {
  const game = (await sql<GameRow & { updated_at: string }>(`select * from games where id = $1`, [gameId]))[0];
  if (!game || game.status !== "advancing") return;
  const nextIndex = game.current_session_index + 1;
  const existing = await sql<{ id: string }>(
    `select id from market_sessions where game_id = $1 and session_index = $2`,
    [gameId, nextIndex],
  );
  if (existing[0]) {
    await completeOpenedSession(gameId, existing[0].id, nextIndex);
    return;
  }
  const lock = await sql<{ created_at: string }>(
    `select created_at from advance_locks where game_id = $1 and from_session_index = $2`,
    [gameId, game.current_session_index],
  );
  const stamp = lock[0]?.created_at ?? game.updated_at;
  const ageMs = Date.now() - new Date(stamp).getTime();
  if (ageMs < 120_000) return;
  await sql(`delete from advance_locks where game_id = $1 and from_session_index = $2`, [gameId, game.current_session_index]);
  await sql(`update games set status = 'active', updated_at = now() where id = $1 and status = 'advancing'`, [gameId]);
}

async function finishGame(gameId: string): Promise<void> {
  const current = (await sql<{ status: string }>(`select status from games where id = $1`, [gameId]))[0];
  if (!current || current.status === "completed") return;
  const claimed = await sql<{ id: string }>(
    `update games set status = 'advancing', updated_at = now()
     where id = $1 and status = 'active' returning id`,
    [gameId],
  );
  if (!claimed[0]) return;
  const game = (await sql<GameRow>(`select * from games where id = $1`, [gameId]))[0];
  const session = await currentSession(gameId);
  await refreshEquity(gameId, session.id);
  const priceRows = await sql<{ ticker: string; close: string; previous_close: string }>(
    `select ticker, close, previous_close from market_prices where session_id = $1`,
    [session.id],
  );
  const priceMap = Object.fromEntries(priceRows.map((row) => [row.ticker, n(row.close)]));
  const playerPortfolio = await portfolioByParticipant(gameId, "player");
  const playerBook = await loadBook(playerPortfolio.id, priceMap, n(game.starting_capital));
  const playerTrades = await sql<{ ticker: string; side: string; quantity: string; price: string; realized_pnl: string }>(
    `select ticker, side, quantity, price, realized_pnl from executions where portfolio_id = $1`,
    [playerPortfolio.id],
  );
  const player = await portfolioByParticipant(gameId, "player");
  const sam = await portfolioByParticipant(gameId, "sam");
  const jas = await portfolioByParticipantOptional(gameId, "jas");
  const playerCurve = await sql<{ equity: string }>(
    `select equity from equity_points where portfolio_id = $1 order by session_index`,
    [player.id],
  );
  const samCurve = await sql<{ equity: string }>(
    `select equity from equity_points where portfolio_id = $1 order by session_index`,
    [sam.id],
  );
  const jasCurve = jas
    ? await sql<{ equity: string }>(
        `select equity from equity_points where portfolio_id = $1 order by session_index`,
        [jas.id],
      )
    : [];
  const bench = await sql<{ close: string }>(
    `select p.close from market_prices p join market_sessions s on s.id = p.session_id
     where p.game_id = $1 and p.ticker = $2 order by s.session_index`,
    [gameId, game.benchmark_ticker],
  );
  const benchCurve = bench.map((row) => ({ equity: n(row.close) }));
  const playerScore = scorePortfolio({
    startingCapital: n(game.starting_capital),
    equityCurve: playerCurve.map((row) => ({ equity: n(row.equity) })),
    benchmarkCurve: benchCurve,
  });
  const samScore = scorePortfolio({
    startingCapital: n(game.starting_capital),
    equityCurve: samCurve.map((row) => ({ equity: n(row.equity) })),
    benchmarkCurve: benchCurve,
  });
  const jasScore = jas
    ? scorePortfolio({
        startingCapital: n(game.starting_capital),
        equityCurve: jasCurve.map((row) => ({ equity: n(row.equity) })),
        benchmarkCurve: benchCurve,
      })
    : null;
  const ranked = [
    { name: "You", score: playerScore.combined },
    { name: "SAM Ltd.", score: samScore.combined },
    ...(jasScore ? [{ name: "JAS CORP", score: jasScore.combined }] : []),
  ].sort((a, b) => b.score - a.score);
  const payload = {
    player: scoreView(playerCurve, playerScore, n(game.starting_capital)),
    sam: scoreView(samCurve, samScore, n(game.starting_capital)),
    jas: jasScore ? scoreView(jasCurve, jasScore, n(game.starting_capital)) : undefined,
    winner: ranked[0].score === ranked[1].score ? "Tie" : ranked[0].name,
    analysis: analyzePlayer({
      trades: playerTrades.map((trade) => ({
        ticker: trade.ticker,
        side: trade.side,
        quantity: n(trade.quantity),
        price: n(trade.price),
        realizedPnl: n(trade.realized_pnl),
      })),
      holdings: playerBook.positions,
      cashWeight: playerBook.equity > 0 ? playerBook.cash / playerBook.equity : 1,
      sessionReturns: priceRows.map((row) => ({
        ticker: row.ticker,
        changePct: n(row.previous_close) > 0 ? (n(row.close) / n(row.previous_close) - 1) * 100 : 0,
      })),
    }),
  };
  await sql(
    `insert into game_results (game_id, payload) values ($1,$2)
     on conflict (game_id) do update set payload = excluded.payload`,
    [gameId, JSON.stringify(payload)],
  );
  await sql(`update market_sessions set status = 'closed' where id = $1`, [session.id]);
  await sql(`update games set status = 'completed', updated_at = now() where id = $1`, [gameId]);
}

function scoreView(
  curve: { equity: string }[],
  score: {
    totalReturnPct: number;
    maxDrawdownPct: number;
    riskAdjusted: number;
    riskMethod: "short-horizon-volatility" | "insufficient-history" | "none" | "volatility" | "single-session-fallback";
    realizedVolatilityPct: number;
    downsideDeviationPct: number;
    returnScore: number;
    riskScore: number;
    drawdownScore: number;
    benchmarkScore: number;
    singleSessionFallback: number | null;
    benchmarkReturnPct: number;
    benchmarkRelativePct: number;
    combined: number;
  },
  startingCapital: number,
) {
  return {
    finalEquity: curve.at(-1) ? n(curve.at(-1)!.equity) : startingCapital,
    totalReturnPct: score.totalReturnPct,
    maxDrawdownPct: score.maxDrawdownPct,
    riskAdjusted: score.riskAdjusted,
    riskMethod: score.riskMethod,
    realizedVolatilityPct: score.realizedVolatilityPct,
    downsideDeviationPct: score.downsideDeviationPct,
    returnScore: score.returnScore,
    riskScore: score.riskScore,
    drawdownScore: score.drawdownScore,
    benchmarkScore: score.benchmarkScore,
    singleSessionFallback: score.singleSessionFallback,
    benchmarkReturnPct: score.benchmarkReturnPct,
    benchmarkRelativePct: score.benchmarkRelativePct,
    combined: score.combined,
  };
}

async function insertFundamentals(
  tx: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  gameId: string,
  sessionId: string,
  row: Fundamentals,
) {
  await tx.query(
    `insert into company_fundamentals (
      game_id, session_id, ticker, revenue_growth, gross_margin, operating_margin, fcf_margin, debt_to_cash, pe_ratio, analyst_revision
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      gameId,
      sessionId,
      row.ticker,
      row.revenueGrowth,
      row.grossMargin,
      row.operatingMargin,
      row.fcfMargin,
      row.debtToCash,
      row.peRatio,
      row.analystRevision,
    ],
  );
}

type GameRow = {
  id: string;
  owner_sub: string;
  owner_stage: string;
  name: string;
  status: string;
  scenario: string;
  base_currency: string;
  starting_capital: string;
  start_date: string;
  end_date: string;
  current_session_index: number;
  volatility: string;
  event_intensity: string;
  market_conditions_mode: string;
  benchmark_ticker: string;
  max_position_pct: string;
  allow_fractional: boolean;
  seed: string;
  generator_version?: number;
  ui_language?: string;
  data_source: string;
  data_note: string;
  ai_mode: string;
  error_message: string | null;
};

async function loadOwnedGame(viewer: Viewer, gameId: string): Promise<GameRow> {
  const rows = await sql<GameRow>(`select * from games where id = $1 and owner_sub = $2 and owner_stage = $3`, [
    gameId,
    viewer.sub,
    viewer.stage,
  ]);
  if (!rows[0]) throw new Error("Competition not found.");
  return rows[0];
}

async function currentSession(gameId: string) {
  const game = (await sql<{ current_session_index: number }>(`select current_session_index from games where id = $1`, [gameId]))[0];
  const rows = await sql<{ id: string; session_date: string; session_index: number }>(
    `select id, session_date, session_index from market_sessions where game_id = $1 and session_index = $2`,
    [gameId, game.current_session_index],
  );
  if (!rows[0]) throw new Error("Current session is missing.");
  return rows[0];
}

async function portfolioByParticipant(gameId: string, participant: string) {
  const row = await portfolioByParticipantOptional(gameId, participant);
  if (!row) throw new Error("Portfolio not found.");
  return row;
}

async function portfolioByParticipantOptional(gameId: string, participant: string) {
  const rows = await sql<{ id: string }>(`select id from portfolios where game_id = $1 and participant = $2`, [
    gameId,
    participant,
  ]);
  return rows[0] ?? null;
}

async function withFallbackPrices(portfolioId: string, prices: Record<string, number>, tickers: string[]) {
  const next = { ...prices };
  const missing = tickers.filter((ticker) => next[ticker] == null);
  if (missing.length === 0) return next;
  const portfolio = (await sql<{ game_id: string }>(`select game_id from portfolios where id = $1`, [portfolioId]))[0];
  if (!portfolio) throw new Error(`Portfolio ${portfolioId} was not found.`);
  for (const ticker of missing) {
    const row = (
      await sql<{ close: string }>(
        `select p.close from market_prices p
         join market_sessions s on s.id = p.session_id
         where p.game_id = $1 and p.ticker = $2
         order by s.session_index desc limit 1`,
        [portfolio.game_id, ticker],
      )
    )[0];
    if (!row) throw new Error(`Portfolio ${portfolioId} has no recorded price for ${ticker}.`);
    console.error(`Portfolio ${portfolioId} used the last recorded price for ${ticker}.`);
    next[ticker] = n(row.close);
  }
  return next;
}

export function matchRivalFill<T extends { id: string; ticker: string; side: string }>(
  order: { ticker: string; side: string; orderId?: string },
  remaining: T[],
): T | null {
  const index = remaining.findIndex((row) =>
    order.orderId ? row.id === order.orderId && row.ticker === order.ticker && row.side === order.side : row.ticker === order.ticker && row.side === order.side,
  );
  if (index < 0) return null;
  return remaining.splice(index, 1)[0];
}

async function rivalActions(
  gameId: string,
  sessionId: string,
  portfolioId: string,
  participant: string,
  positions: PublicPosition[],
  orders: { id: string; ticker: string; side: string; quantity: string; status: string; participant: string; session_id: string }[],
): Promise<SamAction[]> {
  const decisions = await sql<{ id: string; decision: SamDecision | string }>(
    `select id, decision from ai_decisions where game_id = $1 and session_id = $2 and portfolio_id = $3 order by created_at`,
    [gameId, sessionId, portfolioId],
  );
  const fills = orders.filter((order) => order.participant === participant && order.status === "filled" && order.session_id === sessionId);
  const actions: SamAction[] = [];
  for (const decisionRow of decisions) {
    const decision = typeof decisionRow.decision === "string" ? JSON.parse(decisionRow.decision) : decisionRow.decision;
    const remaining = [...fills];
    let filled = 0;
    for (const order of decision.orders ?? []) {
      if (order.side === "hold") continue;
      const orderId = "orderId" in order ? String((order as { orderId?: string }).orderId ?? "") : "";
      const fill = matchRivalFill({ ticker: order.ticker, side: order.side, orderId: orderId || undefined }, remaining);
      if (!fill) continue;
      filled += 1;
      const position = positions.find((row) => row.ticker === order.ticker);
      actions.push({
        decisionId: decisionRow.id,
        ticker: order.ticker,
        side: order.side,
        quantity: n(fill.quantity),
        allocationPct: order.allocationPct,
        positionAfterPct: position ? position.weight * 100 : 0,
        summary: decision.summary,
        thesis: decision.thesis,
        expectedCatalyst: decision.expectedCatalyst,
        risk: decision.risks?.[0] ?? "The cited catalyst may not persist.",
        invalidation: decision.invalidation,
      });
    }
    if (filled === 0) {
      actions.push({
        decisionId: decisionRow.id,
        ticker: "CASH",
        side: "hold",
        quantity: 0,
        allocationPct: 0,
        positionAfterPct: 0,
        summary: decision.summary,
        thesis: decision.thesis,
        expectedCatalyst: decision.expectedCatalyst,
        risk: decision.risks?.[0] ?? "The cited catalyst may not persist.",
        invalidation: decision.invalidation,
      });
    }
  }
  return actions;
}

async function isUniverseTicker(gameId: string, ticker: string): Promise<boolean> {
  const rows = await sql(`select 1 from company_fundamentals where game_id = $1 and ticker = $2 limit 1`, [gameId, ticker]);
  return rows.length > 0;
}

function rivalView(
  name: string,
  book: Awaited<ReturnType<typeof loadBook>> | null,
  startingCapital: number,
  actions: SamAction[],
): GameView["sam"] {
  if (!book) {
    return {
      name,
      joined: false,
      cash: startingCapital,
      equity: startingCapital,
      invested: 0,
      unrealizedPnl: 0,
      realizedPnl: 0,
      totalReturnPct: 0,
      holdingsCount: 0,
      positions: [],
      actions,
    };
  }
  return {
    name,
    joined: true,
    cash: book.cash,
    equity: book.equity,
    invested: book.invested,
    unrealizedPnl: book.unrealizedPnl,
    realizedPnl: book.realizedPnl,
    totalReturnPct: ((book.equity - startingCapital) / startingCapital) * 100,
    holdingsCount: book.positions.length,
    positions: book.positions,
    actions,
  };
}

async function pricingEvents(gameId: string, sessionIndex: number, current: GeneratedEvent[]) {
  const prior = await sql<{
    magnitude: string;
    exposures: { ticker: string; exposure: number }[] | string;
    duration_sessions: number | null;
    session_index: number;
  }>(
    `select e.magnitude, e.exposures, e.duration_sessions, s.session_index
     from market_events e join market_sessions s on s.id = e.session_id
     where e.game_id = $1 and s.session_index < $2`,
    [gameId, sessionIndex],
  );
  const carried = prior.flatMap((event) => {
    const age = sessionIndex - event.session_index;
    const duration = event.duration_sessions ?? 1;
    if (age <= 0 || age >= duration) return [];
    const exposures = typeof event.exposures === "string" ? JSON.parse(event.exposures) : event.exposures;
    return [{ magnitude: n(event.magnitude) * 0.5 ** age, exposures }];
  });
  return [...current.map((event) => ({ magnitude: event.magnitude, exposures: event.exposures })), ...carried];
}

export function defaultWindow(): { startDate: string; endDate: string } {
  const startDate = todayUtc();
  return { startDate, endDate: addTradingDays(startDate, 10) };
}

void money;
void num;
void lookupAsset;
