const COOKIE = "arena_access";

export function accessPassword(): string {
  return process.env.ARENA_ACCESS_PASSWORD?.trim() ?? "";
}

export function passwordGateEnabled(): boolean {
  return accessPassword() !== "";
}

export function hostedOnVercel(): boolean {
  return (process.env.VERCEL?.trim() ?? "") !== "";
}

export function accessCookieName(): string {
  return COOKIE;
}

export async function accessToken(password: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("ai-investment-arena"));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function sameSecret(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function cookieMatches(cookie: string | undefined, password: string): Promise<boolean> {
  if (!cookie || !password) return false;
  const expected = await accessToken(password);
  return sameSecret(cookie, expected);
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}
