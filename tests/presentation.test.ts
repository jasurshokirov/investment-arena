import { describe, expect, it } from "vitest";
import { presentMarketText } from "../src/lib/format";

describe("in-game market copy", () => {
  it("removes simulator wording from headlines and notes", () => {
    expect(presentMarketText("Simulated demand data surprises the consensus path.")).toBe("Demand data surprises the consensus path.");
    expect(presentMarketText("Fictional policy note shifts sector leadership")).toBe("Policy note shifts sector leadership");
    expect(presentMarketText("Latest available Yahoo Finance quotes. Subsequent sessions are fictional.")).toBe(
      "Latest available Yahoo Finance quotes.",
    );
    expect(presentMarketText("The event is invented for the session and priced through company exposures.")).toBe(
      "A supply development changes competitive positions across the group.",
    );
  });
});
