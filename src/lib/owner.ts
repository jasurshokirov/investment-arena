import { normalizeEmail } from "./access-states";

export function ownerEmail(): string | null {
  const email = process.env.ARENA_OWNER_EMAIL?.trim();
  return email ? normalizeEmail(email) : null;
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  const owner = ownerEmail();
  return Boolean(owner && email && normalizeEmail(email) === owner);
}

export function googleClientId(): string | null {
  return process.env.GOOGLE_CLIENT_ID?.trim() || process.env.AUTH_GOOGLE_ID?.trim() || null;
}

export function googleClientSecret(): string | null {
  return process.env.GOOGLE_CLIENT_SECRET?.trim() || process.env.AUTH_GOOGLE_SECRET?.trim() || null;
}

export function googleAuthConfigured(): boolean {
  return Boolean(googleClientId() && googleClientSecret() && process.env.AUTH_SECRET?.trim());
}

export function assertCursorAppIdAllowed(): void {
  if (process.env.CURSOR_APP_ID?.trim() && process.env.VERCEL_ENV === "production") {
    throw new Error("CURSOR_APP_ID cannot be set when VERCEL_ENV is production.");
  }
}

export function usesGoogleAccess(): boolean {
  assertCursorAppIdAllowed();
  if (process.env.CURSOR_APP_ID?.trim()) return false;
  return googleAuthConfigured() || process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

export function publicAppUrl(): string {
  const explicit = process.env.AUTH_URL?.trim() || process.env.ARENA_PUBLIC_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`;
  }
  if (process.env.VERCEL_URL?.trim()) return `https://${process.env.VERCEL_URL.trim()}`;
  return "http://localhost:3000";
}
