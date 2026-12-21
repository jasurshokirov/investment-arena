import { normalizeTicker } from "../universe";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export type Quote = {
  ticker: string;
  price: number;
  currency: string;
  asOf: string;
  name?: string;
  source: "yahoo" | "snapshot";
};

export class MarketDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarketDataError";
  }
}

function yahooSymbol(raw: string): string | null {
  const symbol = raw.trim().toUpperCase();
  if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)) return symbol;
  if (/^[A-Z]{3}=X$/.test(symbol) || /^\^[A-Z0-9]{1,9}$/.test(symbol)) return symbol;
  return null;
}

export async function fetchYahooQuote(ticker: string, asOfDate?: string): Promise<Quote> {
  const symbol = yahooSymbol(ticker);
  if (!symbol) throw new MarketDataError(`Invalid ticker ${ticker}`);

  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
  if (asOfDate) {
    const end = Math.floor(new Date(`${asOfDate}T23:59:59Z`).getTime() / 1000);
    const start = end - 60 * 60 * 24 * 14;
    url.searchParams.set("period1", String(start));
    url.searchParams.set("period2", String(end));
    url.searchParams.set("interval", "1d");
  } else {
    url.searchParams.set("range", "5d");
    url.searchParams.set("interval", "1d");
  }

  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new MarketDataError(`Quote request failed for ${symbol} (${response.status})`);
  }
  const payload = (await response.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          regularMarketPrice?: number;
          currency?: string;
          regularMarketTime?: number;
          shortName?: string;
          longName?: string;
        };
        timestamp?: number[];
        indicators?: { quote?: Array<{ close?: Array<number | null> }> };
      }>;
    };
  };
  const result = payload.chart?.result?.[0];
  if (!result?.meta) throw new MarketDataError(`No quote returned for ${symbol}`);

  let price = result.meta.regularMarketPrice;
  let asOf = result.meta.regularMarketTime
    ? new Date(result.meta.regularMarketTime * 1000).toISOString()
    : new Date().toISOString();

  if (asOfDate) {
    const stamps = result.timestamp ?? [];
    const closes = result.indicators?.quote?.[0]?.close ?? [];
    let chosen: { price: number; asOf: string } | null = null;
    for (let i = 0; i < stamps.length; i += 1) {
      const close = closes[i];
      if (close == null) continue;
      const day = new Date(stamps[i] * 1000).toISOString().slice(0, 10);
      if (day <= asOfDate) {
        chosen = { price: close, asOf: new Date(stamps[i] * 1000).toISOString() };
      }
    }
    if (!chosen) throw new MarketDataError(`No historical close for ${symbol} on or before ${asOfDate}`);
    price = chosen.price;
    asOf = chosen.asOf;
  }

  if (!price || price <= 0) throw new MarketDataError(`Invalid price for ${symbol}`);
  return {
    ticker: symbol,
    price,
    currency: result.meta.currency || "USD",
    asOf,
    name: result.meta.shortName || result.meta.longName,
    source: "yahoo",
  };
}

export async function searchYahoo(query: string): Promise<{ ticker: string; name: string }[]> {
  const q = query.trim().slice(0, 40);
  if (q.length < 1) return [];
  const url = new URL("https://query1.finance.yahoo.com/v1/finance/search");
  url.searchParams.set("q", q);
  url.searchParams.set("quotesCount", "8");
  url.searchParams.set("newsCount", "0");
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as {
    quotes?: Array<{ symbol?: string; shortname?: string; longname?: string; quoteType?: string }>;
  };
  return (payload.quotes ?? [])
    .filter((row) => row.symbol && (row.quoteType === "EQUITY" || row.quoteType === "ETF"))
    .map((row) => ({
      ticker: row.symbol!.toUpperCase(),
      name: row.shortname || row.longname || row.symbol!,
    }))
    .filter((row) => normalizeTicker(row.ticker));
}
