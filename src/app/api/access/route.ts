import { GUEST_COOKIE, GUEST_MAX_AGE, guestMode, inviteCode } from "@/lib/access";
import { getGuestViewer, matchesInvite, startGuestSession } from "@/lib/guest";
import { json, rejectCrossSite } from "@/lib/http";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  if (!guestMode()) return json({ error: "Invite links are not enabled for this deployment." }, 404);
  if (await getGuestViewer(request)) return json({ ok: true });

  const expected = inviteCode();
  if (!expected) return json({ error: "The Arena owner has not configured guest access." }, 503);
  const body: { invite?: unknown } | null = await request.json().catch(() => null);
  if (!matchesInvite(body?.invite, expected)) {
    return json({ error: "This invite link is invalid. Ask the owner for a current link." }, 401);
  }

  const response = NextResponse.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
  response.cookies.set(GUEST_COOKIE, await startGuestSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_MAX_AGE,
  });
  return response;
}
