import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  signIn: async () => undefined,
  signOut: async () => undefined,
  handlers: {},
}));

vi.stubEnv("VERCEL", "1");
vi.stubEnv("NODE_ENV", "production");

afterAll(() => vi.unstubAllEnvs());

describe("route handlers", () => {
  it("returns 410 for invite GET and POST", async () => {
    const route = await import("../src/app/api/access/route");
    expect((await route.GET()).status).toBe(410);
    expect((await route.POST()).status).toBe(410);
  });

  it("returns 401 for signed-out game listing", async () => {
    const route = await import("../src/app/api/games/route");
    const response = await route.GET(new Request("http://localhost/api/games"));
    expect(response.status).toBe(401);
  });

  it("returns 405 for admin GET and rejects admin POST without same-origin headers", async () => {
    const access = await import("../src/app/api/admin/access/[id]/route");
    const retry = await import("../src/app/api/admin/notifications/retry/route");
    expect((await access.GET()).status).toBe(405);
    expect((await retry.GET()).status).toBe(405);

    const denied = await access.POST(new Request("http://localhost/api/admin/access/abc", { method: "POST" }), {
      params: Promise.resolve({ id: "abc" }),
    });
    expect(denied.status).toBe(403);

    const retryDenied = await retry.POST(new Request("http://localhost/api/admin/notifications/retry", { method: "POST" }));
    expect(retryDenied.status).toBe(403);
  });
});
