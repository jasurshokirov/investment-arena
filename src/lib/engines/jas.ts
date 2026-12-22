import type { Fundamentals } from "../fundamentals";
import type { SamDecision } from "../ai/schemas";

export type JasContext = {
  cash: number;
  equity: number;
  positions: { ticker: string; quantity: number; marketValue: number; weight: number; unrealizedPct: number }[];
  prices: Record<string, number>;
  returns: Record<string, number>;
  fundamentals: Fundamentals[];
  events: {
    headline: string;
    summary: string;
    magnitude: number;
    exposures: { ticker: string; exposure: number }[];
  }[];
  sectors: Record<string, string>;
  maxPositionPct: number;
  scenario: string;
  volatility: string;
  priorThesis?: string;
};

type ScoredName = {
  ticker: string;
  score: number;
  sector: string;
  eventImpact: number;
  heldWeight: number;
};

export function decideJas(context: JasContext): SamDecision {
  const sectorPe = medianBySector(context);
  const scored: ScoredName[] = context.fundamentals.map((row) => {
    const eventImpact = context.events.reduce((sum, event) => {
      const exposure = event.exposures.find((item) => item.ticker === row.ticker)?.exposure ?? 0;
      return sum + exposure * event.magnitude;
    }, 0);
    const peerPe = sectorPe[context.sectors[row.ticker] ?? ""] ?? 28;
    const valuation = row.peRatio > 0 ? clamp((peerPe - row.peRatio) / Math.max(peerPe, 1), -1, 1) : 0;
    const growth = clamp(row.revenueGrowth * 1.6, -1, 1);
    const quality = clamp(row.operatingMargin * 1.4 + row.fcfMargin * 0.8, -1, 1);
    const leverage = clamp(0.4 - row.debtToCash * 0.25, -0.6, 0.4);
    const revision = clamp(row.analystRevision * 2.5, -1, 1);
    const chase = (context.returns[row.ticker] ?? 0) > 0.03 && eventImpact <= 0 ? -0.28 : 0;
    const downside = (context.returns[row.ticker] ?? 0) < -0.03 && row.peRatio > peerPe ? -0.15 : 0;
    const held = context.positions.find((position) => position.ticker === row.ticker);
    const broken = held && held.unrealizedPct < -8 && revision < 0 ? -0.35 : 0;
    const score =
      valuation * 0.22 +
      growth * 0.18 +
      quality * 0.2 +
      leverage * 0.08 +
      revision * 0.12 +
      clamp(eventImpact * 12, -1, 1) * 0.28 +
      chase +
      downside +
      broken;
    return {
      ticker: row.ticker,
      score,
      sector: context.sectors[row.ticker] ?? "Unclassified",
      eventImpact,
      heldWeight: held?.weight ?? 0,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const cashFloor = cashFloorFor(context);
  const nameCap = Math.min(context.maxPositionPct, 16) / 100;
  const sectorCap = 0.38;
  const orders: SamDecision["orders"] = [];
  const sectorWeight = currentSectorWeights(context);

  for (const position of context.positions) {
    const row = scored.find((item) => item.ticker === position.ticker);
    if (!row) continue;
    const overweight = position.weight > nameCap + 0.02;
    const thesisBroken = row.score < -0.05 || (row.eventImpact < -0.01 && position.unrealizedPct < 0);
    if (overweight || thesisBroken) {
      orders.push({
        ticker: position.ticker,
        side: "sell",
        allocationPct: thesisBroken && row.score < -0.2 ? 100 : 40,
        orderType: "market",
      });
      sectorWeight[row.sector] = Math.max(0, (sectorWeight[row.sector] ?? 0) - position.weight * (thesisBroken ? 1 : 0.4));
    }
  }

  let cashWeight = context.equity > 0 ? context.cash / context.equity : 1;
  for (const row of scored) {
    if (orders.length >= 5) break;
    if (row.score < 0.18) continue;
    if (orders.some((order) => order.ticker === row.ticker)) continue;
    const room = Math.max(0, nameCap - row.heldWeight);
    const sectorRoom = Math.max(0, sectorCap - (sectorWeight[row.sector] ?? 0));
    const spendable = Math.max(0, cashWeight - cashFloor);
    const add = Math.min(room, sectorRoom, spendable, 0.08 + Math.min(0.04, row.score / 10));
    if (add < 0.03) continue;
    orders.push({
      ticker: row.ticker,
      side: "buy",
      allocationPct: Number((add * 100).toFixed(2)),
      orderType: "market",
    });
    cashWeight -= add;
    sectorWeight[row.sector] = (sectorWeight[row.sector] ?? 0) + add;
  }

  const lead = scored[0];
  const buys = orders.filter((order) => order.side === "buy");
  const sells = orders.filter((order) => order.side === "sell");
  const traded = orders.map((order) => `${order.side} ${order.ticker}`).join(", ");
  const held = context.positions.map((position) => position.ticker).join(", ") || "cash";
  return {
    orders,
    thesis: orders.length
      ? `JAS CORP is acting on ${traded} as a quality and valuation desk, not a momentum desk. Current holdings: ${held}.${context.priorThesis ? ` Previous thesis: ${context.priorThesis}` : ""}`
      : `JAS CORP is holding ${held} because no name clears its valuation, quality, event, and concentration screen.`,
    evidence: [
      "Signed event impact, not headline count alone",
      "Sector-relative valuation and balance-sheet quality",
      "Position, sector, and cash limits before any order",
    ],
    expectedCatalyst: "The next sessions should confirm whether the event changed earnings power rather than only the tape.",
    risks: ["A false event signal", "Sector crowding", "Paying up after a one-day spike"],
    invalidation: "Margins, revisions, or the cited catalyst reverse while the position is still open.",
    confidence: lead ? clamp(0.48 + lead.score / 2.4, 0.4, 0.86) : 0.42,
    summary:
      orders.length === 0
        ? "JAS CORP held cash and existing positions. No order cleared the valuation, event, and risk screen."
        : `JAS CORP submitted ${buys.length} buy and ${sells.length} sell order${orders.length === 1 ? "" : "s"}: ${traded}.`,
    marketConditions: "JAS CORP used only the current session prices, news, and simulated fundamentals.",
    bullCase: lead ? [`${lead.ticker} currently ranks highest on the stricter JAS screen.`] : ["No name currently clears the buy screen."],
    bearCase: ["Sector crowding or a false event signal can invalidate a new semiconductor add."],
    portfolioImplications: `Cash floor is ${(cashFloor * 100).toFixed(0)}% and no name may exceed ${(nameCap * 100).toFixed(0)}%.`,
    recommendedAction: orders.length ? traded : "hold",
  };
}

function cashFloorFor(context: JasContext): number {
  if (context.scenario === "bear-market" || context.scenario === "semiconductor-crisis" || context.volatility === "high") {
    return 0.25;
  }
  return 0.15;
}

function currentSectorWeights(context: JasContext): Record<string, number> {
  const weights: Record<string, number> = {};
  for (const position of context.positions) {
    const sector = context.sectors[position.ticker] ?? "Unclassified";
    weights[sector] = (weights[sector] ?? 0) + position.weight;
  }
  return weights;
}

function medianBySector(context: JasContext): Record<string, number> {
  const groups: Record<string, number[]> = {};
  for (const row of context.fundamentals) {
    const sector = context.sectors[row.ticker] ?? "Unclassified";
    groups[sector] ??= [];
    if (row.peRatio > 0) groups[sector].push(row.peRatio);
  }
  const medians: Record<string, number> = {};
  for (const [sector, values] of Object.entries(groups)) {
    const sorted = [...values].sort((a, b) => a - b);
    medians[sector] = sorted[Math.floor(sorted.length / 2)] ?? 28;
  }
  return medians;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
