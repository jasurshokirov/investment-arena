import { describe, expect, it } from "vitest";
import {
  executeFill,
  reconstructFromLedger,
  type LedgerEntry,
  type Lot,
} from "../src/lib/engines/trading";
import { scorePortfolio } from "../src/lib/engines/scoring";
import { simulateSessionPrices } from "../src/lib/engines/pricing";
import { ASSETS } from "../src/lib/universe";

describe("trading engine", () => {
  it("decreases cash by quantity, price, slippage, and fees on a buy", () => {
    const fill = executeFill({
      side: "buy",
      ticker: "MRVL",
      quantity: 100,
      marketPrice: 200,
      cash: 100000,
      lots: [],
      allowFractional: true,
      slippageBps: 5,
      feeBps: 1,
      lotId: "lot-1",
    });
    expect(fill.price).toBe("200.1000");
    expect(fill.cashAfter).toBe("79988.00");
    expect(fill.positionQuantity).toBe("100.000000");
  });

  it("increases cash on a full sale and realizes lot P&L", () => {
    const buy = executeFill({
      side: "buy",
      ticker: "MRVL",
      quantity: 10,
      marketPrice: 100,
      cash: 10000,
      lots: [],
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-1",
    });
    const sell = executeFill({
      side: "sell",
      ticker: "MRVL",
      quantity: 10,
      marketPrice: 110,
      cash: buy.cashAfter,
      lots: buy.lots,
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-2",
    });
    expect(sell.cashAfter).toBe("10100.00");
    expect(sell.realizedPnl).toBe("100.00");
    expect(sell.positionQuantity).toBe("0.000000");
  });

  it("keeps remaining quantity and FIFO cost basis after a partial sale", () => {
    const first = executeFill({
      side: "buy",
      ticker: "NVDA",
      quantity: 10,
      marketPrice: 100,
      cash: 10000,
      lots: [],
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-1",
    });
    const second = executeFill({
      side: "buy",
      ticker: "NVDA",
      quantity: 10,
      marketPrice: 120,
      cash: first.cashAfter,
      lots: first.lots,
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-2",
    });
    const sell = executeFill({
      side: "sell",
      ticker: "NVDA",
      quantity: 4,
      marketPrice: 130,
      cash: second.cashAfter,
      lots: second.lots,
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-3",
    });
    expect(sell.positionQuantity).toBe("16.000000");
    expect(sell.averageCost).toBe("112.5000");
    expect(sell.realizedPnl).toBe("120.00");
  });

  it("supports fractional share quantities", () => {
    const fill = executeFill({
      side: "buy",
      ticker: "AAPL",
      quantity: 1.25,
      marketPrice: 200,
      cash: 1000,
      lots: [],
      allowFractional: true,
      slippageBps: 0,
      feeBps: 0,
      lotId: "lot-1",
    });
    expect(fill.positionQuantity).toBe("1.250000");
    expect(fill.cashAfter).toBe("750.00");
  });

  it("reconstructs cash and positions from the immutable ledger", () => {
    const entries: LedgerEntry[] = [
      { entryType: "OPENING_CASH", ticker: null, quantityDelta: "0", cashDelta: "100000", realizedPnl: "0" },
      { entryType: "BUY", ticker: "MRVL", quantityDelta: "10", cashDelta: "-2000", realizedPnl: "0" },
      { entryType: "SELL", ticker: "MRVL", quantityDelta: "-4", cashDelta: "880", realizedPnl: "80" },
      { entryType: "BUY", ticker: "MRVL", quantityDelta: "3", cashDelta: "-690", realizedPnl: "0" },
    ];
    const book = reconstructFromLedger(entries);
    expect(book.cash).toBe("98190.00");
    expect(book.positions.MRVL).toBe("9.000000");
    expect(book.realizedPnl).toBe("80.00");
  });

  it("rejects a sale larger than the open position", () => {
    const lots: Lot[] = [
      { id: "1", ticker: "AMD", quantity: "2", remaining: "2", costPerShare: "10" },
    ];
    expect(() =>
      executeFill({
        side: "sell",
        ticker: "AMD",
        quantity: 3,
        marketPrice: 10,
        cash: 0,
        lots,
        allowFractional: true,
        lotId: "x",
      }),
    ).toThrow(/cannot sell/i);
  });
});

describe("pricing and scoring", () => {
  it("changes prices through the return model rather than an external price write", () => {
    const assets = ASSETS.filter((asset) => asset.ticker === "NVDA" || asset.ticker === "AMD");
    const result = simulateSessionPrices({
      seed: "test-seed",
      sessionIndex: 1,
      scenarioId: "ai-boom",
      volatility: "medium",
      eventIntensity: "medium",
      assets,
      previousCloses: { NVDA: 100, AMD: 100 },
      events: [
        {
          magnitude: 0.02,
          exposures: [
            { ticker: "NVDA", exposure: 1 },
            { ticker: "AMD", exposure: 0.5 },
          ],
        },
      ],
    });
    expect(result.bars).toHaveLength(2);
    expect(result.bars[0].components.event).toBeGreaterThan(0);
    expect(result.bars[0].close).not.toBe(100);
    const again = simulateSessionPrices({
      seed: "test-seed",
      sessionIndex: 1,
      scenarioId: "ai-boom",
      volatility: "medium",
      eventIntensity: "medium",
      assets,
      previousCloses: { NVDA: 100, AMD: 100 },
      events: [
        {
          magnitude: 0.02,
          exposures: [
            { ticker: "NVDA", exposure: 1 },
            { ticker: "AMD", exposure: 0.5 },
          ],
        },
      ],
    });
    expect(again.bars[0].close).toBe(result.bars[0].close);
    const semis = ASSETS.filter((asset) => asset.sector === "Semiconductors").slice(0, 6);
    const closes = Object.fromEntries(semis.map((asset) => [asset.ticker, 100]));
    const paths = Array.from({ length: 40 }, (_, index) =>
      simulateSessionPrices({
        seed: `sector-${index}`,
        sessionIndex: 1,
        scenarioId: "ai-boom",
        volatility: "high",
        eventIntensity: "high",
        assets: semis,
        previousCloses: closes,
        events: [],
      }),
    );
    const series = (ticker: string) => paths.map((path) => path.bars.find((bar) => bar.ticker === ticker)!.close / 100 - 1);
    const nvda = series("NVDA");
    const amd = series("AMD");
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const nvdaMean = mean(nvda);
    const amdMean = mean(amd);
    let cov = 0;
    let nvdaVar = 0;
    let amdVar = 0;
    for (let i = 0; i < nvda.length; i += 1) {
      cov += (nvda[i] - nvdaMean) * (amd[i] - amdMean);
      nvdaVar += (nvda[i] - nvdaMean) ** 2;
      amdVar += (amd[i] - amdMean) ** 2;
    }
    expect(cov / Math.sqrt(nvdaVar * amdVar)).toBeGreaterThan(0.35);
  });

  it("recomputes the combined score from stored equity curves", () => {
    const score = scorePortfolio({
      startingCapital: 100000,
      equityCurve: [{ equity: 100000 }, { equity: 102000 }, { equity: 101000 }, { equity: 108000 }],
      benchmarkCurve: [{ equity: 100 }, { equity: 101 }, { equity: 100.5 }, { equity: 103 }],
    });
    expect(score.totalReturnPct).toBeCloseTo(8, 6);
    expect(score.combined).toBeGreaterThan(50);
    const again = scorePortfolio({
      startingCapital: 100000,
      equityCurve: [{ equity: 100000 }, { equity: 102000 }, { equity: 101000 }, { equity: 108000 }],
      benchmarkCurve: [{ equity: 100 }, { equity: 101 }, { equity: 100.5 }, { equity: 103 }],
    });
    expect(again.combined).toBe(score.combined);
    expect(score.benchmarkRelativePct).toBeCloseTo(5, 6);
    const short = scorePortfolio({
      startingCapital: 100000,
      equityCurve: [{ equity: 100000 }, { equity: 101000 }],
      benchmarkCurve: [{ equity: 100 }, { equity: 100.5 }],
    });
    expect(short.riskMethod).toBe("insufficient-history");
    expect(short.riskAdjusted).toBe(0);
    expect(short.singleSessionFallback).not.toBe(0);
    expect(short.riskScore).toBe(50);
    const losing = scorePortfolio({
      startingCapital: 100000,
      equityCurve: [{ equity: 100000 }, { equity: 98000 }, { equity: 95000 }],
      benchmarkCurve: [{ equity: 100 }, { equity: 99 }, { equity: 97 }],
    });
    expect(losing.riskMethod).toBe("short-horizon-volatility");
    expect(losing.riskScore).toBeGreaterThan(0);
    expect(losing.riskScore).toBeLessThan(100);
  });

  it("distinguishes conservative, aggressive, losing, stable, and cash books", () => {
    const bench = [{ equity: 100 }, { equity: 100 }, { equity: 100 }];
    const score = (equity: number[]) =>
      scorePortfolio({
        startingCapital: 100000,
        equityCurve: equity.map((value) => ({ equity: value })),
        benchmarkCurve: bench,
      });
    const conservative = score([100000, 100400, 100800]);
    const aggressive = score([100000, 106000, 98000, 109000]);
    const losing = score([100000, 97000, 94000]);
    const stable = score([100000, 100050, 100020]);
    const cash = score([100000, 100000, 100000]);
    expect(conservative.riskMethod).toBe("short-horizon-volatility");
    expect(aggressive.realizedVolatilityPct).toBeGreaterThan(conservative.realizedVolatilityPct);
    expect(aggressive.riskScore).toBeLessThan(conservative.riskScore);
    expect(losing.totalReturnPct).toBeLessThan(0);
    expect(losing.downsideDeviationPct).toBeGreaterThan(stable.downsideDeviationPct);
    expect(stable.riskScore).toBeGreaterThan(aggressive.riskScore);
    expect(cash.realizedVolatilityPct).toBe(0);
    expect(cash.riskScore).toBe(100);
    expect(cash.totalReturnPct).toBe(0);
    expect(cash.maxDrawdownPct).toBe(0);
  });
});
