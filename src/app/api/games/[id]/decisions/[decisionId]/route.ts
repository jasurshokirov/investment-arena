import { getDecision } from "@/lib/game/service";
import { json, requireViewer } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; decisionId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id, decisionId } = await context.params;
  try {
    const decision = await getDecision(identity, id, decisionId);
    return json({ decision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Decision not found.";
    return json({ error: message }, 404);
  }
}
