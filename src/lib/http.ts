import { requireIdentity } from "../../cursor/identity";
import { guestMode } from "./access";
import { getGuestViewer } from "./guest";

export async function requireViewer(request: Request) {
  if (guestMode()) {
    return (await getGuestViewer(request)) ?? json({ error: "Open your Arena invite link to play." }, 401);
  }
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return {
    sub: identity.sub,
    stage: identity.stage,
    name: identity.name || "Player",
  };
}

export function rejectCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  return null;
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
