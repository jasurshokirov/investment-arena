import { afterEach, describe, expect, it, vi } from "vitest";
import { guestStage, inviteCode } from "../src/lib/access";
import { matchesInvite } from "../src/lib/guest";
import { googleAuthConfigured, isOwnerEmail, usesGoogleAccess } from "../src/lib/owner";

const invite = "a".repeat(64);

afterEach(() => vi.unstubAllEnvs());

describe("legacy invite helpers", () => {
  it("only accepts the full invite token", () => {
    expect(matchesInvite(invite, invite)).toBe(true);
    expect(matchesInvite("b".repeat(64), invite)).toBe(false);
    expect(matchesInvite(`${invite}\n`, invite)).toBe(false);
    expect(matchesInvite({ invite }, invite)).toBe(false);
    expect(matchesInvite(invite, "bad configuration")).toBe(false);
  });

  it("treats a short invite as unconfigured", () => {
    vi.stubEnv("ARENA_INVITE_TOKEN", "a short password");
    expect(inviteCode()).toBeNull();
  });
});

describe("google access mode", () => {
  it("does not treat a submitted email as owner identity", () => {
    vi.stubEnv("ARENA_OWNER_EMAIL", "owner@example.com");
    expect(isOwnerEmail("owner@example.com")).toBe(true);
    expect(isOwnerEmail("OWNER@example.com")).toBe(true);
    expect(isOwnerEmail("player@example.com")).toBe(false);
    expect(isOwnerEmail("")).toBe(false);
  });

  it("requires Google access on Vercel and keeps Grok Build identity separate", () => {
    vi.stubEnv("CURSOR_APP_ID", "grok-app");
    vi.stubEnv("VERCEL", "1");
    expect(usesGoogleAccess()).toBe(false);

    vi.stubEnv("CURSOR_APP_ID", undefined);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
    vi.stubEnv("AUTH_SECRET", "auth-secret");
    expect(googleAuthConfigured()).toBe(true);
    expect(usesGoogleAccess()).toBe(true);
    expect(guestStage()).toBe("production");

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(guestStage()).toBe("preview");
  });
});
