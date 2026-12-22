export function formatMoney(value: number, currency: string): string {
  return new Intl.NumberFormat(currency === "JPY" ? "ja-JP" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(value);
}

export function formatPct(value: number, digits = 2): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatQty(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

export function pnlClass(value: number): string {
  if (value > 0) return "text-emerald-400";
  if (value < 0) return "text-rose-400";
  return "text-muted-foreground";
}

export function presentMarketText(text: string): string {
  return text
    .replace(/Scenario context:\s*[^.]*\.?/gi, "")
    .replace(/\bFictional policy note\b/gi, "Policy note")
    .replace(/\bA fictional supply agreement\b/gi, "A supply agreement")
    .replace(/\bSimulated demand data\b/gi, "Demand data")
    .replace(/\bThe simulated tape\b/gi, "The tape")
    .replace(/\bthe simulated session\b/gi, "the session")
    .replace(/\bthe simulated earnings path\b/gi, "the earnings path")
    .replace(/Subsequent sessions are fictional\.\s*/gi, "")
    .replace(/\bfictional continuation of the anchored starting market\b/gi, "continuation of the opening market")
    .replace(/The event is invented for the session and priced through company exposures\./gi, "A supply development changes competitive positions across the group.")
    .replace(/The market keeps the real starting quotes and invents the next development\./gi, "New demand figures come in away from the path investors had been using.")
    .replace(/\b(fictional|simulated|hybrid|invented|invents)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .trim();
}
