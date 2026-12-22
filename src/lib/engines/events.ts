import { sessionRng } from "../rng";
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
      summary: "The tape rewards balance-sheet strength over expansion stories.",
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
      headline: "Policy note shifts sector leadership",
      summary: "A policy development changes which sectors lead the session.",
      sign: 1,
    },
    {
      headline: "A supply agreement reshuffles competitive positions",
      summary: "A new supply agreement changes competitive positions across the group.",
      sign: 1,
    },
    {
      headline: "Demand data surprises the consensus path",
      summary: "New demand figures come in away from the path investors had been using.",
      sign: -1,
    },
  ],
};

export const CURRENT_GENERATOR_VERSION = 3;

export type EventFundamentals = {
  ticker: string;
  revenueGrowth: number;
  operatingMargin: number;
  analystRevision: number;
};

const COMPANY_STORIES: {
  headline: (name: string) => string;
  summary: (name: string, ticker: string, detail: string) => string;
  sign: number;
  category: string;
  sectors?: string[];
}[] = [
  {
    headline: (name) => `${name} says customers are pulling orders forward`,
    summary: (name, ticker, detail) =>
      `${name} told investors that several customers moved purchases into this quarter. ${detail} The useful question is whether those orders are new demand or just earlier timing.`,
    sign: 1,
    category: "order intake",
  },
  {
    headline: (name) => `${name} says customers are waiting before they commit`,
    summary: (name, ticker, detail) =>
      `${name} said buyers are delaying decisions rather than cancelling outright. ${detail} A pause can still cut near-term revenue even if the sector headline stays calm.`,
    sign: -1,
    category: "order slowdown",
  },
  {
    headline: (name) => `${name} raises its margin outlook after better pricing`,
    summary: (name, ticker, detail) =>
      `${name} now expects a wider operating margin, citing firmer prices and steadier costs. ${detail} The upgrade is more convincing if sales are not being pulled forward.`,
    sign: 1,
    category: "margin upgrade",
  },
  {
    headline: (name) => `${name} says costs are rising faster than it can reprice`,
    summary: (name, ticker, detail) =>
      `${name} warned that input costs are moving faster than contract prices. ${detail} Margin pressure can matter more than a stable sales comment.`,
    sign: -1,
    category: "margin pressure",
  },
  {
    headline: (name) => `${name} signs a multi-year supply deal with a large customer`,
    summary: (name, ticker, detail) =>
      `${name} confirmed a multi-year supply agreement. ${detail} The value depends on volume, and the customer can still slip shipments into a later quarter.`,
    sign: 1,
    category: "customer win",
  },
  {
    headline: (name) => `${name} loses a slot in a major customer program`,
    summary: (name, ticker, detail) =>
      `${name} is no longer the lead supplier on a key program. ${detail} That is a company problem even if peers in the same sector are unchanged.`,
    sign: -1,
    category: "share loss",
  },
  {
    headline: (name) => `${name} sees stronger demand for its newest products`,
    summary: (name, ticker, detail) =>
      `${name} said the newest products are taking a larger share of orders. ${detail} Mix helps only if the older lines are not fading faster than the new ones grow.`,
    sign: 1,
    category: "product mix",
    sectors: ["Semiconductors", "Technology"],
  },
  {
    headline: (name) => `${name} flags a yield problem on a key production line`,
    summary: (name, ticker, detail) =>
      `${name} said output on one line is below plan. ${detail} A yield miss can delay shipments even when customer demand is intact.`,
    sign: -1,
    category: "production yield",
    sectors: ["Semiconductors", "Industrials"],
  },
  {
    headline: (name) => `${name} reports a larger cloud and software backlog`,
    summary: (name, ticker, detail) =>
      `${name} said contracted work not yet recognized as revenue has grown. ${detail} Backlog helps later sessions only if customers do not push start dates out.`,
    sign: 1,
    category: "backlog",
    sectors: ["Technology", "Communication"],
  },
  {
    headline: (name) => `${name} says a large renewal is taking longer to close`,
    summary: (name, ticker, detail) =>
      `${name} said one large renewal is still open past the usual date. ${detail} A delayed renewal is not a lost customer yet, but it does leave the next session exposed.`,
    sign: -1,
    category: "renewal delay",
    sectors: ["Technology", "Communication", "Consumer"],
  },
];

export function generateModelEvents(input: {
  seed: string;
  sessionIndex: number;
  scenarioId: string;
  assets: UniverseAsset[];
  intensity: "low" | "medium" | "high";
  generatorVersion?: number;
  fundamentals?: EventFundamentals[];
}): GeneratedEvent[] {
  const rand = sessionRng(input.seed, input.sessionIndex, "events");
  const templates = TEMPLATES[input.scenarioId] ?? TEMPLATES["custom-hybrid"];
  const count = input.intensity === "low" ? 1 : input.intensity === "high" ? 3 : 2;
  const events: GeneratedEvent[] = [];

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
      summary: template.summary,
      magnitude: Number(magnitude.toFixed(4)),
      exposures,
      source: "model",
      category: template.category ?? (template.sector ? "sector development" : "market development"),
      sentiment: magnitude > 0.002 ? "positive" : magnitude < -0.002 ? "negative" : "mixed",
      durationSessions: template.duration ?? 2,
    });
  }

  const version = input.generatorVersion ?? CURRENT_GENERATOR_VERSION;
  if (version >= 3) {
    events.push(...companyStories(input));
    return events;
  }

  const companies = input.assets.filter((asset) => asset.assetType !== "etf");
  if (companies.length > 0 && rand() > 0.45) {
    const asset = companies[Math.floor(rand() * companies.length)];
    const beat = rand() > 0.5;
    const magnitude = Number(((beat ? 1 : -1) * (0.01 + rand() * 0.02)).toFixed(4));
    events.push({
      scope: "company",
      headline: `${asset.name} ${beat ? "raises" : "cuts"} its operating outlook`,
      summary: `Company commentary changes the earnings path for ${asset.ticker}.`,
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

function tickerLabel(ticker: string): string {
  return ticker;
}

function companyStories(input: {
  seed: string;
  sessionIndex: number;
  scenarioId: string;
  assets: UniverseAsset[];
  fundamentals?: EventFundamentals[];
}): GeneratedEvent[] {
  const rand = sessionRng(input.seed, input.sessionIndex, "company-events");
  const companies = input.assets.filter((asset) => asset.assetType !== "etf");
  const used = new Set<number>();
  return companies.map((asset) => {
    const facts = input.fundamentals?.find((row) => row.ticker === asset.ticker);
    const preferPositive = (facts?.analystRevision ?? 0) + (facts?.revenueGrowth ?? 0) + ((facts?.operatingMargin ?? 0.15) - 0.15) > 0;
    const scenarioTilt = input.scenarioId === "bear-market" || input.scenarioId === "semiconductor-crisis" ? -1 : 1;
    const wantPositive = rand() > 0.42 ? preferPositive : scenarioTilt > 0;
    const choices = COMPANY_STORIES.map((story, index) => ({ story, index })).filter(
      (item) =>
        (wantPositive ? item.story.sign > 0 : item.story.sign < 0) &&
        !used.has(item.index) &&
        (!item.story.sectors || item.story.sectors.includes(asset.sector)),
    );
    const pool = choices.length > 0 ? choices : COMPANY_STORIES.map((story, index) => ({ story, index }));
    const picked = pool[Math.floor(rand() * pool.length)];
    used.add(picked.index);
    if (used.size >= COMPANY_STORIES.length) used.clear();
    const size = 0.01 + rand() * 0.016;
    const detail = facts
      ? `${tickerLabel(asset.ticker)} is carrying revenue growth of ${(facts.revenueGrowth * 100).toFixed(1)}%, an operating margin of ${(facts.operatingMargin * 100).toFixed(1)}%, and an estimate revision of ${(facts.analystRevision * 100).toFixed(1)}%.`
      : `${tickerLabel(asset.ticker)} should be read against the market headline, not on its own.`;
    const magnitude = Number((picked.story.sign * size).toFixed(4));
    return {
      scope: "company" as const,
      headline: picked.story.headline(asset.name),
      summary: picked.story.summary(asset.name, asset.ticker, detail),
      magnitude,
      exposures: input.assets.map((row) => ({
        ticker: row.ticker,
        exposure: row.ticker === asset.ticker ? 1 : row.sector === asset.sector ? 0.25 : 0,
      })),
      source: "model" as const,
      category: picked.story.category,
      sentiment: picked.story.sign > 0 ? ("positive" as const) : ("negative" as const),
      durationSessions: 2,
    };
  });
}
