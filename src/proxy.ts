import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = new Set(["/", "/privacy", "/terms", "/login"]);

export function proxy(request: NextRequest) {
  if (process.env.CURSOR_APP_ID?.trim() && process.env.VERCEL_ENV === "production") {
    throw new Error("CURSOR_APP_ID cannot be set when VERCEL_ENV is production.");
  }
  const { pathname } = request.nextUrl;
  if (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/access") ||
    pathname.startsWith("/_next") ||
    pathname === "/play"
  ) {
    return NextResponse.next();
  }

  // Page redirects are only a convenience. APIs and layouts still check the database.
  if (pathname.startsWith("/admin") || pathname.startsWith("/new") || pathname.startsWith("/games")) {
    const sessionCookie =
      request.cookies.get("authjs.session-token")?.value || request.cookies.get("__Secure-authjs.session-token")?.value;
    if (!sessionCookie && process.env.CURSOR_APP_ID == null) {
      return NextResponse.redirect(new URL("/", request.url), {
        headers: { "cache-control": "private, no-store" },
      });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/new", "/games/:path*", "/admin/:path*", "/access/:path*", "/privacy", "/terms", "/login", "/play"],
};
