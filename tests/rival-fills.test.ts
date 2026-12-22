import { describe, expect, it } from "vitest";
import { matchRivalFill } from "../src/lib/game/service";

function matchFills(
  orders: { ticker: string; side: string; orderId?: string }[],
  fills: { id: string; ticker: string; side: string }[],
) {
  const remaining = [...fills];
  const matched: string[] = [];
  for (const order of orders) {
    const fill = matchRivalFill(order, remaining);
    if (fill) matched.push(fill.id);
  }
  return matched;
}

describe("rival fill matching", () => {
  it("matches two orders with the same ticker and side to two different fills", () => {
    const matched = matchFills(
      [
        { ticker: "NVDA", side: "buy", orderId: "order-1" },
        { ticker: "NVDA", side: "buy", orderId: "order-2" },
      ],
      [
        { id: "order-1", ticker: "NVDA", side: "buy" },
        { id: "order-2", ticker: "NVDA", side: "buy" },
      ],
    );
    expect(matched).toEqual(["order-1", "order-2"]);
  });
});
