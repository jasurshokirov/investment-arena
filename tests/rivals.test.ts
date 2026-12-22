import { describe, expect, it } from "vitest";
import { decideJas } from "../src/lib/engines/jas";
import { decideSamDeterministic } from "../src/lib/engines/sam";

const fundamentals = [
  {
    ticker: "NVDA",
    revenueGrowth: 0.42,
    grossMargin: 0.73,
    operatingMargin: 0.58,
    fcfMargin: 0.4,
    debtToCash: 0.2,
    peRatio: 38,
    analystRevision: 0.04,
  },
  {
    ticker: "INTC",
    revenueGrowth: 0.02,
    grossMargin: 0.36,
    operatingMargin: 0.04,
    fcfMargin: -0.02,
    debtToCash: 0.9,
    peRatio: 28,
    analystRevision: -0.05,
  },
];

const events = [
  {
    headline: "Export controls tighten",
    summary: "A negative semiconductor shock.",
    magnitude: -0.03,
    exposures: [
      { ticker: "NVDA", exposure: 0.9 },
      { ticker: "INTC", exposure: 0.4 },
    ],
  },
];

describe("rival decisions", () => {
  it("lets SAM react to the sign of an event rather than treating every exposure as positive", () => {
    const decision = decideSamDeterministic({
      cash: 100000,
      equity: 100000,
      positions: [],
      prices: { NVDA: 100, INTC: 50 },
      returns: { NVDA: -0.02, INTC: -0.01 },
      fundamentals,
      events,
      sectors: { NVDA: "Semiconductors", INTC: "Semiconductors" },
      maxPositionPct: 35,
    });
    const nvdaBuy = decision.orders.find((order) => order.ticker === "NVDA" && order.side === "buy");
    expect(nvdaBuy).toBeUndefined();
    expect(decision.thesis.includes("NVDA") || decision.summary.includes("held")).toBe(true);
  });

  it("keeps JAS CORP inside its name and cash limits on a negative tape", () => {
    const decision = decideJas({
      cash: 100000,
      equity: 100000,
      positions: [],
      prices: { NVDA: 100, INTC: 50 },
      returns: { NVDA: -0.03, INTC: -0.01 },
      fundamentals,
      events,
      sectors: { NVDA: "Semiconductors", INTC: "Semiconductors" },
      maxPositionPct: 35,
      scenario: "semiconductor-crisis",
      volatility: "high",
    });
    for (const order of decision.orders) {
      if (order.side === "buy") expect(order.allocationPct).toBeLessThanOrEqual(16);
    }
    const invested = decision.orders
      .filter((order) => order.side === "buy")
      .reduce((sum, order) => sum + order.allocationPct, 0);
    expect(invested).toBeLessThanOrEqual(75);
  });
});
