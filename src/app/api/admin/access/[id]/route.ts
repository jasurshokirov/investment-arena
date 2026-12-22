import { applyOwnerAction } from "@/lib/access-control";
import { isOwnerAction, requiresConfirmation } from "@/lib/access-states";
import { json, requireSameOrigin } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { requireOwnerAccess } from "@/lib/session";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = requireSameOrigin(request);
  if (blocked) return blocked;
  const owner = await requireOwnerAccess();
  if (owner instanceof Response) return owner;

  const allowed = await consumeRateLimit(`owner-action:${owner.id}`, 60, 15 * 60 * 1000);
  if (!allowed) return json({ error: "Too many access changes. Try again later." }, 429);

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as
    | { action?: unknown; confirm?: unknown; reason?: unknown }
    | null;
  if (!body || !isOwnerAction(body.action)) return json({ error: "Choose a valid access action." }, 400);
  if (requiresConfirmation(body.action) && body.confirm !== true) {
    return json({ error: "Confirm this access change before continuing." }, 400);
  }

  try {
    const user = await applyOwnerAction({
      actor: owner,
      requestId: id,
      action: body.action,
      reason: typeof body.reason === "string" ? body.reason : undefined,
    });
    return json({ user });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update access.";
    return json({ error: message }, 400);
  }
}

export async function GET() {
  return json({ error: "Open the admin page and use an owner action. Links cannot change access." }, 405);
}
