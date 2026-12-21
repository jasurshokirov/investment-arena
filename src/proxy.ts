import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { accessCookieName, accessPassword, cookieMatches, passwordGateEnabled } from "@/lib/access";

export async function proxy(request: NextRequest) {
  if (!passwordGateEnabled()) return NextResponse.next();
  const { pathname } = request.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/access")) return NextResponse.next();
  const cookie = request.cookies.get(accessCookieName())?.value;
  if (await cookieMatches(cookie, accessPassword())) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to open this competition desk." }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest).*)"],
};
