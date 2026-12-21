import { closeGame, getGameView } from "@/lib/game/service";
import { json, rejectCrossSite, requireViewer } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  try {
    await closeGame(identity, id);
    const game = await getGameView(identity, id);
    return json({ game });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not close the competition.";
    return json({ error: message }, 400);
  }
}
