import { listFailedNotifications, notifyOwnerOfRequest } from "@/lib/access-control";
import { json, requireSameOrigin } from "@/lib/http";
import { requireOwnerAccess } from "@/lib/session";

export async function POST(request: Request) {
  const blocked = requireSameOrigin(request);
  if (blocked) return blocked;
  const owner = await requireOwnerAccess();
  if (owner instanceof Response) return owner;

  const pending = await listFailedNotifications();
  for (const row of pending) {
    await notifyOwnerOfRequest(row.id);
  }
  return json({ retried: pending.length });
}

export async function GET() {
  return json({ error: "Notification retry requires an authenticated owner POST." }, 405);
}
