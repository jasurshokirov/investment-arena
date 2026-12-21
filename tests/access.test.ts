import { afterEach, describe, expect, it, vi } from "vitest";
import { guestMode, guestStage, inviteCode } from "../src/lib/access";
import { matchesInvite } from "../src/lib/guest";

const invite = "a".repeat(64);

afterEach(() => vi.unstubAllEnvs());

describe("guest access", () => {
  it("only accepts the full invite token", () => {
    expect(matchesInvite(invite, invite)).toBe(true);
    expect(matchesInvite("b".repeat(64), invite)).toBe(false);
    expect(matchesInvite(`${invite}\n`, invite)).toBe(false);
    expect(matchesInvite({ invite }, invite)).toBe(false);
    expect(matchesInvite(invite, "bad configuration")).toBe(false);
  });

  it("does not use a simulated identity in a misconfigured production deployment", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CURSOR_APP_ID", undefined);
    vi.stubEnv("ARENA_INVITE_TOKEN", "a short password");
    expect(guestMode()).toBe(true);
    expect(inviteCode()).toBeNull();
  });

  it("keeps the Grok Build identity and separates Vercel preview guests", () => {
    vi.stubEnv("CURSOR_APP_ID", "grok-app");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("ARENA_INVITE_TOKEN", invite);
    expect(guestMode()).toBe(false);

    vi.stubEnv("CURSOR_APP_ID", undefined);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(guestMode()).toBe(true);
    expect(guestStage()).toBe("preview");
    expect(inviteCode()).toBe(invite);
  });
});
