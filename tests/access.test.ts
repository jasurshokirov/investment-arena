import { describe, expect, it } from "vitest";
import { accessToken, cookieMatches, sameSecret } from "../src/lib/access";

describe("desk password", () => {
  it("accepts only the matching password cookie", async () => {
    const token = await accessToken("desk-secret");
    expect(await cookieMatches(token, "desk-secret")).toBe(true);
    expect(await cookieMatches(token, "other-secret")).toBe(false);
    expect(sameSecret("desk-secret", "desk-secret")).toBe(true);
    expect(sameSecret("desk-secret", "nope")).toBe(false);
  });
});
