import { accessCookieName, accessPassword, accessToken, hostedOnVercel, passwordGateEnabled, sameSecret } from "@/lib/access";
import { json, rejectCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  if (!passwordGateEnabled()) {
    return json({ error: hostedOnVercel() ? "Set ARENA_ACCESS_PASSWORD before opening this app." : "No password is required." }, 400);
  }
  const body = (await request.json().catch(() => null)) as { password?: string } | null;
  const password = body?.password ?? "";
  if (!sameSecret(password, accessPassword())) {
    return json({ error: "That password is not correct." }, 401);
  }
  const response = json({ ok: true });
  response.headers.append(
    "set-cookie",
    `${accessCookieName()}=${await accessToken(accessPassword())}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${hostedOnVercel() ? "; Secure" : ""}`,
  );
  return response;
}
