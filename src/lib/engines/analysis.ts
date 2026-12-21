export type TradeRecord = {
  ticker: string;
  side: string;
  quantity: number;
  price: number | null;
  realizedPnl: number | null;
};

export type HoldingRecord = {
  ticker: string;
  name: string;
  unrealizedPnl: number;
  weight: number;
};

export type SessionReturn = {
  ticker: string;
  changePct: number;
};

export type PostGameAnalysis = {
  bestTrade: string;
  worstTrade: string;
  biggestContributor: string;
  largestLoss: string;
  missedOpportunity: string;
  concentration: string;
  cashManagement: string;
};

export function analyzePlayer(input: {
  trades: TradeRecord[];
  holdings: HoldingRecord[];
  cashWeight: number;
  sessionReturns: SessionReturn[];
}): PostGameAnalysis {
  const sells = input.trades.filter((trade) => trade.side === "sell" && trade.realizedPnl != null);
  const best = [...sells].sort((a, b) => (b.realizedPnl ?? 0) - (a.realizedPnl ?? 0))[0];
  const worst = [...sells].sort((a, b) => (a.realizedPnl ?? 0) - (b.realizedPnl ?? 0))[0];
  const byTicker = new Map<string, number>();
  for (const holding of input.holdings) {
    byTicker.set(holding.ticker, (byTicker.get(holding.ticker) ?? 0) + holding.unrealizedPnl);
  }
  for (const trade of sells) {
    byTicker.set(trade.ticker, (byTicker.get(trade.ticker) ?? 0) + (trade.realizedPnl ?? 0));
  }
  const ranked = [...byTicker.entries()].sort((a, b) => b[1] - a[1]);
  const held = new Set(input.holdings.map((holding) => holding.ticker));
  const missed = input.sessionReturns
    .filter((row) => !held.has(row.ticker))
    .sort((a, b) => b.changePct - a.changePct)[0];
  const heaviest = [...input.holdings].sort((a, b) => b.weight - a.weight)[0];

  return {
    bestTrade: best?.realizedPnl != null && best.realizedPnl > 0
      ? `Selling ${best.quantity} ${best.ticker} realized ${best.realizedPnl.toFixed(2)}.`
      : "No profitable completed sale is recorded.",
    worstTrade: worst?.realizedPnl != null && worst.realizedPnl < 0
      ? `Selling ${worst.quantity} ${worst.ticker} realized ${worst.realizedPnl.toFixed(2)}.`
      : "No loss-making completed sale is recorded.",
    biggestContributor: ranked[0] && ranked[0][1] > 0
      ? `${ranked[0][0]} contributed the most recorded profit.`
      : "No holding or completed sale is currently a profit contributor.",
    largestLoss: ranked.at(-1) && ranked.at(-1)![1] < 0
      ? `${ranked.at(-1)![0]} is the largest recorded source of loss.`
      : "No recorded holding or sale is currently a loss source.",
    missedOpportunity: missed && missed.changePct > 0
      ? `${missed.ticker} rose ${missed.changePct.toFixed(2)}% in the latest session while it was not held.`
      : "The latest session does not show a clearly stronger name that was left unheld.",
    concentration: heaviest
      ? `${heaviest.name} is ${(heaviest.weight * 100).toFixed(1)}% of the book.`
      : "The book is in cash, so concentration is not an issue.",
    cashManagement: input.cashWeight > 0.7
      ? "Most of the book stayed in cash, which limited both losses and participation."
      : input.cashWeight < 0.05
        ? "Cash was almost fully invested, leaving little room for a new idea."
        : "Cash was used as a reserve while part of the book stayed invested.",
  };
}
