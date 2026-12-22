import { advanceGame } from "@/lib/game/service";
import { json, rejectCrossSite, requireViewer } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  try {
    const body = (await request.json().catch(() => ({}))) as { fromSessionIndex?: unknown };
    if (typeof body.fromSessionIndex !== "number") {
      return json({ error: "This advance request is missing the current session index." }, 400);
    }
    const game = await advanceGame(identity, id, body.fromSessionIndex);
    return json({ game });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not prepare the next session.";
    return json({ error: message }, 400);
  }
}
