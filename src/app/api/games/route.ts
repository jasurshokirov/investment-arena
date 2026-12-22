import { z } from "zod";
import { createGame, defaultWindow, listGames } from "@/lib/game/service";
import { json, rejectCrossSite, requireViewer } from "@/lib/http";
import { PRESETS } from "@/lib/universe";

const createSchema = z.object({
  name: z.string().min(2).max(80),
  scenario: z.string(),
  tickers: z.array(z.string()).min(2).max(16),
  startingCapital: z.number().positive().max(1_000_000_000),
  baseCurrency: z.enum(["USD", "JPY"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  volatility: z.enum(["low", "medium", "high"]),
  eventIntensity: z.enum(["low", "medium", "high"]),
  marketConditionsMode: z.enum(["ai", "manual"]),
  marketBias: z.number().min(-0.02).max(0.02).optional(),
  benchmarkTicker: z.string(),
  maxPositionPct: z.number().min(5).max(100),
  allowFractional: z.boolean(),
  language: z.enum(["en", "ja"]).optional(),
});

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const games = await listGames(identity);
  return json({ games, defaults: defaultWindow(), presets: PRESETS });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const body = createSchema.parse(await request.json());
    const id = await createGame(identity, body);
    return json({ id }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the competition.";
    return json({ error: message }, 400);
  }
}
