export type ScenarioId =
  | "ai-boom"
  | "semiconductor-crisis"
  | "bull-market"
  | "bear-market"
  | "rate-shock"
  | "earnings-season"
  | "custom-hybrid";

export type Scenario = {
  id: ScenarioId;
  name: string;
  description: string;
  marketBias: number;
  sectorBias: Record<string, number>;
  defaultUniverse: string;
  defaultBenchmark: string;
};

export const SCENARIOS: Scenario[] = [
  {
    id: "ai-boom",
    name: "AI Boom",
    description: "AI infrastructure and semiconductor demand surge.",
    marketBias: 0.0025,
    sectorBias: { Semiconductors: 0.004, Technology: 0.002, Industrials: 0.0015 },
    defaultUniverse: "aiInfrastructure",
    defaultBenchmark: "QQQ",
  },
  {
    id: "semiconductor-crisis",
    name: "Semiconductor Crisis",
    description: "Supply-chain disruption and export restrictions.",
    marketBias: -0.0015,
    sectorBias: { Semiconductors: -0.006, Technology: -0.002 },
    defaultUniverse: "semiconductors",
    defaultBenchmark: "SMH",
  },
  {
    id: "bull-market",
    name: "Bull Market",
    description: "Strong economic growth and positive sentiment.",
    marketBias: 0.003,
    sectorBias: { "Broad Market": 0.001, Technology: 0.001 },
    defaultUniverse: "bigTech",
    defaultBenchmark: "SPY",
  },
  {
    id: "bear-market",
    name: "Bear Market",
    description: "Falling valuations and weaker economic conditions.",
    marketBias: -0.003,
    sectorBias: { Technology: -0.002, Semiconductors: -0.0025, Rates: 0.001 },
    defaultUniverse: "bigTech",
    defaultBenchmark: "SPY",
  },
  {
    id: "rate-shock",
    name: "Interest Rate Shock",
    description: "Unexpected central-bank policy changes.",
    marketBias: -0.001,
    sectorBias: { Rates: -0.004, Technology: -0.002, "Broad Market": -0.001 },
    defaultUniverse: "etfs",
    defaultBenchmark: "SPY",
  },
  {
    id: "earnings-season",
    name: "Tech Earnings Season",
    description: "Company-specific earnings surprises.",
    marketBias: 0.0005,
    sectorBias: { Technology: 0.001, Semiconductors: 0.001 },
    defaultUniverse: "bigTech",
    defaultBenchmark: "QQQ",
  },
  {
    id: "custom-hybrid",
    name: "Custom Hybrid",
    description: "Real-world market foundation plus fictional events.",
    marketBias: 0,
    sectorBias: {},
    defaultUniverse: "semiconductors",
    defaultBenchmark: "SPY",
  },
];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((scenario) => scenario.id === id) ?? SCENARIOS[6];
}

export const VOLATILITY = {
  low: { daily: 0.007, label: "Low" },
  medium: { daily: 0.013, label: "Medium" },
  high: { daily: 0.024, label: "High" },
} as const;

export const EVENT_INTENSITY = {
  low: 0.6,
  medium: 1,
  high: 1.5,
} as const;
