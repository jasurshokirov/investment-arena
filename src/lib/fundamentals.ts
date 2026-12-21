export type Fundamentals = {
  ticker: string;
  revenueGrowth: number;
  grossMargin: number;
  operatingMargin: number;
  fcfMargin: number;
  debtToCash: number;
  peRatio: number;
  analystRevision: number;
};

const SEED: Record<string, Omit<Fundamentals, "ticker" | "analystRevision">> = {
  NVDA: { revenueGrowth: 0.42, grossMargin: 0.73, operatingMargin: 0.58, fcfMargin: 0.4, debtToCash: 0.2, peRatio: 38 },
  AMD: { revenueGrowth: 0.22, grossMargin: 0.5, operatingMargin: 0.22, fcfMargin: 0.16, debtToCash: 0.15, peRatio: 42 },
  MRVL: { revenueGrowth: 0.18, grossMargin: 0.51, operatingMargin: 0.18, fcfMargin: 0.14, debtToCash: 0.6, peRatio: 36 },
  MU: { revenueGrowth: 0.28, grossMargin: 0.38, operatingMargin: 0.24, fcfMargin: 0.12, debtToCash: 0.4, peRatio: 18 },
  AVGO: { revenueGrowth: 0.2, grossMargin: 0.74, operatingMargin: 0.42, fcfMargin: 0.38, debtToCash: 1.1, peRatio: 32 },
  TSM: { revenueGrowth: 0.24, grossMargin: 0.56, operatingMargin: 0.45, fcfMargin: 0.22, debtToCash: 0.25, peRatio: 24 },
  ASML: { revenueGrowth: 0.14, grossMargin: 0.51, operatingMargin: 0.32, fcfMargin: 0.24, debtToCash: 0.2, peRatio: 34 },
  INTC: { revenueGrowth: 0.02, grossMargin: 0.36, operatingMargin: 0.04, fcfMargin: -0.02, debtToCash: 0.9, peRatio: 28 },
  QCOM: { revenueGrowth: 0.08, grossMargin: 0.56, operatingMargin: 0.28, fcfMargin: 0.24, debtToCash: 0.5, peRatio: 16 },
  AMAT: { revenueGrowth: 0.1, grossMargin: 0.47, operatingMargin: 0.29, fcfMargin: 0.22, debtToCash: 0.3, peRatio: 22 },
  LRCX: { revenueGrowth: 0.12, grossMargin: 0.48, operatingMargin: 0.3, fcfMargin: 0.24, debtToCash: 0.35, peRatio: 24 },
  AAPL: { revenueGrowth: 0.06, grossMargin: 0.46, operatingMargin: 0.31, fcfMargin: 0.26, debtToCash: 0.8, peRatio: 30 },
  MSFT: { revenueGrowth: 0.14, grossMargin: 0.69, operatingMargin: 0.45, fcfMargin: 0.32, debtToCash: 0.4, peRatio: 34 },
  GOOGL: { revenueGrowth: 0.12, grossMargin: 0.58, operatingMargin: 0.32, fcfMargin: 0.24, debtToCash: 0.1, peRatio: 24 },
  AMZN: { revenueGrowth: 0.11, grossMargin: 0.48, operatingMargin: 0.11, fcfMargin: 0.08, debtToCash: 0.5, peRatio: 36 },
  META: { revenueGrowth: 0.16, grossMargin: 0.81, operatingMargin: 0.4, fcfMargin: 0.3, debtToCash: 0.2, peRatio: 26 },
  NFLX: { revenueGrowth: 0.13, grossMargin: 0.46, operatingMargin: 0.27, fcfMargin: 0.18, debtToCash: 0.7, peRatio: 40 },
  ORCL: { revenueGrowth: 0.09, grossMargin: 0.7, operatingMargin: 0.3, fcfMargin: 0.18, debtToCash: 2.2, peRatio: 28 },
  CRM: { revenueGrowth: 0.09, grossMargin: 0.77, operatingMargin: 0.2, fcfMargin: 0.24, debtToCash: 0.4, peRatio: 38 },
  ANET: { revenueGrowth: 0.18, grossMargin: 0.64, operatingMargin: 0.42, fcfMargin: 0.34, debtToCash: 0.05, peRatio: 40 },
  VRT: { revenueGrowth: 0.2, grossMargin: 0.36, operatingMargin: 0.16, fcfMargin: 0.1, debtToCash: 0.8, peRatio: 32 },
  DELL: { revenueGrowth: 0.1, grossMargin: 0.22, operatingMargin: 0.08, fcfMargin: 0.05, debtToCash: 1.6, peRatio: 16 },
  SMCI: { revenueGrowth: 0.3, grossMargin: 0.14, operatingMargin: 0.08, fcfMargin: 0.02, debtToCash: 0.7, peRatio: 18 },
};

export function seedFundamentals(ticker: string, assetType: string): Fundamentals {
  if (assetType === "etf") {
    return {
      ticker,
      revenueGrowth: 0.06,
      grossMargin: 0,
      operatingMargin: 0,
      fcfMargin: 0,
      debtToCash: 0,
      peRatio: 22,
      analystRevision: 0,
    };
  }
  const seed = SEED[ticker] ?? {
    revenueGrowth: 0.08,
    grossMargin: 0.4,
    operatingMargin: 0.15,
    fcfMargin: 0.1,
    debtToCash: 0.6,
    peRatio: 22,
  };
  return { ticker, ...seed, analystRevision: 0 };
}

export function evolveFundamentals(
  current: Fundamentals,
  sessionReturn: number,
  eventShock: number,
): Fundamentals {
  const shock = sessionReturn * 0.35 + eventShock * 0.8;
  return {
    ...current,
    revenueGrowth: clamp(current.revenueGrowth + shock * 0.15, -0.4, 0.8),
    grossMargin: clamp(current.grossMargin + shock * 0.04, 0.02, 0.9),
    operatingMargin: clamp(current.operatingMargin + shock * 0.05, -0.2, 0.7),
    fcfMargin: clamp(current.fcfMargin + shock * 0.04, -0.2, 0.6),
    peRatio: clamp(current.peRatio * (1 + sessionReturn * 0.8), 4, 120),
    analystRevision: clamp(shock, -0.2, 0.2),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
