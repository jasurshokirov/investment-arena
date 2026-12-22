import { guestStage } from "./access";
import { requireApprovedAccess, requireLegacyViewer, usesGoogleAccess, type Viewer } from "./session";

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  if (!usesGoogleAccess()) {
    return requireLegacyViewer(request);
  }
  const access = await requireApprovedAccess();
  if (access instanceof Response) return access;
  return {
    sub: access.id,
    stage: guestStage(),
    name: access.displayName || "Player",
    email: access.email,
  };
}

export function rejectCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return Response.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
      }
    } catch {
      return Response.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
    }
  }
  return null;
}

export function requireSameOrigin(request: Request): Response | null {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host === host) return null;
    } catch {
      return Response.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
    }
  }
  return Response.json({ error: "Same-origin headers are required." }, { status: 403 });
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
