export type GameStatus = "active" | "advancing" | "completed" | "failed";

export type CreateGameInput = {
  name: string;
  scenario: string;
  tickers: string[];
  startingCapital: number;
  baseCurrency: "USD" | "JPY";
  startDate: string;
  endDate: string;
  volatility: "low" | "medium" | "high";
  eventIntensity: "low" | "medium" | "high";
  marketConditionsMode: "ai" | "manual";
  marketBias?: number;
  benchmarkTicker: string;
  maxPositionPct: number;
  allowFractional: boolean;
};

export type PublicPosition = {
  ticker: string;
  name: string;
  quantity: number;
  averageCost: number;
  price: number;
  marketValue: number;
  unrealizedPnl: number;
  weight: number;
};

export type PublicOrder = {
  id: string;
  ticker: string;
  side: string;
  quantity: number;
  status: string;
  price: number | null;
  cashDelta: number | null;
  realizedPnl: number | null;
  submittedAt: string;
  participant: string;
};

export type SamAction = {
  decisionId: string;
  ticker: string;
  side: string;
  quantity: number;
  allocationPct: number;
  positionAfterPct: number;
  summary: string;
};

export type GameView = {
  id: string;
  name: string;
  status: GameStatus;
  scenario: string;
  baseCurrency: string;
  startingCapital: number;
  startDate: string;
  endDate: string;
  sessionIndex: number;
  sessionCount: number;
  sessionDate: string;
  volatility: string;
  eventIntensity: string;
  benchmarkTicker: string;
  dataSource: string;
  dataNote: string;
  aiMode: string;
  errorMessage: string | null;
  cash: number;
  equity: number;
  dailyPnl: number;
  totalPnl: number;
  totalReturnPct: number;
  positions: PublicPosition[];
  prices: {
    ticker: string;
    name: string;
    sector: string;
    assetType: string;
    close: number;
    previousClose: number;
    changePct: number;
    history: { date: string; open: number; high: number; low: number; close: number }[];
  }[];
  events: { id: string; scope: string; headline: string; summary: string; source: string }[];
  macro: Record<string, unknown>;
  fundamentals: {
    ticker: string;
    revenueGrowth: number;
    grossMargin: number;
    operatingMargin: number;
    peRatio: number;
    analystRevision: number;
  }[];
  orders: PublicOrder[];
  equityCurve: { date: string; player: number; sam: number; jas: number; benchmark: number }[];
  sam: RivalView;
  jas: RivalView;
  results: null | {
    player: ScoreView;
    sam: ScoreView;
    jas?: ScoreView;
    winner: string;
  };
};

export type RivalView = {
  name: string;
  cash: number;
  equity: number;
  totalReturnPct: number;
  positions: PublicPosition[];
  actions: SamAction[];
};

export type ScoreView = {
  finalEquity: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  riskAdjusted: number;
  combined: number;
};
