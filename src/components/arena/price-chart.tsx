"use client";

import { useEffect, useRef, useState } from "react";
import { AreaSeries, ColorType, CrosshairMode, createChart } from "lightweight-charts";

type Bar = { date: string; open: number; high: number; low: number; close: number; volume?: number };

export function PriceChart({ bars, currency = "USD", language = "en" }: { bars: Bar[]; currency?: string; language?: "en" | "ja" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Bar | null>(null);

  useEffect(() => {
    if (!ref.current || bars.length === 0) return;
    const chart = createChart(ref.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9aa4b2",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.06)" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
    });
    const up = (bars.at(-1)?.close ?? 0) >= (bars[0]?.close ?? 0);
    const series = chart.addSeries(AreaSeries, {
      lineColor: up ? "#34d399" : "#fb7185",
      topColor: up ? "rgba(52, 211, 153, 0.35)" : "rgba(251, 113, 133, 0.38)",
      bottomColor: up ? "rgba(52, 211, 153, 0.02)" : "rgba(251, 113, 133, 0.02)",
      lineWidth: 2,
    });
    series.setData(bars.map((bar) => ({ time: bar.date, value: bar.close })));
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((param) => {
      const time = typeof param.time === "string" ? param.time : null;
      setHover(time ? bars.find((bar) => bar.date === time) ?? null : null);
    });
    return () => chart.remove();
  }, [bars]);

  const point = hover ?? bars.at(-1) ?? null;

  return (
    <div className="relative">
      {point ? (
        <div className="mb-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
          <span>{language === "ja" ? "日付" : "Date"} {point.date}</span>
          <span>{language === "ja" ? "終値" : "Close"} {point.close.toFixed(2)}</span>
          <span>{language === "ja" ? "始値" : "Open"} {point.open.toFixed(2)}</span>
          <span>{language === "ja" ? "高値" : "High"} {point.high.toFixed(2)}</span>
          <span>{language === "ja" ? "安値" : "Low"} {point.low.toFixed(2)}</span>
          <span>{language === "ja" ? "出来高" : "Volume"} {point.volume == null ? "—" : point.volume.toLocaleString(currency === "JPY" ? "ja-JP" : "en-US")}</span>
        </div>
      ) : null}
      <div ref={ref} className="h-72 w-full md:h-96" role="img" aria-label="Price chart for the selected ticker" />
    </div>
  );
}
