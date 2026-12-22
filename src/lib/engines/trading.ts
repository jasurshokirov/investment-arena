import { D, Decimal, money, price, qty } from "../money";

export type Side = "buy" | "sell";

export type Lot = {
  id: string;
  ticker: string;
  quantity: string;
  remaining: string;
  costPerShare: string;
};

export type LedgerEntry = {
  entryType: "OPENING_CASH" | "BUY" | "SELL";
  ticker: string | null;
  quantityDelta: string;
  cashDelta: string;
  realizedPnl: string;
};

export type FillRequest = {
  side: Side;
  ticker: string;
  quantity: Decimal.Value;
  marketPrice: Decimal.Value;
  cash: Decimal.Value;
  lots: Lot[];
  allowFractional: boolean;
  slippageBps?: number;
  feeBps?: number;
  lotId: string;
};

export type FillResult = {
  quantity: string;
  price: string;
  slippage: string;
  fees: string;
  cashDelta: string;
  realizedPnl: string;
  cashAfter: string;
  lots: Lot[];
  averageCost: string;
  positionQuantity: string;
};

export class TradeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TradeError";
  }
}

const DEFAULT_SLIPPAGE_BPS = 5;
const DEFAULT_FEE_BPS = 0;

export function executeFill(request: FillRequest): FillResult {
  const quantity = qty(request.quantity);
  if (quantity.lte(0)) throw new TradeError("Quantity must be greater than zero.");
  if (!request.allowFractional && !quantity.isInteger()) {
    throw new TradeError("This game does not allow fractional shares.");
  }

  const marketPrice = price(request.marketPrice);
  if (marketPrice.lte(0)) throw new TradeError("Market price is unavailable.");

  const slippageBps = request.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  const feeBps = request.feeBps ?? DEFAULT_FEE_BPS;
  const slipRate = D(slippageBps).div(10000);
  const executionPrice =
    request.side === "buy"
      ? price(marketPrice.mul(D(1).plus(slipRate)))
      : price(marketPrice.mul(D(1).minus(slipRate)));

  const notional = money(quantity.mul(executionPrice));
  const fees = money(notional.mul(D(feeBps).div(10000)));
  const slippage = money(quantity.mul(executionPrice.minus(marketPrice).abs()));
  const cash = money(request.cash);

  if (request.side === "buy") {
    const cashDelta = money(notional.plus(fees).neg());
    if (cash.plus(cashDelta).lt(0)) {
      throw new TradeError("Insufficient cash for this order.");
    }
    const costPerShare = quantity.eq(0) ? D(0) : money(cashDelta.abs()).div(quantity);
    const lots = [
      ...request.lots,
      {
        id: request.lotId,
        ticker: request.ticker,
        quantity: quantity.toFixed(6),
        remaining: quantity.toFixed(6),
        costPerShare: costPerShare.toFixed(8),
      },
    ];
    const position = summarizePosition(lots, request.ticker);
    return {
      quantity: quantity.toFixed(6),
      price: executionPrice.toFixed(4),
      slippage: slippage.toFixed(2),
      fees: fees.toFixed(2),
      cashDelta: cashDelta.toFixed(2),
      realizedPnl: "0.00",
      cashAfter: cash.plus(cashDelta).toFixed(2),
      lots,
      averageCost: position.averageCost,
      positionQuantity: position.quantity,
    };
  }

  const held = positionQuantity(request.lots, request.ticker);
  if (quantity.gt(held)) throw new TradeError("You cannot sell more shares than you hold.");

  let remainingToSell = quantity;
  let costBasis = D(0);
  const lots = request.lots.map((lot) => ({ ...lot }));
  for (const lot of lots) {
    if (lot.ticker !== request.ticker || remainingToSell.lte(0)) continue;
    const available = qty(lot.remaining);
    if (available.lte(0)) continue;
    const take = Decimal.min(available, remainingToSell);
    costBasis = costBasis.plus(take.mul(lot.costPerShare));
    lot.remaining = qty(available.minus(take)).toFixed(6);
    remainingToSell = qty(remainingToSell.minus(take));
  }

  const proceeds = money(notional.minus(fees));
  const realized = money(proceeds.minus(costBasis));
  const cashDelta = proceeds;
  const position = summarizePosition(lots, request.ticker);
  return {
    quantity: quantity.toFixed(6),
    price: executionPrice.toFixed(4),
    slippage: slippage.toFixed(2),
    fees: fees.toFixed(2),
    cashDelta: cashDelta.toFixed(2),
    realizedPnl: realized.toFixed(2),
    cashAfter: cash.plus(cashDelta).toFixed(2),
    lots,
    averageCost: position.averageCost,
    positionQuantity: position.quantity,
  };
}

export function positionQuantity(lots: Lot[], ticker: string): Decimal {
  return lots
    .filter((lot) => lot.ticker === ticker)
    .reduce((sum, lot) => sum.plus(lot.remaining), D(0));
}

export function summarizePosition(lots: Lot[], ticker: string): { quantity: string; averageCost: string } {
  const open = lots.filter((lot) => lot.ticker === ticker && qty(lot.remaining).gt(0));
  const quantity = open.reduce((sum, lot) => sum.plus(lot.remaining), D(0));
  if (quantity.lte(0)) return { quantity: "0.000000", averageCost: "0.0000" };
  const cost = open.reduce((sum, lot) => sum.plus(D(lot.remaining).mul(lot.costPerShare)), D(0));
  return {
    quantity: qty(quantity).toFixed(6),
    averageCost: price(cost.div(quantity)).toFixed(4),
  };
}

export function reconstructFromLedger(entries: LedgerEntry[]): {
  cash: string;
  positions: Record<string, string>;
  realizedPnl: string;
} {
  let cash = D(0);
  let realized = D(0);
  const positions: Record<string, Decimal> = {};
  for (const entry of entries) {
    cash = cash.plus(entry.cashDelta);
    realized = realized.plus(entry.realizedPnl);
    if (entry.ticker) {
      positions[entry.ticker] = (positions[entry.ticker] ?? D(0)).plus(entry.quantityDelta);
    }
  }
  const cleaned: Record<string, string> = {};
  for (const [ticker, quantity] of Object.entries(positions)) {
    if (!quantity.eq(0)) cleaned[ticker] = qty(quantity).toFixed(6);
  }
  return {
    cash: money(cash).toFixed(2),
    positions: cleaned,
    realizedPnl: money(realized).toFixed(2),
  };
}

export function markToMarket(
  cash: Decimal.Value,
  positions: { ticker: string; quantity: Decimal.Value; averageCost: Decimal.Value }[],
  prices: Record<string, Decimal.Value>,
): {
  equity: string;
  marketValue: string;
  unrealizedPnl: string;
} {
  let marketValue = D(0);
  let unrealized = D(0);
  for (const position of positions) {
    const px = prices[position.ticker];
    if (px === undefined) {
      throw new Error(`No price is available for ${position.ticker}.`);
    }
    const value = D(position.quantity).mul(px);
    marketValue = marketValue.plus(value);
    unrealized = unrealized.plus(value.minus(D(position.quantity).mul(position.averageCost)));
  }
  return {
    equity: money(D(cash).plus(marketValue)).toFixed(2),
    marketValue: money(marketValue).toFixed(2),
    unrealizedPnl: money(unrealized).toFixed(2),
  };
}
