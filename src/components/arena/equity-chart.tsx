"use client";

import { useEffect, useRef } from "react";
import { ColorType, createChart, LineSeries } from "lightweight-charts";

type Point = { date: string; player: number; sam: number; jas: number; benchmark: number };

export function EquityChart({ points, showRivals = true }: { points: Point[]; showRivals?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || points.length === 0) return;
    const chart = createChart(ref.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9aa4b2",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
    });
    const player = chart.addSeries(LineSeries, { color: "#f5c16c", lineWidth: 2 });
    const bench = chart.addSeries(LineSeries, { color: "#94a3b8", lineWidth: 1 });
    player.setData(points.map((point) => ({ time: point.date, value: point.player })));
    if (showRivals) {
      const sam = chart.addSeries(LineSeries, { color: "#7dd3fc", lineWidth: 2 });
      const jas = chart.addSeries(LineSeries, { color: "#c4b5fd", lineWidth: 2 });
      sam.setData(points.map((point) => ({ time: point.date, value: point.sam })));
      jas.setData(points.map((point) => ({ time: point.date, value: point.jas })));
    }
    bench.setData(points.map((point) => ({ time: point.date, value: point.benchmark })));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points, showRivals]);

  return <div ref={ref} className="h-56 w-full md:h-72" role="img" aria-label={showRivals ? "Equity chart for you, SAM Ltd., JAS CORP, and the benchmark" : "Equity chart for you and the benchmark"} />;
}
