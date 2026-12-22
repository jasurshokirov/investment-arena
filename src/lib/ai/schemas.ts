import { z } from "zod";

export const eventSchema = z.object({
  scope: z.enum(["macro", "sector", "company"]),
  headline: z.string().min(8).max(180),
  summary: z.string().min(12).max(600),
  magnitude: z.number().min(-0.05).max(0.05),
  category: z.string().min(3).max(80).optional(),
  sentiment: z.enum(["positive", "negative", "mixed"]).optional(),
  durationSessions: z.number().int().min(1).max(5).optional(),
  exposures: z
    .array(
      z.object({
        ticker: z.string().min(1).max(12),
        exposure: z.number().min(-1).max(1),
      }),
    )
    .max(40),
});

export const marketBriefSchema = z.object({
  macroSummary: z.string().min(12).max(800),
  marketBias: z.number().min(-0.02).max(0.02),
  events: z.array(eventSchema).min(1).max(4),
});

export const samDecisionSchema = z.object({
  orders: z
    .array(
      z.object({
        ticker: z.string().min(1).max(12),
        side: z.enum(["buy", "sell", "hold"]),
        allocationPct: z.number().min(0).max(30),
        orderType: z.literal("market"),
      }),
    )
    .max(6),
  thesis: z.string().min(12).max(800),
  evidence: z.array(z.string().min(3).max(240)).max(6),
  expectedCatalyst: z.string().min(4).max(300),
  risks: z.array(z.string().min(3).max(240)).max(6),
  invalidation: z.string().min(4).max(300),
  confidence: z.number().min(0).max(1),
  summary: z.string().min(8).max(400),
  marketConditions: z.string().min(8).max(400).optional(),
  bullCase: z.array(z.string().min(3).max(240)).max(4).optional(),
  bearCase: z.array(z.string().min(3).max(240)).max(4).optional(),
  portfolioImplications: z.string().min(8).max(400).optional(),
  recommendedAction: z.string().min(4).max(240).optional(),
});

export type MarketBrief = z.infer<typeof marketBriefSchema>;
export type SamDecision = z.infer<typeof samDecisionSchema>;
