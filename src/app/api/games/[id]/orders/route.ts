import { z } from "zod";
import { getGameView, placeOrder } from "@/lib/game/service";
import { json, rejectCrossSite, requireViewer, viewerKey } from "@/lib/http";

const orderSchema = z.object({
  ticker: z.string(),
  side: z.enum(["buy", "sell"]),
  quantity: z.number().positive().optional(),
  notional: z.number().positive().optional(),
  clientOrderId: z.string().min(8).max(80).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  try {
    const body = orderSchema.parse(await request.json());
    await placeOrder(viewerKey(identity), id, body);
    const game = await getGameView(viewerKey(identity), id);
    return json({ game });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Order rejected.";
    return json({ error: message }, 400);
  }
}
