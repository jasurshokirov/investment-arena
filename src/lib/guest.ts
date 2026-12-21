import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { GUEST_COOKIE, GUEST_MAX_AGE, guestStage, isAccessToken, readCookie } from "./access";
import { sql } from "./db";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function matchesInvite(value: unknown, expected: string): boolean {
  return isAccessToken(value) && isAccessToken(expected) && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export async function getGuestViewer(request: Request) {
  const token = readCookie(request.headers.get("cookie"), GUEST_COOKIE);
  if (!isAccessToken(token)) return null;

  const stage = guestStage();
  const [session] = await sql<{ id: string }>(
    `select id from guest_sessions where token_hash = $1 and stage = $2 and expires_at > now()`,
    [hashToken(token), stage],
  );
  return session ? { sub: `guest:${session.id}`, stage, name: "Player" } : null;
}

export async function startGuestSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sql(
    `insert into guest_sessions (id, token_hash, stage, expires_at)
     values ($1, $2, $3, now() + $4::integer * interval '1 second')`,
    [randomUUID(), hashToken(token), guestStage(), GUEST_MAX_AGE],
  );
  return token;
}
