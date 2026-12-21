import { requireIdentity, type PersonIdentity, type VerifiedIdentity } from "../../cursor/identity";
import {
  accessCookieName,
  accessPassword,
  cookieMatches,
  hostedOnVercel,
  passwordGateEnabled,
  readCookie,
} from "./access";

export async function requireViewer(request: Request): Promise<VerifiedIdentity | Response> {
  if (passwordGateEnabled()) {
    const cookie = readCookie(request.headers.get("cookie"), accessCookieName());
    if (await cookieMatches(cookie, accessPassword())) return passwordViewer();
    return Response.json({ error: "Sign in to open this competition desk." }, { status: 401 });
  }
  if (hostedOnVercel()) {
    return Response.json({ error: "Set ARENA_ACCESS_PASSWORD before opening this app." }, { status: 503 });
  }
  return requireIdentity(request);
}

function passwordViewer(): PersonIdentity {
  return {
    verified: true,
    simulated: false,
    token: "",
    sub: "user:arena-owner",
    email: "",
    emailVerified: false,
    name: "Player",
    idp: { provider: "cursor", sub: "user:arena-owner" },
    stage: "production",
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    claims: {},
    kind: "person",
    userId: 0,
    appVisibility: "private",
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

export function viewerKey(identity: VerifiedIdentity): { sub: string; stage: string; name: string } {
  return {
    sub: identity.sub,
    stage: identity.stage,
    name: identity.kind === "person" ? identity.name || "Player" : identity.name || "Player",
  };
}
