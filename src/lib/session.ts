import { auth } from "@/auth";
import { requireIdentity } from "../../cursor/identity";
import { loadAccessUser, type AccessUser } from "./access-control";
import { accessHomePath } from "./access-states";
import { usesGoogleAccess } from "./owner";

export type Viewer = { sub: string; stage: string; name: string; email?: string };

export { usesGoogleAccess };

export async function getGoogleAccessUser(): Promise<AccessUser | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const access = await loadAccessUser(userId);
  if (!access?.emailVerified) return null;
  return access;
}

export async function requireApprovedAccess(): Promise<AccessUser | Response> {
  const access = await getGoogleAccessUser();
  if (!access) {
    return Response.json({ error: "Sign in with Google to continue." }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  if (access.status !== "APPROVED") {
    return Response.json({ error: "Arena access is not approved." }, { status: 403, headers: { "cache-control": "private, no-store" } });
  }
  return access;
}

export async function requireOwnerAccess(): Promise<AccessUser | Response> {
  const access = await requireApprovedAccess();
  if (access instanceof Response) return access;
  if (!access.isOwner) {
    return Response.json({ error: "Owner access is required." }, { status: 403, headers: { "cache-control": "private, no-store" } });
  }
  return access;
}

export function redirectForAccess(access: AccessUser | null): string {
  if (!access) return "/";
  return accessHomePath(access.status);
}

export async function requireLegacyViewer(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return {
    sub: identity.sub,
    stage: identity.stage,
    name: identity.name || "Player",
  } satisfies Viewer;
}
