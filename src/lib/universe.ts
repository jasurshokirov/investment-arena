export type AssetType = "stock" | "etf";

export type UniverseAsset = {
  ticker: string;
  name: string;
  assetType: AssetType;
  sector: string;
  beta: number;
};

export const ASSETS: UniverseAsset[] = [
  { ticker: "NVDA", name: "NVIDIA", assetType: "stock", sector: "Semiconductors", beta: 1.7 },
  { ticker: "AMD", name: "Advanced Micro Devices", assetType: "stock", sector: "Semiconductors", beta: 1.8 },
  { ticker: "MRVL", name: "Marvell Technology", assetType: "stock", sector: "Semiconductors", beta: 1.6 },
  { ticker: "MU", name: "Micron Technology", assetType: "stock", sector: "Semiconductors", beta: 1.5 },
  { ticker: "AVGO", name: "Broadcom", assetType: "stock", sector: "Semiconductors", beta: 1.3 },
  { ticker: "TSM", name: "Taiwan Semiconductor", assetType: "stock", sector: "Semiconductors", beta: 1.2 },
  { ticker: "ASML", name: "ASML Holding", assetType: "stock", sector: "Semiconductors", beta: 1.3 },
  { ticker: "INTC", name: "Intel", assetType: "stock", sector: "Semiconductors", beta: 1.1 },
  { ticker: "QCOM", name: "Qualcomm", assetType: "stock", sector: "Semiconductors", beta: 1.2 },
  { ticker: "AMAT", name: "Applied Materials", assetType: "stock", sector: "Semiconductors", beta: 1.4 },
  { ticker: "LRCX", name: "Lam Research", assetType: "stock", sector: "Semiconductors", beta: 1.5 },
  { ticker: "AAPL", name: "Apple", assetType: "stock", sector: "Technology", beta: 1.2 },
  { ticker: "MSFT", name: "Microsoft", assetType: "stock", sector: "Technology", beta: 1.1 },
  { ticker: "GOOGL", name: "Alphabet", assetType: "stock", sector: "Communication", beta: 1.1 },
  { ticker: "AMZN", name: "Amazon", assetType: "stock", sector: "Consumer", beta: 1.2 },
  { ticker: "META", name: "Meta Platforms", assetType: "stock", sector: "Communication", beta: 1.3 },
  { ticker: "NFLX", name: "Netflix", assetType: "stock", sector: "Communication", beta: 1.2 },
  { ticker: "ORCL", name: "Oracle", assetType: "stock", sector: "Technology", beta: 1.1 },
  { ticker: "CRM", name: "Salesforce", assetType: "stock", sector: "Technology", beta: 1.2 },
  { ticker: "ANET", name: "Arista Networks", assetType: "stock", sector: "Technology", beta: 1.4 },
  { ticker: "VRT", name: "Vertiv", assetType: "stock", sector: "Industrials", beta: 1.5 },
  { ticker: "DELL", name: "Dell Technologies", assetType: "stock", sector: "Technology", beta: 1.3 },
  { ticker: "SMCI", name: "Super Micro Computer", assetType: "stock", sector: "Technology", beta: 1.9 },
  { ticker: "SPY", name: "SPDR S&P 500 ETF", assetType: "etf", sector: "Broad Market", beta: 1.0 },
  { ticker: "QQQ", name: "Invesco QQQ", assetType: "etf", sector: "Technology", beta: 1.15 },
  { ticker: "DIA", name: "SPDR Dow Jones ETF", assetType: "etf", sector: "Broad Market", beta: 0.95 },
  { ticker: "IWM", name: "iShares Russell 2000", assetType: "etf", sector: "Broad Market", beta: 1.2 },
  { ticker: "SMH", name: "VanEck Semiconductor ETF", assetType: "etf", sector: "Semiconductors", beta: 1.45 },
  { ticker: "SOXX", name: "iShares Semiconductor ETF", assetType: "etf", sector: "Semiconductors", beta: 1.4 },
  { ticker: "TLT", name: "iShares 20+ Year Treasury", assetType: "etf", sector: "Rates", beta: -0.3 },
  { ticker: "GLD", name: "SPDR Gold Shares", assetType: "etf", sector: "Commodities", beta: 0.1 },
];

export const PRESETS: Record<string, { label: string; tickers: string[] }> = {
  semiconductors: {
    label: "Semiconductor Universe",
    tickers: ["NVDA", "AMD", "MRVL", "MU", "AVGO", "TSM", "ASML", "INTC", "QCOM", "AMAT", "LRCX"],
  },
  bigTech: {
    label: "Big Tech Universe",
    tickers: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "ORCL", "CRM"],
  },
  aiInfrastructure: {
    label: "AI Infrastructure Universe",
    tickers: ["NVDA", "AMD", "MRVL", "AVGO", "ANET", "VRT", "DELL", "SMCI"],
  },
  etfs: {
    label: "ETF Universe",
    tickers: ["SPY", "QQQ", "DIA", "IWM", "SMH", "SOXX", "TLT", "GLD"],
  },
};

export const BENCHMARKS = [
  { ticker: "SPY", label: "S&P 500 (SPY)" },
  { ticker: "QQQ", label: "Nasdaq-100 (QQQ)" },
  { ticker: "SMH", label: "Semiconductors (SMH)" },
  { ticker: "DIA", label: "Dow Jones (DIA)" },
  { ticker: "IWM", label: "Russell 2000 (IWM)" },
];

const BY_TICKER = new Map(ASSETS.map((asset) => [asset.ticker, asset]));

export function lookupAsset(ticker: string): UniverseAsset | undefined {
  return BY_TICKER.get(ticker.toUpperCase());
}

export function normalizeTicker(raw: string): string | null {
  const ticker = raw.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(ticker)) return null;
  return ticker;
}

export function assetOrGeneric(ticker: string, name?: string): UniverseAsset {
  return (
    lookupAsset(ticker) ?? {
      ticker,
      name: name || ticker,
      assetType: "stock",
      sector: "Unclassified",
      beta: 1.1,
    }
  );
}
