import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accessHomePath,
  nextAccessStatus,
  requiresConfirmation,
} from "../src/lib/access-states";
import { applyOwnerAction, recordGoogleSignIn } from "../src/lib/access-control";
import { isOwnerEmail } from "../src/lib/owner";

afterEach(() => vi.unstubAllEnvs());

describe("access state transitions", () => {
  it("starts new users as pending and only allows defined owner actions", () => {
    expect(nextAccessStatus("PENDING", "approve")).toBe("APPROVED");
    expect(nextAccessStatus("PENDING", "reject")).toBe("REJECTED");
    expect(nextAccessStatus("PENDING", "suspend")).toBeNull();
    expect(nextAccessStatus("APPROVED", "suspend")).toBe("SUSPENDED");
    expect(nextAccessStatus("APPROVED", "revoke")).toBe("REVOKED");
    expect(nextAccessStatus("SUSPENDED", "restore")).toBe("APPROVED");
    expect(nextAccessStatus("REVOKED", "restore")).toBe("APPROVED");
    expect(nextAccessStatus("REJECTED", "restore")).toBe("APPROVED");
    expect(nextAccessStatus("REJECTED", "approve")).toBeNull();
    expect(nextAccessStatus("REVOKED", "approve")).toBeNull();
  });

  it("requires confirmation before suspend or revoke", () => {
    expect(requiresConfirmation("suspend")).toBe(true);
    expect(requiresConfirmation("revoke")).toBe(true);
    expect(requiresConfirmation("approve")).toBe(false);
  });

  it("sends each status to its own screen", () => {
    expect(accessHomePath("APPROVED")).toBe("/");
    expect(accessHomePath("PENDING")).toBe("/access/pending");
    expect(accessHomePath("REJECTED")).toBe("/access/rejected");
    expect(accessHomePath("SUSPENDED")).toBe("/access/restricted");
    expect(accessHomePath("REVOKED")).toBe("/access/restricted");
  });
});

describe("google access records", () => {
  it("creates one pending request, ignores a second sign-in, and blocks rejected users from self-approval", async () => {
    const suffix = randomUUID();
    vi.stubEnv("ARENA_OWNER_EMAIL", `owner-${suffix}@example.com`);
    const first = await recordGoogleSignIn({
      googleSub: `user-1-${suffix}`,
      email: `Player.One.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player One",
    });
    expect(first.status).toBe("PENDING");
    expect(first.email).toBe(`player.one.${suffix}@example.com`);

    const again = await recordGoogleSignIn({
      googleSub: `user-1-${suffix}`,
      email: `player.one.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player One",
    });
    expect(again.requestId).toBe(first.requestId);
    expect(again.status).toBe("PENDING");

    const owner = await recordGoogleSignIn({
      googleSub: `owner-1-${suffix}`,
      email: `owner-${suffix}@example.com`,
      emailVerified: true,
      displayName: "Owner",
    });
    expect(owner.status).toBe("APPROVED");
    expect(owner.isOwner).toBe(true);
    expect(isOwnerEmail(owner.email)).toBe(true);

    await expect(
      applyOwnerAction({ actor: first, requestId: first.requestId, action: "approve" }),
    ).rejects.toThrow(/owner/i);

    const approved = await applyOwnerAction({ actor: owner, requestId: first.requestId, action: "approve" });
    expect(approved.status).toBe("APPROVED");

    const suspended = await applyOwnerAction({ actor: owner, requestId: first.requestId, action: "suspend" });
    expect(suspended.status).toBe("SUSPENDED");
    const afterSuspendLogin = await recordGoogleSignIn({
      googleSub: `user-1-${suffix}`,
      email: `player.one.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player One",
    });
    expect(afterSuspendLogin.status).toBe("SUSPENDED");

    const restored = await applyOwnerAction({ actor: owner, requestId: first.requestId, action: "restore" });
    expect(restored.status).toBe("APPROVED");

    const revoked = await applyOwnerAction({ actor: owner, requestId: first.requestId, action: "revoke" });
    expect(revoked.status).toBe("REVOKED");
    const afterRevokeLogin = await recordGoogleSignIn({
      googleSub: `user-1-${suffix}`,
      email: `player.one.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player One",
    });
    expect(afterRevokeLogin.status).toBe("REVOKED");
  });

  it("rejects unverified Google identities and keeps a rejected account rejected after sign-in", async () => {
    const suffix = randomUUID();
    vi.stubEnv("ARENA_OWNER_EMAIL", `owner-${suffix}@example.com`);
    await expect(
      recordGoogleSignIn({
        googleSub: `user-2-${suffix}`,
        email: `player.two.${suffix}@example.com`,
        emailVerified: false,
        displayName: "Player Two",
      }),
    ).rejects.toThrow(/verified email/i);

    const pending = await recordGoogleSignIn({
      googleSub: `user-2-${suffix}`,
      email: `player.two.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player Two",
    });
    const owner = await recordGoogleSignIn({
      googleSub: `owner-2-${suffix}`,
      email: `owner-${suffix}@example.com`,
      emailVerified: true,
      displayName: "Owner",
    });
    expect(owner.isOwner).toBe(true);
    const rejected = await applyOwnerAction({ actor: owner, requestId: pending.requestId, action: "reject" });
    expect(rejected.status).toBe("REJECTED");
    const again = await recordGoogleSignIn({
      googleSub: `user-2-${suffix}`,
      email: `player.two.${suffix}@example.com`,
      emailVerified: true,
      displayName: "Player Two",
    });
    expect(again.status).toBe("REJECTED");
  });
});
