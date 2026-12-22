import { gaussian, sessionRng } from "../rng";
import { EVENT_INTENSITY, VOLATILITY, getScenario } from "../scenarios";
import type { UniverseAsset } from "../universe";

export type PriceComponents = {
  market: number;
  sector: number;
  company: number;
  event: number;
  noise: number;
  total: number;
};

export type SimulatedBar = {
  ticker: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  previousClose: number;
  components: PriceComponents;
};

export type EventImpact = {
  ticker: string;
  exposure: number;
};

export type PricingEvent = {
  magnitude: number;
  exposures: EventImpact[];
};

export function clampReturn(value: number): number {
  return Math.max(-0.18, Math.min(0.18, value));
}

export function simulateSessionPrices(input: {
  seed: string;
  sessionIndex: number;
  scenarioId: string;
  volatility: keyof typeof VOLATILITY;
  eventIntensity: keyof typeof EVENT_INTENSITY;
  assets: UniverseAsset[];
  previousCloses: Record<string, number>;
  events: PricingEvent[];
  marketBiasOverride?: number;
}): { bars: SimulatedBar[]; marketReturn: number } {
  const scenario = getScenario(input.scenarioId);
  const sigma = VOLATILITY[input.volatility].daily;
  const intensity = EVENT_INTENSITY[input.eventIntensity];
  const marketRand = sessionRng(input.seed, input.sessionIndex, "market");
  const bias = input.marketBiasOverride ?? scenario.marketBias;
  const marketReturn = clampReturn(bias + gaussian(marketRand) * sigma);

  const bars = input.assets.map((asset) => {
    const previousClose = input.previousCloses[asset.ticker];
    if (!previousClose || previousClose <= 0) {
      throw new Error(`Missing previous close for ${asset.ticker}`);
    }
    const rand = sessionRng(input.seed, input.sessionIndex, asset.ticker);
    const sectorRand = sessionRng(input.seed, input.sessionIndex, `sector:${asset.sector}`);
    const diversified = asset.assetType === "etf";
    const sectorCommon = gaussian(sectorRand) * sigma * (diversified ? 0.22 : 0.42);
    const sector = (scenario.sectorBias[asset.sector] ?? 0) + sectorCommon + gaussian(rand) * sigma * (diversified ? 0.08 : 0.16);
    const company = gaussian(rand) * sigma * (diversified ? 0.12 : 0.45);
    let event = 0;
    for (const item of input.events) {
      const exposure = item.exposures.find((row) => row.ticker === asset.ticker)?.exposure ?? 0;
      event += exposure * item.magnitude * intensity;
    }
    const noise = gaussian(rand) * sigma * (diversified ? 0.22 : 0.55);
    const eventScale = diversified ? 0.65 : 1;
    const total = clampReturn(asset.beta * marketReturn + sector + company + event * eventScale + noise);
    const close = roundPrice(previousClose * (1 + total));
    const open = roundPrice(previousClose * (1 + total * 0.35 + gaussian(rand) * sigma * 0.15));
    const high = roundPrice(Math.max(open, close) * (1 + Math.abs(gaussian(rand)) * sigma * 0.25));
    const low = roundPrice(Math.min(open, close) * (1 - Math.abs(gaussian(rand)) * sigma * 0.25));
    const volume = Math.round(1_000_000 + rand() * 8_000_000);
    return {
      ticker: asset.ticker,
      open,
      high: Math.max(high, open, close),
      low: Math.max(0.01, Math.min(low, open, close)),
      close,
      volume,
      previousClose,
      components: {
        market: asset.beta * marketReturn,
        sector,
        company,
        event: event * eventScale,
        noise,
        total,
      },
    };
  });

  return { bars, marketReturn };
}

export function openingBars(
  assets: UniverseAsset[],
  closes: Record<string, number>,
): SimulatedBar[] {
  return assets.map((asset) => {
    const close = closes[asset.ticker];
    if (!close || close <= 0) throw new Error(`Missing starting price for ${asset.ticker}`);
    return {
      ticker: asset.ticker,
      open: close,
      high: close,
      low: close,
      close,
      volume: 0,
      previousClose: close,
      components: { market: 0, sector: 0, company: 0, event: 0, noise: 0, total: 0 },
    };
  });
}

function roundPrice(value: number): number {
  return Math.max(0.01, Math.round(value * 10000) / 10000);
}
