import { describe, expect, it } from "vitest";
import { deskCopy, presentError } from "../src/lib/i18n";
import { localizeEvents } from "../src/lib/news-ja";

describe("desk language", () => {
  it("keeps English copy and switches the desk labels to Japanese", () => {
    expect(deskCopy("en")("todayPnl")).toBe("Today's P/L");
    expect(deskCopy("ja")("todayPnl")).toBe("本日の損益");
    expect(presentError("Order rejected.", "ja")).toBe("注文が拒否されました。");
  });

  it("translates a known session headline without changing its magnitude", () => {
    const [event] = localizeEvents(
      [
        {
          scope: "macro",
          headline: "Growth data comes in ahead of forecasts",
          summary: "Stronger activity and resilient spending lift the broad equity tape.",
          magnitude: 0.012,
          exposures: [],
          source: "model",
          category: "market development",
          sentiment: "positive",
          durationSessions: 2,
        },
      ],
      "ja",
    );
    expect(event.headline).toBe("成長データが予想を上回る");
    expect(event.magnitude).toBe(0.012);
  });
});
