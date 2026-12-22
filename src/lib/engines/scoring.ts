export type EquityPoint = { equity: number };

export type ScoreBreakdown = {
  totalReturnPct: number;
  maxDrawdownPct: number;
  riskAdjusted: number;
  realizedVolatilityPct: number;
  downsideDeviationPct: number;
  riskMethod: "short-horizon-volatility" | "insufficient-history" | "none";
  singleSessionFallback: number | null;
  benchmarkReturnPct: number;
  benchmarkRelativePct: number;
  returnScore: number;
  riskScore: number;
  drawdownScore: number;
  benchmarkScore: number;
  combined: number;
};

export function maxDrawdownPct(points: EquityPoint[]): number {
  let peak = points[0]?.equity ?? 0;
  let maxDd = 0;
  for (const point of points) {
    peak = Math.max(peak, point.equity);
    if (peak > 0) maxDd = Math.max(maxDd, (peak - point.equity) / peak);
  }
  return maxDd * 100;
}

export function sessionReturns(points: EquityPoint[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1].equity;
    if (prev > 0) returns.push(points[i].equity / prev - 1);
  }
  return returns;
}

function sampleStdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (mean - value) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function riskMeasure(points: EquityPoint[]): {
  value: number;
  realizedVolatilityPct: number;
  downsideDeviationPct: number;
  method: "short-horizon-volatility" | "insufficient-history" | "none";
  fallback: number | null;
} {
  const returns = sessionReturns(points);
  if (returns.length === 0) {
    return { value: 0, realizedVolatilityPct: 0, downsideDeviationPct: 0, method: "none", fallback: null };
  }
  if (returns.length === 1) {
    return {
      value: 0,
      realizedVolatilityPct: 0,
      downsideDeviationPct: 0,
      method: "insufficient-history",
      fallback: returns[0],
    };
  }
  const realizedVolatilityPct = sampleStdev(returns) * 100;
  const downside = returns.map((value) => Math.min(0, value));
  const downsideDeviationPct = Math.sqrt(downside.reduce((sum, value) => sum + value ** 2, 0) / returns.length) * 100;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const ratio = realizedVolatilityPct > 0 ? (mean * 100) / realizedVolatilityPct : mean === 0 ? 0 : mean > 0 ? 3 : -3;
  return {
    value: ratio,
    realizedVolatilityPct,
    downsideDeviationPct,
    method: "short-horizon-volatility",
    fallback: null,
  };
}

export function sharpeLike(points: EquityPoint[]): number {
  return riskMeasure(points).value;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function scorePortfolio(input: {
  startingCapital: number;
  equityCurve: EquityPoint[];
  benchmarkCurve: EquityPoint[];
}): ScoreBreakdown {
  const finalEquity = input.equityCurve.at(-1)?.equity ?? input.startingCapital;
  const totalReturnPct = ((finalEquity - input.startingCapital) / input.startingCapital) * 100;
  const benchStart = input.benchmarkCurve[0]?.equity ?? 100;
  const benchEnd = input.benchmarkCurve.at(-1)?.equity ?? benchStart;
  const benchmarkReturnPct = benchStart > 0 ? ((benchEnd - benchStart) / benchStart) * 100 : 0;
  const benchmarkRelativePct = totalReturnPct - benchmarkReturnPct;
  const drawdown = maxDrawdownPct(input.equityCurve);
  const risk = riskMeasure(input.equityCurve);

  const returnScore = clampScore(50 + totalReturnPct * 2.5);
  // 20% risk weight stays. The component now scores short-horizon realized
  // volatility and downside deviation. It is not annualized, because a
  // three-session game does not support a reliable annual volatility estimate.
  const riskScore =
    risk.method === "short-horizon-volatility"
      ? clampScore(100 - risk.realizedVolatilityPct * 6 - risk.downsideDeviationPct * 4)
      : 50;
  const drawdownScore = clampScore(100 - drawdown * 4);
  const benchmarkScore = clampScore(50 + (totalReturnPct - benchmarkReturnPct) * 2.5);
  const combined = 0.5 * returnScore + 0.2 * riskScore + 0.2 * drawdownScore + 0.1 * benchmarkScore;

  return {
    totalReturnPct,
    maxDrawdownPct: drawdown,
    riskAdjusted: risk.value,
    realizedVolatilityPct: risk.realizedVolatilityPct,
    downsideDeviationPct: risk.downsideDeviationPct,
    riskMethod: risk.method,
    singleSessionFallback: risk.fallback,
    benchmarkReturnPct,
    benchmarkRelativePct,
    returnScore,
    riskScore,
    drawdownScore,
    benchmarkScore,
    combined,
  };
}
