import type { Fundamentals } from "../fundamentals";
import type { SamDecision } from "../ai/schemas";

export type SamContext = {
  cash: number;
  equity: number;
  positions: { ticker: string; quantity: number; marketValue: number; weight: number; unrealizedPct: number }[];
  prices: Record<string, number>;
  returns: Record<string, number>;
  fundamentals: Fundamentals[];
  events: { headline: string; summary: string; magnitude?: number; exposures: { ticker: string; exposure: number }[] }[];
  sectors: Record<string, string>;
  maxPositionPct: number;
};

export function decideSamDeterministic(context: SamContext): SamDecision {
  const scores = context.fundamentals.map((row) => {
    const eventTilt = context.events.reduce((sum, event) => {
      const exposure = event.exposures.find((item) => item.ticker === row.ticker)?.exposure ?? 0;
      return sum + exposure * Math.sign(event.magnitude || 0);
    }, 0);
    const valuation = row.peRatio > 0 ? Math.max(-1, Math.min(1, (28 - row.peRatio) / 28)) : 0;
    const growth = Math.max(-1, Math.min(1, row.revenueGrowth * 2));
    const quality = Math.max(-1, Math.min(1, row.operatingMargin * 2));
    const revision = row.analystRevision;
    const momentum = Math.max(-1, Math.min(1, (context.returns[row.ticker] ?? 0) * 8));
    const held = context.positions.find((position) => position.ticker === row.ticker);
    const stretch = held && held.unrealizedPct > 18 ? -0.25 : 0;
    const deteriorating = row.analystRevision < -0.04 && row.operatingMargin < 0.1 ? -0.3 : 0;
    const score =
      valuation * 0.24 +
      growth * 0.24 +
      quality * 0.16 +
      momentum * 0.12 +
      eventTilt * 0.28 +
      revision * 0.16 +
      stretch +
      deteriorating;
    return { ticker: row.ticker, score, held, eventTilt };
  });

  scores.sort((a, b) => b.score - a.score);
  const orders: SamDecision["orders"] = [];

  for (const position of context.positions) {
    const scored = scores.find((row) => row.ticker === position.ticker);
    if (!scored) continue;
    if (scored.score < -0.15 || position.weight > context.maxPositionPct / 100) {
      orders.push({
        ticker: position.ticker,
        side: "sell",
        allocationPct: scored.score < -0.35 ? 100 : 50,
        orderType: "market",
      });
    }
  }

  const cashWeight = context.equity > 0 ? context.cash / context.equity : 1;
  if (cashWeight > 0.12) {
    for (const row of scores.slice(0, 3)) {
      if (row.score < 0.12 || row.eventTilt < -0.4) continue;
      if (orders.some((order) => order.ticker === row.ticker)) continue;
      const currentWeight = (row.held?.weight ?? 0) * 100;
      const target = Math.min(context.maxPositionPct, 18);
      const add = Math.max(0, Math.min(15, target - currentWeight));
      if (add >= 4) {
        orders.push({
          ticker: row.ticker,
          side: "buy",
          allocationPct: Number(add.toFixed(2)),
          orderType: "market",
        });
      }
    }
  }

  const chosen = orders.slice(0, 4);
  const traded = chosen.map((order) => `${order.side} ${order.ticker}`).join(", ");
  const lead = scores[0];
  const held = context.positions.map((position) => position.ticker).join(", ") || "cash";
  return {
    orders: chosen,
    thesis: chosen.length
      ? `SAM is acting on ${traded} after ranking valuation, growth, quality, and the signed event tape. Current holdings: ${held}.`
      : `SAM is holding ${held} because no new order cleared its research and risk screen.`,
    evidence: [
      "Public session news and company developments only",
      "Current portfolio weights and cash",
      "Simulated fundamentals and valuation multiples",
    ],
    expectedCatalyst: "The next few sessions should confirm whether the event impulse persists in fundamentals.",
    risks: ["Event reversal", "Concentration in one sector", "Valuation compression"],
    invalidation: "A sharp deterioration in margins or a reversal of the cited catalyst.",
    confidence: lead ? Math.max(0.35, Math.min(0.78, 0.5 + lead.score / 3)) : 0.4,
    summary:
      chosen.length === 0
        ? "SAM held cash and existing positions. No order cleared the research and risk screen."
        : `SAM submitted ${chosen.length} market order${chosen.length === 1 ? "" : "s"}: ${traded}.`,
    marketConditions: "SAM used only the current session prices, news, and simulated fundamentals.",
    bullCase: lead ? [`${lead.ticker} currently ranks highest on the public research screen.`] : ["No name currently clears the buy screen."],
    bearCase: ["A negative event or valuation compression can reverse the current ranking."],
    portfolioImplications: `Cash is ${(cashWeight * 100).toFixed(1)}% of equity before these orders.`,
    recommendedAction: chosen.length ? traded : "hold",
  };
}
