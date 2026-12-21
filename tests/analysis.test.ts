import { describe, expect, it } from "vitest";
import { analyzePlayer } from "../src/lib/engines/analysis";

describe("post-game analysis", () => {
  it("names the best sale and a concentration issue from recorded trades", () => {
    const analysis = analyzePlayer({
      trades: [
        { ticker: "NVDA", side: "sell", quantity: 2, price: 120, realizedPnl: 40 },
        { ticker: "AMD", side: "sell", quantity: 1, price: 80, realizedPnl: -15 },
      ],
      holdings: [{ ticker: "NVDA", name: "NVIDIA", unrealizedPnl: 10, weight: 0.42 }],
      cashWeight: 0.2,
      sessionReturns: [{ ticker: "AVGO", changePct: 3.2 }],
    });
    expect(analysis.bestTrade).toContain("NVDA");
    expect(analysis.worstTrade).toContain("AMD");
    expect(analysis.concentration).toContain("42.0%");
    expect(analysis.missedOpportunity).toContain("AVGO");
  });
});
