import { REFERENCE_SNAPSHOT } from "./snapshot";
import { fetchYahooQuote, MarketDataError, type Quote } from "./yahoo";

export type QuoteBundle = {
  quotes: Record<string, Quote>;
  fxUsdJpy: number;
  source: "yahoo" | "snapshot";
  asOf: string;
  note: string;
};

export async function loadStartingQuotes(
  tickers: string[],
  startDate: string,
  preferHistorical: boolean,
  needsFx = false,
): Promise<QuoteBundle> {
  const unique = [...new Set(tickers)];
  try {
    const quotes: Record<string, Quote> = {};
    for (const ticker of unique) {
      quotes[ticker] = await fetchYahooQuote(ticker, preferHistorical ? startDate : undefined);
    }
    const fx = needsFx
      ? await fetchYahooQuote("JPY=X", preferHistorical ? startDate : undefined)
      : { price: 1 };
    const asOf = Object.values(quotes)
      .map((quote) => quote.asOf)
      .sort()
      .at(-1)!;
    return {
      quotes,
      fxUsdJpy: fx.price,
      source: "yahoo",
      asOf,
      note: preferHistorical
        ? `Historical closes on or before ${startDate}, from Yahoo Finance.`
        : "Latest available Yahoo Finance quotes. Subsequent sessions are fictional.",
    };
  } catch (error) {
    const missing = unique.filter((ticker) => REFERENCE_SNAPSHOT.prices[ticker] == null);
    if (missing.length > 0) {
      const reason = error instanceof Error ? error.message : "Market data request failed";
      throw new MarketDataError(
        `${reason}. No reference snapshot exists for ${missing.join(", ")}, so the game was not started.`,
      );
    }
    const quotes: Record<string, Quote> = {};
    for (const ticker of unique) {
      quotes[ticker] = {
        ticker,
        price: REFERENCE_SNAPSHOT.prices[ticker],
        currency: "USD",
        asOf: REFERENCE_SNAPSHOT.asOf,
        source: "snapshot",
      };
    }
    return {
      quotes,
      fxUsdJpy: REFERENCE_SNAPSHOT.fxUsdJpy,
      source: "snapshot",
      asOf: REFERENCE_SNAPSHOT.asOf,
      note: REFERENCE_SNAPSHOT.note,
    };
  }
}

export function convertPrice(usdPrice: number, currency: string, fxUsdJpy: number): number {
  if (currency === "JPY") return Math.round(usdPrice * fxUsdJpy * 100) / 100;
  return usdPrice;
}
