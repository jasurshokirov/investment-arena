import { getGameView } from "@/lib/game/service";
import { json, requireViewer } from "@/lib/http";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  try {
    const game = await getGameView(identity, id);
    return json({ game });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the competition.";
    return json({ error: message }, 404);
  }
}
