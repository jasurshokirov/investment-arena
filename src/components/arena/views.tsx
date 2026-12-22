"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EquityChart } from "@/components/arena/equity-chart";
import { PriceChart } from "@/components/arena/price-chart";
import { useGame } from "@/components/arena/game-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney, formatPct, formatQty, pnlClass, presentMarketText } from "@/lib/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function DashboardView() {
  const { game } = useGame();
  const [showProgression, setShowProgression] = useState(false);
  if (!game) return null;
  const rivalsOpen = game.sessionIndex > 0;
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Session analysis</CardTitle>
          <CardDescription>What changed in this session, and how the book is positioned.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>Session {game.sessionIndex + 1} of {game.sessionCount}. Cash {formatMoney(game.cash, game.baseCurrency)}. Invested {formatMoney(game.invested, game.baseCurrency)}.</p>
          <p>Holdings: {game.positions.length ? game.positions.map((position) => `${position.ticker} ${(position.weight * 100).toFixed(1)}%`).join(", ") : "none"}.</p>
          <p>News: {game.events.map((event) => presentMarketText(event.headline)).join(" · ") || "No session headlines."}</p>
          <p className="text-muted-foreground">{presentMarketText(String(game.macro.summary ?? "Shared public information for this session."))}</p>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Total equity" value={formatMoney(game.equity, game.baseCurrency)} />
        <Stat label="Available cash" value={formatMoney(game.cash, game.baseCurrency)} />
        <Stat label="Drawdown" value={formatPct(-drawdownFromCurve(game.equityCurve.map((point) => point.player)))} />
        <Stat label="Unrealized P/L" value={formatMoney(game.unrealizedPnl, game.baseCurrency)} tone={game.unrealizedPnl} />
        <Stat label="Today's P/L" value={formatMoney(game.dailyPnl, game.baseCurrency)} tone={game.dailyPnl} />
        <Stat label="Total return" value={formatPct(game.totalReturnPct)} tone={game.totalReturnPct} />
      </div>
      {rivalsOpen ? (
        <div>
          <Button variant="outline" onClick={() => setShowProgression((open) => !open)}>
            {showProgression ? "Hide overall progression" : "See overall progression"}
          </Button>
          {showProgression ? (
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <Stat label="You" value={formatMoney(game.equity, game.baseCurrency)} hint={`${formatPct(game.totalReturnPct)} · cash ${formatMoney(game.cash, game.baseCurrency)}`} tone={game.totalReturnPct} />
              <Stat label="SAM Ltd." value={formatMoney(game.sam.equity, game.baseCurrency)} hint={`${formatPct(game.sam.totalReturnPct)} · cash ${formatMoney(game.sam.cash, game.baseCurrency)}`} tone={game.sam.totalReturnPct} />
              <Stat label="JAS CORP" value={formatMoney(game.jas.equity, game.baseCurrency)} hint={`${formatPct(game.jas.totalReturnPct)} · cash ${formatMoney(game.jas.cash, game.baseCurrency)}`} tone={game.jas.totalReturnPct} />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Rival books open after the first session closes.</p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Performance</CardTitle>
          <CardDescription>{rivalsOpen ? "Gold is you, blue is SAM Ltd., violet is JAS CORP, and gray is the benchmark." : "Gold is you and gray is the benchmark. Rival lines appear after the first session closes."}</CardDescription>
        </CardHeader>
        <CardContent>
          <EquityChart points={game.equityCurve} showRivals={rivalsOpen} />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Open positions</CardTitle>
          </CardHeader>
          <CardContent>
            <HoldingsTable currency={game.baseCurrency} positions={game.positions} empty="No positions yet. Use Trading to put capital to work." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Session tape</CardTitle>
            <CardDescription>{presentMarketText(String(game.macro.summary ?? "Shared public information for this session."))}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {game.events.slice(0, 4).map((event) => (
              <div key={event.id}>
                <div className="font-medium">{presentMarketText(event.headline)}</div>
                <div className="text-xs text-muted-foreground">{presentMarketText(event.summary)}</div>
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
          <CardDescription>Select a name to open its chart and session news.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {game.prices.map((row) => (
            <button
              key={row.ticker}
              type="button"
              aria-label={`Show ${row.ticker} price chart`}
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
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{active ? `${active.ticker} · ${formatMoney(active.close, game.baseCurrency)}` : "Chart"}</CardTitle>
            <CardDescription>
              {active ? (
                <>
                  {active.name} · {active.sector}{" "}
                  <span className={pnlClass(active.changePct)}>{formatPct(active.changePct)}</span>
                </>
              ) : (
                "Select a name"
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>{active ? <PriceChart bars={chartBars(active)} currency={game.baseCurrency} /> : null}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{active ? `${active.ticker} news` : "News"}</CardTitle>
            <CardDescription>Session headlines tied to this name, then the rest of the tape.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {relatedNews(game.events, active?.ticker).length === 0 ? (
              <p className="text-sm text-muted-foreground">No session headlines.</p>
            ) : (
              relatedNews(game.events, active?.ticker).map((event) => (
                <div key={event.id}>
                  <div className="font-medium">{presentMarketText(event.headline)}</div>
                  <div className="text-xs text-muted-foreground">{presentMarketText(event.summary)}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function chartBars(active: { history: { date: string; open: number; high: number; low: number; close: number; volume: number }[]; previousClose: number }) {
  if (active.history.length !== 1 || active.previousClose <= 0) return active.history;
  const only = active.history[0];
  const prior = new Date(`${only.date}T00:00:00Z`);
  prior.setUTCDate(prior.getUTCDate() - 1);
  return [
    {
      date: prior.toISOString().slice(0, 10),
      open: active.previousClose,
      high: active.previousClose,
      low: active.previousClose,
      close: active.previousClose,
      volume: 0,
    },
    only,
  ];
}

function relatedNews(
  events: { id: string; headline: string; summary: string; exposures: { ticker: string; exposure: number }[] }[],
  ticker?: string,
) {
  if (!ticker) return events;
  const matched = events.filter((event) => event.exposures.some((row) => row.ticker === ticker && Math.abs(row.exposure) >= 0.4));
  return matched.length > 0 ? matched : events;
}

export function NewsView() {
  const { game } = useGame();
  if (!game) return null;
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Session brief</CardTitle>
          <CardDescription>{presentMarketText(String(game.macro.summary ?? ""))}</CardDescription>
        </CardHeader>
      </Card>
      {game.events.length === 0 ? <p className="text-sm text-muted-foreground">No session headlines.</p> : null}
      {game.events.map((event) => (
        <Card key={event.id}>
          <CardHeader>
            <CardTitle>{presentMarketText(event.headline)}</CardTitle>
            <CardDescription>
              {game.sessionDate} · {event.category} · {event.sentiment === "positive" ? "Supportive" : event.sentiment === "negative" ? "Pressure" : "Mixed"} · in focus for {event.durationSessions} session{event.durationSessions === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <p>{presentMarketText(event.summary)}</p>
            <p className="text-sm text-muted-foreground">
              Most exposed: {event.exposures.filter((row) => Math.abs(row.exposure) >= 0.4).map((row) => row.ticker).join(", ") || "the broad market"}.
            </p>
            <p className="text-xs text-muted-foreground">Estimated session impact {formatPct(event.magnitude * 100)}.</p>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader>
          <CardTitle>Company fundamentals</CardTitle>
          <CardDescription>Growth, margin, valuation, and revision for the names in this competition.</CardDescription>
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
  const [preview, setPreview] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const tradable = useMemo(
    () => game?.prices.filter((row) => game.fundamentals.some((item) => item.ticker === row.ticker)) ?? [],
    [game],
  );
  if (!game) return null;
  const current = ticker || tradable[0]?.ticker || "";
  const selected = tradable.find((row) => row.ticker === current);
  const parsedQty = quantity ? Number(quantity) : undefined;
  const parsedNotional = !quantity && notional ? Number(notional) : undefined;
  const estimatedQty =
    parsedQty && Number.isFinite(parsedQty)
      ? parsedQty
      : parsedNotional && selected
        ? parsedNotional / selected.close
        : 0;
  const slip = side === "buy" ? 1.0005 : 0.9995;
  const estimatedValue = selected ? estimatedQty * selected.close * slip : 0;
  const estimatedCash = side === "buy" ? game.cash - estimatedValue : game.cash + estimatedValue;
  const held = game.positions.find((position) => position.ticker === current);
  const nextQuantity = (held?.quantity ?? 0) + (side === "buy" ? estimatedQty : -estimatedQty);
  const nextValue = Math.max(0, nextQuantity) * (selected?.close ?? 0);
  const nextWeight = game.equity > 0 ? (nextValue / game.equity) * 100 : 0;
  const overLimit = side === "buy" && nextWeight > game.maxPositionPct + 0.05;

  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Order ticket</CardTitle>
          <CardDescription>
            Cash available {formatMoney(game.cash, game.baseCurrency)}. Market orders fill at the session price with 0.05% slippage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Ticker</span>
            <Select value={current} onValueChange={(value) => value && setTicker(value)}>
              <SelectTrigger className="w-full" aria-label="Ticker">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tradable.map((row) => (
                  <SelectItem key={row.ticker} value={row.ticker}>
                    {row.ticker} · {formatMoney(row.close, game.baseCurrency)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selected ? (
            <div className="flex items-end justify-between rounded-lg border border-border px-3 py-2">
              <div>
                <div className="text-xs text-muted-foreground">{selected.name}</div>
                <div className="text-lg font-semibold">{formatMoney(selected.close, game.baseCurrency)}</div>
              </div>
              <div className={`text-sm ${pnlClass(selected.changePct)}`}>{formatPct(selected.changePct)}</div>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button variant={side === "buy" ? "default" : "outline"} onClick={() => setSide("buy")}>
              Buy
            </Button>
            <Button variant={side === "sell" ? "default" : "outline"} onClick={() => setSide("sell")}>
              Sell
            </Button>
          </div>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Quantity</span>
            <Input aria-label="Quantity" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Shares, including fractions" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Or cash amount</span>
            <Input aria-label="Cash amount" value={notional} onChange={(event) => setNotional(event.target.value)} placeholder={game.baseCurrency} />
          </label>
          <Button className="w-full" disabled={busy || game.status !== "active" || !current || estimatedQty <= 0} onClick={() => setPreview(true)}>
            Review order
          </Button>
          {preview ? (
            <div className="rounded-lg border border-border p-3 text-sm">
              <div className="mb-3 font-medium">
                {side === "buy" ? "Buy" : "Sell"} {current}
              </div>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Quantity</dt>
                <dd>{formatQty(estimatedQty)}</dd>
                <dt className="text-muted-foreground">Reference price</dt>
                <dd>{selected ? formatMoney(selected.close, game.baseCurrency) : "—"}</dd>
                <dt className="text-muted-foreground">Estimated fill</dt>
                <dd>{formatMoney(estimatedValue, game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">Slippage</dt>
                <dd>{formatMoney(Math.abs(estimatedValue - estimatedQty * (selected?.close ?? 0)), game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">Cash after fill</dt>
                <dd>{formatMoney(estimatedCash, game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">Position after fill</dt>
                <dd>{nextWeight.toFixed(1)}%</dd>
              </dl>
              {overLimit ? (
                <p className="mt-3 text-rose-400">This buy would exceed the {game.maxPositionPct}% position limit.</p>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">The ledger records the execution price. Fees are zero.</p>
              )}
              <div className="mt-3 flex gap-2">
                <Button variant="outline" onClick={() => setPreview(false)}>
                  Cancel
                </Button>
                <Button
                  disabled={busy || overLimit || estimatedQty <= 0}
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
                      clientOrderId: crypto.randomUUID(),
                    })
                      .then(() => {
                        setResult(`${side.toUpperCase()} ${current} filled.`);
                        setQuantity("");
                        setNotional("");
                        setPreview(false);
                      })
                      .catch(() => setPreview(false));
                  }}
                >
                  {busy ? "Sending…" : "Confirm order"}
                </Button>
              </div>
            </div>
          ) : null}
          {result ? <p className="text-sm text-primary">{result}</p> : null}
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
  if (game.sessionIndex === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Rivals</CardTitle>
          <CardDescription>SAM Ltd. and JAS CORP books open after the first session closes.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {game.jas.joined ? (
        <RivalBook gameId={game.id} currency={game.baseCurrency} rival={game.jas} note="JAS CORP sizes positions against sector valuation, signed event impact, leverage, and cash. It does not see your orders or SAM's orders." />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>JAS CORP</CardTitle>
            <CardDescription>This older competition does not yet include JAS CORP. Opening the desk does not change the book. JAS CORP joins when you press Next day.</CardDescription>
          </CardHeader>
        </Card>
      )}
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
  rival: { name: string; cash: number; equity: number; totalReturnPct: number; positions: { ticker: string; quantity: number; marketValue: number; unrealizedPnl: number; weight: number }[]; actions: { decisionId: string; ticker: string; side: string; quantity: number; allocationPct: number; positionAfterPct: number; risk: string }[] };
  note: string;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    summary: string;
    thesis: string;
    evidence: string[];
    expectedCatalyst: string;
    risks: string[];
    invalidation: string;
    confidence: number;
    model: string;
    source?: string;
    marketConditions?: string | null;
    bullCase?: string[];
    bearCase?: string[];
    portfolioImplications?: string | null;
  } | null>(null);

  async function explain(decisionId: string, key: string) {
    setOpenKey(key);
    setDetail(null);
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
          {rival.actions.map((action, index) => {
            const key = `${action.decisionId}-${action.ticker}-${action.side}-${index}`;
            return (
            <div key={key} className="rounded-lg border border-border p-3">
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
              <Button className="mt-2" variant="outline" onClick={() => explain(action.decisionId, key)}>
                {openKey === key ? "Hide explanation" : "See this action"}
              </Button>
              {openKey === key && detail ? (
                <div className="mt-3 space-y-1 text-sm">
                  <p>{action.side.toUpperCase()} {action.ticker}{action.quantity ? ` · ${action.quantity}` : ""}</p>
                  <p>{presentMarketText(detail.summary)}</p>
                  <p className="text-muted-foreground">{presentMarketText(detail.thesis)}</p>
                  <p>Catalyst: {detail.expectedCatalyst}</p>
                  <p>Main risk: {detail.risks?.[0] ?? action.risk}</p>
                  <p>Invalidation: {detail.invalidation}</p>
                  <p>Confidence: {(detail.confidence * 100).toFixed(0)}%</p>
                  <p>Source: {detail.source === "model" ? "Desk research" : "Desk policy"}</p>
                  {detail.marketConditions ? <p>Market: {presentMarketText(detail.marketConditions)}</p> : null}
                  {detail.bullCase?.length ? <p>Bull case: {detail.bullCase.join("; ")}</p> : null}
                  {detail.bearCase?.length ? <p>Bear case: {detail.bearCase.join("; ")}</p> : null}
                  {detail.portfolioImplications ? <p>Portfolio: {detail.portfolioImplications}</p> : null}
                  {detail.evidence?.length ? <p>Evidence: {detail.evidence.join("; ")}</p> : null}
                  {detail.risks?.length ? <p>Risks: {detail.risks.join("; ")}</p> : null}
                </div>
              ) : null}
            </div>
            );
          })}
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
    ["Risk score", riskLabel(game.results.player), riskLabel(game.results.sam), jas ? riskLabel(jas) : "—"],
    ["Return component", componentLabel(game.results.player.returnScore), componentLabel(game.results.sam.returnScore), jas ? componentLabel(jas.returnScore) : "—"],
    ["Drawdown component", componentLabel(game.results.player.drawdownScore), componentLabel(game.results.sam.drawdownScore), jas ? componentLabel(jas.drawdownScore) : "—"],
    ["Benchmark component", componentLabel(game.results.player.benchmarkScore), componentLabel(game.results.sam.benchmarkScore), jas ? componentLabel(jas.benchmarkScore) : "—"],
    ["Benchmark-relative return", formatPct(game.results.player.benchmarkRelativePct ?? 0), formatPct(game.results.sam.benchmarkRelativePct ?? 0), jas ? formatPct(jas.benchmarkRelativePct ?? 0) : "—"],
    ["Combined score", game.results.player.combined.toFixed(1), game.results.sam.combined.toFixed(1), jas ? jas.combined.toFixed(1) : "—"],
  ];
  const ranking = [
    { name: "You", score: game.results.player.combined },
    { name: "SAM Ltd.", score: game.results.sam.combined },
    { name: "JAS CORP", score: jas?.combined ?? 0 },
  ].sort((a, b) => b.score - a.score);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{game.results.winner === "Tie" ? "The book ends in a tie" : `${game.results.winner} wins`}</CardTitle>
        <CardDescription>
          Combined score = 50% return + 20% short-horizon risk + 20% drawdown control + 10% benchmark-relative result. Risk uses realized session volatility and downside deviation. It is not annualized. A game with fewer than two session returns keeps the risk component at 50 and labels the history as insufficient.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <EquityChart points={game.equityCurve} />
        <div className="text-sm">
          Ranking: {ranking.map((row, index) => `${index + 1}. ${row.name} (${row.score.toFixed(1)})`).join(" · ")}
        </div>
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
        {game.results.analysis ? (
          <div className="space-y-1 text-sm">
            <p className="font-medium">Your review</p>
            <p>{game.results.analysis.bestTrade}</p>
            <p>{game.results.analysis.worstTrade}</p>
            <p>{game.results.analysis.biggestContributor}</p>
            <p>{game.results.analysis.largestLoss}</p>
            <p>{game.results.analysis.missedOpportunity}</p>
            <p>{game.results.analysis.concentration}</p>
            <p>{game.results.analysis.cashManagement}</p>
          </div>
        ) : null}
        <div className="space-y-1 text-sm">
          <p className="font-medium">Your trades</p>
          {game.orders.filter((order) => order.participant === "player").map((order) => (
            <p key={order.id}>
              {order.side.toUpperCase()} {formatQty(order.quantity)} {order.ticker}
              {order.price == null ? "" : ` at ${formatMoney(order.price, game.baseCurrency)}`}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} render={<Link href="/new" />}>Start new competition</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>Return to lobby</Button>
        </div>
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

function riskLabel(score: { riskAdjusted: number; riskMethod?: string; riskScore?: number; realizedVolatilityPct?: number; downsideDeviationPct?: number; singleSessionFallback?: number | null }): string {
  if (score.riskMethod === "insufficient-history" || score.riskMethod === "single-session-fallback") {
    const fallback = score.singleSessionFallback == null ? "n/a" : `${(score.singleSessionFallback * (score.riskMethod === "single-session-fallback" ? 1 : 100)).toFixed(2)}%`;
    return `Insufficient history for volatility. One-session return ${fallback}. Risk component held at 50.`;
  }
  if (score.riskMethod === "none") return "Not available";
  if (score.riskMethod === "short-horizon-volatility") {
    return `${(score.riskScore ?? 50).toFixed(1)} · realized vol ${(score.realizedVolatilityPct ?? 0).toFixed(2)}% · downside ${(score.downsideDeviationPct ?? 0).toFixed(2)}%`;
  }
  if (!score.riskMethod) return `${score.riskAdjusted.toFixed(2)} · earlier scoring version`;
  return score.riskAdjusted.toFixed(2);
}

function componentLabel(value?: number): string {
  return value == null ? "Recorded in an earlier scoring version" : value.toFixed(1);
}

function drawdownFromCurve(values: number[]): number {
  let peak = values[0] ?? 0;
  let maxDd = 0;
  for (const value of values) {
    peak = Math.max(peak, value);
    if (peak > 0) maxDd = Math.max(maxDd, (peak - value) / peak);
  }
  return maxDd * 100;
}

function HoldingsTable({
  positions,
  currency,
  empty,
}: {
  positions: { ticker: string; name: string; quantity: number; averageCost: number; price: number; marketValue: number; unrealizedPnl: number; returnPct: number; weight: number }[];
  currency: string;
  empty: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (positions.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="space-y-2">
      {positions.map((position) => (
        <button key={position.ticker} type="button" aria-label={`Show ${position.ticker} holding details`} className="w-full rounded-lg border border-border px-3 py-2 text-left" onClick={() => setOpen(open === position.ticker ? null : position.ticker)}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">{position.ticker}</span>
            <span>{formatMoney(position.marketValue, currency)}</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1 text-xs text-muted-foreground md:grid-cols-4">
            <span>{position.name}</span>
            <span>{formatQty(position.quantity)} shares</span>
            <span className={pnlClass(position.unrealizedPnl)}>{formatMoney(position.unrealizedPnl, currency)}</span>
            <span>{(position.weight * 100).toFixed(1)}% of book</span>
          </div>
          {open === position.ticker ? (
            <div className="mt-2 grid gap-1 text-xs">
              <span>Average purchase price {formatMoney(position.averageCost, currency)}</span>
              <span>Current price {formatMoney(position.price, currency)}</span>
              <span>Return {formatPct(position.returnPct)}</span>
            </div>
          ) : null}
        </button>
      ))}
    </div>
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
            <span className="text-xs">
              <span className={pnlClass(position.unrealizedPnl)}>{formatMoney(position.unrealizedPnl, currency)}</span>
              <span className="text-muted-foreground"> · {(position.weight * 100).toFixed(1)}% of book</span>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
