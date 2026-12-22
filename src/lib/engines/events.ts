import { sessionRng } from "../rng";
import { getScenario } from "../scenarios";
import type { UniverseAsset } from "../universe";

export type GeneratedEvent = {
  scope: "macro" | "sector" | "company";
  headline: string;
  summary: string;
  magnitude: number;
  exposures: { ticker: string; exposure: number }[];
  source: "model" | "ai";
  category: string;
  sentiment: "positive" | "negative" | "mixed";
  durationSessions: number;
};

export const TEMPLATES: Record<string, { headline: string; summary: string; sector?: string; sign: number; category?: string; duration?: number }[]> = {
  "ai-boom": [
    {
      headline: "Cloud providers lift AI infrastructure spending plans",
      summary: "Hyperscalers describe a larger multi-year buildout for accelerators, networking, and power.",
      sector: "Semiconductors",
      sign: 1,
      category: "data-center investment expansion",
      duration: 3,
    },
    {
      headline: "Enterprise buyers accelerate GPU cluster orders",
      summary: "Procurement notes point to longer lead times for high-end accelerators and servers.",
      sector: "Technology",
      sign: 1,
      category: "data-center investment expansion",
      duration: 2,
    },
    {
      headline: "Power and cooling suppliers report a fuller order book",
      summary: "Data-center buildouts pull through electrical equipment and server demand.",
      sector: "Industrials",
      sign: 1,
      category: "data-center investment expansion",
      duration: 2,
    },
  ],
  "semiconductor-crisis": [
    {
      headline: "Export controls tighten on advanced chip equipment",
      summary: "New licensing rules slow shipments of leading-edge tools and selected accelerators.",
      sector: "Semiconductors",
      sign: -1,
    },
    {
      headline: "A key substrate supplier reports a production halt",
      summary: "Packaging capacity is constrained, raising the risk of delayed deliveries.",
      sector: "Semiconductors",
      sign: -1,
    },
    {
      headline: "Customers delay accelerator orders amid shipment uncertainty",
      summary: "The disruption hits both chip designers and the equipment makers that supply them.",
      sector: "Semiconductors",
      sign: -1,
    },
  ],
  "bull-market": [
    {
      headline: "Growth data comes in ahead of forecasts",
      summary: "Stronger activity and resilient spending lift the broad equity tape.",
      sign: 1,
    },
    {
      headline: "Credit spreads tighten as risk appetite returns",
      summary: "Easier financial conditions support higher equity multiples.",
      sign: 1,
    },
    {
      headline: "Consumer spending holds up better than feared",
      summary: "Household demand gives cyclicals and platforms a firmer backdrop.",
      sign: 1,
    },
  ],
  "bear-market": [
    {
      headline: "Guidance cuts spread across cyclical industries",
      summary: "Weaker demand commentary pressures valuations and risk appetite.",
      sign: -1,
    },
    {
      headline: "Hiring plans cool and inventories rise",
      summary: "The growth scare hits companies with operating leverage first.",
      sign: -1,
    },
    {
      headline: "Investors rotate toward cash and defensive assets",
      summary: "The simulated tape rewards balance-sheet strength over expansion stories.",
      sign: -1,
    },
  ],
  "rate-shock": [
    {
      headline: "Central bank delivers a surprise policy move",
      summary: "Rate expectations reprice quickly, hitting long-duration assets and lifting cash yields.",
      sector: "Rates",
      sign: -1,
    },
    {
      headline: "Long-end yields jump after the policy surprise",
      summary: "Discount rates reset, and richly valued growth names feel the pressure.",
      sector: "Rates",
      sign: -1,
    },
    {
      headline: "Funding markets reprice the path of policy",
      summary: "The shock changes the relative appeal of cash, bonds, and equities.",
      sign: -1,
    },
  ],
  "earnings-season": [
    {
      headline: "A large technology company posts an earnings surprise",
      summary: "The print resets near-term expectations for peers with similar demand exposure.",
      sector: "Technology",
      sign: 1,
    },
    {
      headline: "Cloud backlog commentary splits the software group",
      summary: "Some platforms raise outlooks while others flag slower deal cycles.",
      sector: "Technology",
      sign: 1,
    },
    {
      headline: "Margin guidance becomes the market's main debate",
      summary: "Investors reward operating leverage and punish spending that does not convert.",
      sector: "Technology",
      sign: -1,
    },
  ],
  "custom-hybrid": [
    {
      headline: "Fictional policy note shifts sector leadership",
      summary: "The simulated session introduces a discrete shock on top of the real starting market.",
      sign: 1,
    },
    {
      headline: "A fictional supply agreement reshuffles competitive positions",
      summary: "The event is invented for the session and priced through company exposures.",
      sign: 1,
    },
    {
      headline: "Simulated demand data surprises the consensus path",
      summary: "The hybrid market keeps the real starting quotes and invents the next development.",
      sign: -1,
    },
  ],
};

export const CURRENT_GENERATOR_VERSION = 2;

export function generateModelEvents(input: {
  seed: string;
  sessionIndex: number;
  scenarioId: string;
  assets: UniverseAsset[];
  intensity: "low" | "medium" | "high";
  generatorVersion?: number;
}): GeneratedEvent[] {
  const rand = sessionRng(input.seed, input.sessionIndex, "events");
  const templates = TEMPLATES[input.scenarioId] ?? TEMPLATES["custom-hybrid"];
  const count = input.intensity === "low" ? 1 : input.intensity === "high" ? 3 : 2;
  const events: GeneratedEvent[] = [];
  const scenario = getScenario(input.scenarioId);

  const used = new Set<string>();
  for (let i = 0; i < count; i += 1) {
    const unused = templates.filter((item) => !used.has(item.headline));
    const pool = unused.length > 0 ? unused : templates;
    const template = pool[Math.floor(rand() * pool.length)];
    used.add(template.headline);
    const size = 0.008 + rand() * 0.018;
    const flip = rand() > 0.25 ? 1 : -0.4;
    const version = input.generatorVersion ?? CURRENT_GENERATOR_VERSION;
    const magnitude = version >= 2 ? size * template.sign : size * template.sign * flip;
    const exposures = input.assets.map((asset) => {
      let exposure = 0.15;
      if (template.sector && asset.sector === template.sector) exposure = 0.85;
      else if (template.sector && asset.assetType === "etf" && asset.sector === template.sector) exposure = 0.7;
      else if (!template.sector) exposure = 0.45;
      if (asset.ticker === "INTC" && input.scenarioId === "semiconductor-crisis") exposure *= 0.6;
      if (asset.sector === "Rates") exposure = template.sector === "Rates" ? 0.9 : -0.2;
      return { ticker: asset.ticker, exposure: Number(exposure.toFixed(2)) };
    });
    events.push({
      scope: template.sector ? "sector" : "macro",
      headline: template.headline,
      summary: `${template.summary} Scenario context: ${scenario.name}.`,
      magnitude: Number(magnitude.toFixed(4)),
      exposures,
      source: "model",
      category: template.category ?? (template.sector ? "sector development" : "market development"),
      sentiment: magnitude > 0.002 ? "positive" : magnitude < -0.002 ? "negative" : "mixed",
      durationSessions: template.duration ?? 2,
    });
  }

  const companies = input.assets.filter((asset) => asset.assetType !== "etf");
  if (companies.length > 0 && rand() > 0.45) {
    const asset = companies[Math.floor(rand() * companies.length)];
    const beat = rand() > 0.5;
    const magnitude = Number(((beat ? 1 : -1) * (0.01 + rand() * 0.02)).toFixed(4));
    events.push({
      scope: "company",
      headline: `${asset.name} ${beat ? "raises" : "cuts"} its operating outlook`,
      summary: `Company-specific commentary changes the simulated earnings path for ${asset.ticker}.`,
      magnitude,
      exposures: input.assets.map((row) => ({
        ticker: row.ticker,
        exposure: row.ticker === asset.ticker ? 1 : row.sector === asset.sector ? 0.2 : 0,
      })),
      source: "model",
      category: beat ? "revenue guidance upgrade" : "revenue guidance downgrade",
      sentiment: beat ? "positive" : "negative",
      durationSessions: 2,
    });
  }

  return events;
}
