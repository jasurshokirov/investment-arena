import { searchYahoo } from "@/lib/data/yahoo";
import { json, requireViewer } from "@/lib/http";
import { ASSETS, normalizeTicker } from "@/lib/universe";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const local = ASSETS.filter(
    (asset) =>
      asset.ticker.includes(query.toUpperCase()) || asset.name.toLowerCase().includes(query.toLowerCase()),
  ).map((asset) => ({ ticker: asset.ticker, name: asset.name }));
  const remote = query.length >= 1 ? await searchYahoo(query) : [];
  const merged = [...local];
  for (const row of remote) {
    if (!normalizeTicker(row.ticker)) continue;
    if (!merged.some((item) => item.ticker === row.ticker)) merged.push(row);
  }
  return json({ results: merged.slice(0, 12) });
}
