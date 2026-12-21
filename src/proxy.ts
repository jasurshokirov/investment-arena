import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { GUEST_COOKIE, guestMode, isAccessToken } from "@/lib/access";

export function proxy(request: NextRequest) {
  // Only steer page navigation here. Each API route checks the stored session.
  if (!guestMode() || isAccessToken(request.cookies.get(GUEST_COOKIE)?.value)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/play", request.url), {
    headers: { "cache-control": "private, no-store" },
  });
}

export const config = {
  matcher: ["/", "/new", "/games/:path*"],
};
