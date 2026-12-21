import Decimal from "decimal.js";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };

export function D(value: Decimal.Value): Decimal {
  return new Decimal(value);
}

export function money(value: Decimal.Value): Decimal {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function price(value: Decimal.Value): Decimal {
  return D(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

export function qty(value: Decimal.Value): Decimal {
  return D(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
}

export function num(value: Decimal.Value): number {
  return D(value).toNumber();
}

export function formatMoney(value: Decimal.Value, currency: string): string {
  const amount = money(value).toNumber();
  return new Intl.NumberFormat(currency === "JPY" ? "ja-JP" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(amount);
}

export function formatPct(value: Decimal.Value, digits = 2): string {
  const n = D(value).toNumber();
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(digits)}%`;
}
