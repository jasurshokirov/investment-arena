"use client";

import { useMemo, useState } from "react";
import { EquityChart } from "@/components/arena/equity-chart";
import { PriceChart } from "@/components/arena/price-chart";
import { useGame } from "@/components/arena/game-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney, formatPct, formatQty, pnlClass } from "@/lib/format";

export function DashboardView() {
  const { game } = useGame();
  if (!game) return null;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Portfolio value" value={formatMoney(game.equity, game.baseCurrency)} />
        <Stat label="Cash" value={formatMoney(game.cash, game.baseCurrency)} />
        <Stat label="Day P&L" value={formatMoney(game.dailyPnl, game.baseCurrency)} tone={game.dailyPnl} />
        <Stat label="SAM Ltd." value={formatMoney(game.sam.equity, game.baseCurrency)} hint={formatPct(game.sam.totalReturnPct)} tone={game.sam.totalReturnPct} />
        <Stat label="JAS CORP" value={formatMoney(game.jas.equity, game.baseCurrency)} hint={formatPct(game.jas.totalReturnPct)} tone={game.jas.totalReturnPct} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Performance</CardTitle>
          <CardDescription>Gold is you, blue is SAM Ltd., violet is JAS CORP, and gray is the benchmark.</CardDescription>
        </CardHeader>
        <CardContent>
          <EquityChart points={game.equityCurve} />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Open positions</CardTitle>
          </CardHeader>
          <CardContent>
            <PositionList currency={game.baseCurrency} positions={game.positions} empty="No positions yet. Use Trading to put capital to work." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Session tape</CardTitle>
            <CardDescription>{String(game.macro.summary ?? "Shared public information for this session.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {game.events.slice(0, 4).map((event) => (
              <div key={event.id}>
                <div className="font-medium">{event.headline}</div>
                <div className="text-xs text-muted-foreground">{event.summary}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function MarketsView() {
  const { game } = useGame();
  const [selected, setSelected] = useState<string | null>(null);
  if (!game) return null;
  const active = game.prices.find((row) => row.ticker === (selected ?? game.prices[0]?.ticker));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <Card>
        <CardHeader>
          <CardTitle>Watchlist</CardTitle>
          <CardDescription>Session prices are simulated after the opening anchor.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {game.prices.map((row) => (
            <button
              key={row.ticker}
              type="button"
              onClick={() => setSelected(row.ticker)}
              className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left hover:bg-accent"
            >
              <span>
                <span className="font-medium">{row.ticker}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {row.ticker === game.benchmarkTicker && !game.fundamentals.some((item) => item.ticker === row.ticker)
                    ? `${row.name} · benchmark`
                    : row.name}
                </span>
              </span>
              <span className="text-right">
                <span className="block">{formatMoney(row.close, game.baseCurrency)}</span>
                <span className={`text-xs ${pnlClass(row.changePct)}`}>{formatPct(row.changePct)}</span>
              </span>
            </button>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{active?.ticker ?? "Chart"}</CardTitle>
          <CardDescription>{active ? `${active.name} · ${active.sector}` : "Select a name"}</CardDescription>
        </CardHeader>
        <CardContent>{active ? <PriceChart bars={active.history} /> : null}</CardContent>
      </Card>
    </div>
  );
}

export function NewsView() {
  const { game } = useGame();
  if (!game) return null;
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Macro</CardTitle>
          <CardDescription>{String(game.macro.summary ?? "")}</CardDescription>
        </CardHeader>
      </Card>
      {game.events.map((event) => (
        <Card key={event.id}>
          <CardHeader>
            <CardTitle>{event.headline}</CardTitle>
            <CardDescription>
              {event.scope} · {event.source === "ai" ? "AI brief" : "Scenario model"}
            </CardDescription>
          </CardHeader>
          <CardContent>{event.summary}</CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader>
          <CardTitle>Company fundamentals</CardTitle>
          <CardDescription>These evolve with the fictional sessions. They are model state, not a live filing feed.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {game.fundamentals.map((row) => (
            <div key={row.ticker} className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm md:grid-cols-5">
              <span className="font-medium">{row.ticker}</span>
              <span>Growth {formatPct(row.revenueGrowth * 100)}</span>
              <span>Op. margin {formatPct(row.operatingMargin * 100)}</span>
              <span>P/E {row.peRatio.toFixed(1)}</span>
              <span>Revision {formatPct(row.analystRevision * 100)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function TradingView() {
  const { game, trade, busy } = useGame();
  const [ticker, setTicker] = useState("");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [quantity, setQuantity] = useState("");
  const [notional, setNotional] = useState("");
  const tradable = useMemo(
    () => game?.prices.filter((row) => game.fundamentals.some((item) => item.ticker === row.ticker)) ?? [],
    [game],
  );
  if (!game) return null;
  const current = ticker || tradable[0]?.ticker || "";

  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Market order</CardTitle>
          <CardDescription>
            Cash available: {formatMoney(game.cash, game.baseCurrency)}. Fills use the session price plus a small slippage charge.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <select className="h-8 w-full rounded-lg border border-input bg-transparent px-2" value={current} onChange={(event) => setTicker(event.target.value)}>
            {tradable.map((row) => (
              <option key={row.ticker} value={row.ticker}>
                {row.ticker} · {formatMoney(row.close, game.baseCurrency)}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Button variant={side === "buy" ? "default" : "outline"} onClick={() => setSide("buy")}>
              Buy
            </Button>
            <Button variant={side === "sell" ? "default" : "outline"} onClick={() => setSide("sell")}>
              Sell
            </Button>
          </div>
          <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Quantity, including fractions" />
          <Input value={notional} onChange={(event) => setNotional(event.target.value)} placeholder={`Or cash amount in ${game.baseCurrency}`} />
          <Button
            disabled={busy || game.status !== "active" || !current}
            onClick={() => {
              const parsedQty = quantity ? Number(quantity) : undefined;
              const parsedNotional = !quantity && notional ? Number(notional) : undefined;
              if ((parsedQty != null && (!Number.isFinite(parsedQty) || parsedQty <= 0)) || (parsedNotional != null && (!Number.isFinite(parsedNotional) || parsedNotional <= 0))) {
                return;
              }
              void trade({
                ticker: current,
                side,
                quantity: parsedQty,
                notional: parsedNotional,
              })
                .then(() => {
                  setQuantity("");
                  setNotional("");
                })
                .catch(() => undefined);
            }}
          >
            Submit order
          </Button>
        </CardContent>
      </Card>
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Positions</CardTitle>
          </CardHeader>
          <CardContent>
            <PositionList currency={game.baseCurrency} positions={game.positions} empty="No open positions." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your fills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {game.orders.filter((order) => order.participant === "player").length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : (
              game.orders
                .filter((order) => order.participant === "player")
                .map((order) => (
                  <div key={order.id} className="flex justify-between text-sm">
                    <span>
                      {order.side.toUpperCase()} {formatQty(order.quantity)} {order.ticker}
                    </span>
                    <span>{order.price == null ? order.status : formatMoney(order.price, game.baseCurrency)}</span>
                  </div>
                ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function SamView() {
  const { game } = useGame();
  if (!game) return null;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <RivalBook gameId={game.id} currency={game.baseCurrency} rival={game.jas} note="JAS CORP sizes positions against sector valuation, signed event impact, leverage, and cash. It does not see your orders or SAM's orders." />
      <RivalBook gameId={game.id} currency={game.baseCurrency} rival={game.sam} note="SAM Ltd. is the original institutional rival. Its reasoning stays closed until you ask." />
    </div>
  );
}

function RivalBook({
  gameId,
  currency,
  rival,
  note,
}: {
  gameId: string;
  currency: string;
  rival: { name: string; cash: number; equity: number; totalReturnPct: number; positions: { ticker: string; quantity: number; marketValue: number; unrealizedPnl: number; weight: number }[]; actions: { decisionId: string; ticker: string; side: string; allocationPct: number; positionAfterPct: number }[] };
  note: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    summary: string;
    thesis: string;
    evidence: string[];
    expectedCatalyst: string;
    risks: string[];
    invalidation: string;
    confidence: number;
    model: string;
  } | null>(null);

  async function explain(decisionId: string) {
    setOpenId(decisionId);
    const response = await fetch(`/api/games/${gameId}/decisions/${decisionId}`);
    const payload = await response.json();
    setDetail(payload.decision ?? null);
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={`${rival.name} equity`} value={formatMoney(rival.equity, currency)} />
        <Stat label={`${rival.name} return`} value={formatPct(rival.totalReturnPct)} tone={rival.totalReturnPct} />
        <Stat label={`${rival.name} cash`} value={formatMoney(rival.cash, currency)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{rival.name} holdings</CardTitle>
          <CardDescription>{note}</CardDescription>
        </CardHeader>
        <CardContent>
          <PositionList currency={currency} positions={rival.positions} empty={`${rival.name} is holding cash.`} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{rival.name} this session</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {rival.actions.length === 0 ? <p className="text-sm text-muted-foreground">{rival.name} has not acted yet.</p> : null}
          {rival.actions.map((action, index) => (
            <div key={`${action.decisionId}-${index}`} className="rounded-lg border border-border p-3">
              <div className="text-xs tracking-[0.16em] text-primary uppercase">
                {rival.name} · {action.side === "hold" ? "No order" : "Order executed"}
              </div>
              <div className="mt-1 text-lg font-semibold">
                {action.side === "hold" ? "Held cash and existing positions" : `${action.side.toUpperCase()} ${action.ticker}`}
              </div>
              {action.side === "hold" ? null : (
                <div className="text-sm text-muted-foreground">
                  {action.side === "sell" ? "Sold" : "Allocated"} {action.allocationPct.toFixed(1)}%
                  {action.side === "sell" ? " of the position" : " of equity"} · Position after trade {action.positionAfterPct.toFixed(1)}%
                </div>
              )}
              <Button className="mt-2" variant="outline" onClick={() => explain(action.decisionId)}>
                See action explanation
              </Button>
              {openId === action.decisionId && detail ? (
                <div className="mt-3 space-y-1 text-sm">
                  <p>{detail.summary}</p>
                  <p className="text-muted-foreground">{detail.thesis}</p>
                  <p>Catalyst: {detail.expectedCatalyst}</p>
                  <p>Invalidation: {detail.invalidation}</p>
                  <p>Confidence: {(detail.confidence * 100).toFixed(0)}%</p>
                  {detail.evidence?.length ? <p>Evidence: {detail.evidence.join("; ")}</p> : null}
                  {detail.risks?.length ? <p>Risks: {detail.risks.join("; ")}</p> : null}
                </div>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function ResultsView() {
  const { game, close, busy } = useGame();
  if (!game) return null;
  if (!game.results) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Competition still open</CardTitle>
          <CardDescription>Advance through the remaining sessions, or close the book now and score the current marks.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button disabled={busy} onClick={close}>
            Close and score
          </Button>
        </CardContent>
      </Card>
    );
  }
  const jas = game.results.jas;
  const rows = [
    ["Final portfolio value", formatMoney(game.results.player.finalEquity, game.baseCurrency), formatMoney(game.results.sam.finalEquity, game.baseCurrency), jas ? formatMoney(jas.finalEquity, game.baseCurrency) : "—"],
    ["Total return", formatPct(game.results.player.totalReturnPct), formatPct(game.results.sam.totalReturnPct), jas ? formatPct(jas.totalReturnPct) : "—"],
    ["Maximum drawdown", formatPct(-game.results.player.maxDrawdownPct), formatPct(-game.results.sam.maxDrawdownPct), jas ? formatPct(-jas.maxDrawdownPct) : "—"],
    ["Risk-adjusted score", game.results.player.riskAdjusted.toFixed(2), game.results.sam.riskAdjusted.toFixed(2), jas ? jas.riskAdjusted.toFixed(2) : "—"],
    ["Combined score", game.results.player.combined.toFixed(1), game.results.sam.combined.toFixed(1), jas ? jas.combined.toFixed(1) : "—"],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{game.results.winner === "Tie" ? "The book ends in a tie" : `${game.results.winner} wins`}</CardTitle>
        <CardDescription>Combined score weights return, risk-adjusted performance, drawdown control, and benchmark-relative results.</CardDescription>
      </CardHeader>
        <CardContent className="space-y-3">
        {rows.map((row) => (
          <div key={row[0]} className="rounded-lg bg-muted/40 px-3 py-2">
            <div className="text-xs text-muted-foreground">{row[0]}</div>
            <div className="mt-1 grid gap-1 text-sm sm:grid-cols-3">
              <span>You · {row[1]}</span>
              <span>SAM Ltd. · {row[2]}</span>
              <span>JAS CORP · {row[3]}</span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: number }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={tone == null ? "" : pnlClass(tone)}>{value}</CardTitle>
        {hint ? <CardDescription className={pnlClass(tone ?? 0)}>{hint}</CardDescription> : null}
      </CardHeader>
    </Card>
  );
}

function PositionList({
  positions,
  currency,
  empty,
}: {
  positions: { ticker: string; quantity: number; marketValue: number; unrealizedPnl: number; weight: number }[];
  currency: string;
  empty: string;
}) {
  if (positions.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="space-y-2">
      {positions.map((position) => (
        <div key={position.ticker} className="flex items-center justify-between text-sm">
          <span>
            {position.ticker} · {formatQty(position.quantity)}
          </span>
          <span className="text-right">
            <span className="block">{formatMoney(position.marketValue, currency)}</span>
            <span className={`text-xs ${pnlClass(position.unrealizedPnl)}`}>
              {formatMoney(position.unrealizedPnl, currency)} · {(position.weight * 100).toFixed(1)}% of book
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
