export const GUEST_COOKIE = "arena_guest";
export const GUEST_MAX_AGE = 365 * 24 * 60 * 60;

export function isAccessToken(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && !/[^0-9a-f]/.test(value);
}

export function inviteCode(): string | null {
  const code = process.env.ARENA_INVITE_TOKEN?.trim();
  return isAccessToken(code) ? code : null;
}

export function guestMode(): boolean {
  // Grok Build supplies its own viewer, even if the underlying host is Vercel.
  if (process.env.CURSOR_APP_ID?.trim() && process.env.VERCEL_ENV === "production") {
    throw new Error("CURSOR_APP_ID cannot be set when VERCEL_ENV is production.");
  }
  if (process.env.CURSOR_APP_ID?.trim()) return false;
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL || process.env.ARENA_INVITE_TOKEN);
}

export function guestStage(): "preview" | "production" {
  return process.env.VERCEL_ENV === "preview" ? "preview" : "production";
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}
