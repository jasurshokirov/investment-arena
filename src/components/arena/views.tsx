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
import { deskCopy } from "@/lib/i18n";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function DashboardView() {
  const { game } = useGame();
  const [showProgression, setShowProgression] = useState(false);
  if (!game) return null;
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
  const rivalsOpen = game.sessionIndex > 0;
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("sessionAnalysis")}</CardTitle>
          <CardDescription>{t("sessionAnalysisHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>{t("sessionCashInvested", { current: game.sessionIndex + 1, total: game.sessionCount, cash: formatMoney(game.cash, game.baseCurrency), invested: formatMoney(game.invested, game.baseCurrency) })}</p>
          <p>{t("holdings")}: {game.positions.length ? game.positions.map((position) => `${position.ticker} ${(position.weight * 100).toFixed(1)}%`).join(", ") : t("none")}.</p>
          <p>{t("newsLabel")}: {game.events.map((event) => presentMarketText(event.headline)).join(" · ") || t("noHeadlines")}</p>
          <p className="text-muted-foreground">{presentMarketText(String(game.macro.summary ?? t("sharedInfo")))}</p>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label={t("totalEquity")} value={formatMoney(game.equity, game.baseCurrency)} />
        <Stat label={t("availableCash")} value={formatMoney(game.cash, game.baseCurrency)} />
        <Stat label={t("drawdown")} value={formatPct(-drawdownFromCurve(game.equityCurve.map((point) => point.player)))} />
        <Stat label={t("unrealized")} value={formatMoney(game.unrealizedPnl, game.baseCurrency)} tone={game.unrealizedPnl} />
        <Stat label={t("todayPnl")} value={formatMoney(game.dailyPnl, game.baseCurrency)} tone={game.dailyPnl} />
        <Stat label={t("totalReturn")} value={formatPct(game.totalReturnPct)} tone={game.totalReturnPct} />
      </div>
      {rivalsOpen ? (
        <div>
          <Button variant="outline" onClick={() => setShowProgression((open) => !open)}>
            {showProgression ? t("hideProgression") : t("seeProgression")}
          </Button>
          {showProgression ? (
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <Stat label={t("you")} value={formatMoney(game.equity, game.baseCurrency)} hint={`${formatPct(game.totalReturnPct)} · ${t("cash")} ${formatMoney(game.cash, game.baseCurrency)}`} tone={game.totalReturnPct} />
              <Stat label="SAM Ltd." value={formatMoney(game.sam.equity, game.baseCurrency)} hint={`${formatPct(game.sam.totalReturnPct)} · ${t("cash")} ${formatMoney(game.sam.cash, game.baseCurrency)}`} tone={game.sam.totalReturnPct} />
              <Stat label="JAS CORP" value={formatMoney(game.jas.equity, game.baseCurrency)} hint={`${formatPct(game.jas.totalReturnPct)} · ${t("cash")} ${formatMoney(game.jas.cash, game.baseCurrency)}`} tone={game.jas.totalReturnPct} />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("rivalsAfterFirst")}</p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("performance")}</CardTitle>
          <CardDescription>{rivalsOpen ? t("performanceRivals") : t("performanceSolo")}</CardDescription>
        </CardHeader>
        <CardContent>
          <EquityChart points={game.equityCurve} showRivals={rivalsOpen} />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("openPositions")}</CardTitle>
          </CardHeader>
          <CardContent>
            <HoldingsTable currency={game.baseCurrency} positions={game.positions} empty={t("noPositionsTrade")} language={game.language} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("sessionTape")}</CardTitle>
            <CardDescription>{presentMarketText(String(game.macro.summary ?? t("sharedInfo")))}</CardDescription>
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
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
  const active = game.prices.find((row) => row.ticker === (selected ?? game.prices[0]?.ticker));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <Card>
        <CardHeader>
          <CardTitle>{t("watchlist")}</CardTitle>
          <CardDescription>{t("watchlistHint")}</CardDescription>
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
                    ? `${row.name} · ${t("benchmark")}`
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
            <CardTitle>{active ? `${active.ticker} · ${formatMoney(active.close, game.baseCurrency)}` : t("chart")}</CardTitle>
            <CardDescription>
              {active ? (
                <>
                  {active.name} · {active.sector}{" "}
                  <span className={pnlClass(active.changePct)}>{formatPct(active.changePct)}</span>
                </>
              ) : (
                t("selectName")
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>{active ? <PriceChart bars={chartBars(active)} currency={game.baseCurrency} language={game.language} /> : null}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{active ? t("nameNews", { ticker: active.ticker }) : t("news")}</CardTitle>
            <CardDescription>{t("nameNewsHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs tracking-[0.16em] text-primary uppercase">{t("companyNews")}</p>
            {companyNews(game.events, active?.ticker).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noCompanyNews")}</p>
            ) : (
              companyNews(game.events, active?.ticker).map((event) => (
                <div key={event.id}>
                  <div className="font-medium">{presentMarketText(event.headline)}</div>
                  <div className="text-xs text-muted-foreground">{presentMarketText(event.summary)}</div>
                </div>
              ))
            )}
            <p className="text-xs tracking-[0.16em] text-primary uppercase">{t("marketNews")}</p>
            {marketNews(game.events).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noHeadlines")}</p>
            ) : (
              marketNews(game.events).map((event) => (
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

function companyNews(
  events: { id: string; scope: string; headline: string; summary: string; exposures: { ticker: string; exposure: number }[] }[],
  ticker?: string,
) {
  if (!ticker) return [];
  return events.filter(
    (event) =>
      event.scope === "company" &&
      (event.headline.includes(ticker) || event.exposures.some((row) => row.ticker === ticker && row.exposure >= 0.8)),
  );
}

function marketNews(events: { id: string; scope: string; headline: string; summary: string }[]) {
  return events.filter((event) => event.scope !== "company");
}

export function NewsView() {
  const { game } = useGame();
  if (!game) return null;
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("sessionBrief")}</CardTitle>
          <CardDescription>{presentMarketText(String(game.macro.summary ?? ""))}</CardDescription>
        </CardHeader>
      </Card>
      {game.events.length === 0 ? <p className="text-sm text-muted-foreground">{t("noHeadlines")}</p> : null}
      {[...game.events.filter((event) => event.scope === "company"), ...game.events.filter((event) => event.scope !== "company")].map((event) => (
        <Card key={event.id}>
          <CardHeader>
            <CardTitle>{presentMarketText(event.headline)}</CardTitle>
            <CardDescription>
              {game.sessionDate} · {event.category} · {event.sentiment === "positive" ? t("supportive") : event.sentiment === "negative" ? t("pressure") : t("mixed")} · {t(event.durationSessions === 1 ? "inFocus" : "inFocusPlural", { count: event.durationSessions })}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <p>{presentMarketText(event.summary)}</p>
            <p className="text-sm text-muted-foreground">
              {t("mostExposed")}: {event.exposures.filter((row) => Math.abs(row.exposure) >= 0.4).map((row) => row.ticker).join(", ") || t("broadMarket")}
            </p>
            <p className="text-xs text-muted-foreground">{t("estimatedImpact")} {formatPct(event.magnitude * 100)}</p>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader>
          <CardTitle>{t("fundamentals")}</CardTitle>
          <CardDescription>{t("fundamentalsHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {game.fundamentals.map((row) => (
            <div key={row.ticker} className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm md:grid-cols-5">
              <span className="font-medium">{row.ticker}</span>
              <span>{t("growth")} {formatPct(row.revenueGrowth * 100)}</span>
              <span>{t("opMargin")} {formatPct(row.operatingMargin * 100)}</span>
              <span>P/E {row.peRatio.toFixed(1)}</span>
              <span>{t("revision")} {formatPct(row.analystRevision * 100)}</span>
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
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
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
          <CardTitle>{t("orderTicket")}</CardTitle>
          <CardDescription>{t("orderHint", { cash: formatMoney(game.cash, game.baseCurrency) })}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("ticker")}</span>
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
              {t("buy")}
            </Button>
            <Button variant={side === "sell" ? "default" : "outline"} onClick={() => setSide("sell")}>
              {t("sell")}
            </Button>
          </div>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("quantity")}</span>
            <Input aria-label={t("quantity")} value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder={t("sharesPlaceholder")} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">{t("orCash")}</span>
            <Input aria-label="Cash amount" value={notional} onChange={(event) => setNotional(event.target.value)} placeholder={game.baseCurrency} />
          </label>
          <Button className="w-full" disabled={busy || game.status !== "active" || !current || estimatedQty <= 0} onClick={() => setPreview(true)}>
            {t("reviewOrder")}
          </Button>
          {preview ? (
            <div className="rounded-lg border border-border p-3 text-sm">
              <div className="mb-3 font-medium">
                {side === "buy" ? t("buy") : t("sell")} {current}
              </div>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">{t("quantity")}</dt>
                <dd>{formatQty(estimatedQty)}</dd>
                <dt className="text-muted-foreground">{t("referencePrice")}</dt>
                <dd>{selected ? formatMoney(selected.close, game.baseCurrency) : "—"}</dd>
                <dt className="text-muted-foreground">{t("estimatedFill")}</dt>
                <dd>{formatMoney(estimatedValue, game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">{t("slippage")}</dt>
                <dd>{formatMoney(Math.abs(estimatedValue - estimatedQty * (selected?.close ?? 0)), game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">{t("cashAfter")}</dt>
                <dd>{formatMoney(estimatedCash, game.baseCurrency)}</dd>
                <dt className="text-muted-foreground">{t("positionAfter")}</dt>
                <dd>{nextWeight.toFixed(1)}%</dd>
              </dl>
              {overLimit ? (
                <p className="mt-3 text-rose-400">{t("overLimit", { limit: game.maxPositionPct })}</p>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">{t("ledgerNote")}</p>
              )}
              <div className="mt-3 flex gap-2">
                <Button variant="outline" onClick={() => setPreview(false)}>
                  {t("cancel")}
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
                        setResult(t("filled", { side: side === "buy" ? t("buy") : t("sell"), ticker: current }));
                        setQuantity("");
                        setNotional("");
                        setPreview(false);
                      })
                      .catch(() => setPreview(false));
                  }}
                >
                  {busy ? t("sending") : t("confirmOrder")}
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
            <CardTitle>{t("positions")}</CardTitle>
          </CardHeader>
          <CardContent>
            <PositionList currency={game.baseCurrency} positions={game.positions} empty={t("noOpenPositions")} language={game.language} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("yourFills")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {game.orders.filter((order) => order.participant === "player").length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noOrders")}</p>
            ) : (
              game.orders
                .filter((order) => order.participant === "player")
                .map((order) => (
                  <div key={order.id} className="flex justify-between text-sm">
                    <span>
                      {order.side === "buy" ? t("buy") : t("sell")} {formatQty(order.quantity)} {order.ticker}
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
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
  if (game.sessionIndex === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("rivals")}</CardTitle>
          <CardDescription>{t("rivalsLocked")}</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {game.jas.joined ? (
        <RivalBook gameId={game.id} currency={game.baseCurrency} rival={game.jas} note={t("jasNote")} language={game.language} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>JAS CORP</CardTitle>
            <CardDescription>{t("jasMissing")}</CardDescription>
          </CardHeader>
        </Card>
      )}
      <RivalBook gameId={game.id} currency={game.baseCurrency} rival={game.sam} note={t("samNote")} language={game.language} />
    </div>
  );
}

function RivalBook({
  gameId,
  currency,
  rival,
  note,
  language,
}: {
  gameId: string;
  currency: string;
  rival: { name: string; cash: number; equity: number; totalReturnPct: number; positions: { ticker: string; quantity: number; marketValue: number; unrealizedPnl: number; weight: number }[]; actions: { decisionId: string; ticker: string; side: string; quantity: number; allocationPct: number; positionAfterPct: number; risk: string }[] };
  note: string;
  language: "en" | "ja";
}) {
  const t = deskCopy(language === "ja" ? "ja" : "en");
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
        <Stat label={`${rival.name} ${t("equity")}`} value={formatMoney(rival.equity, currency)} />
        <Stat label={`${rival.name} ${t("returnLabel")}`} value={formatPct(rival.totalReturnPct)} tone={rival.totalReturnPct} />
        <Stat label={`${rival.name} ${t("cash")}`} value={formatMoney(rival.cash, currency)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("holdingsOf", { name: rival.name })}</CardTitle>
          <CardDescription>{note}</CardDescription>
        </CardHeader>
        <CardContent>
          <PositionList currency={currency} positions={rival.positions} empty={t("holdingCash", { name: rival.name })} language={language} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("thisSession", { name: rival.name })}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {rival.actions.length === 0 ? <p className="text-sm text-muted-foreground">{t("notActed", { name: rival.name })}</p> : null}
          {rival.actions.map((action, index) => {
            const key = `${action.decisionId}-${action.ticker}-${action.side}-${index}`;
            return (
            <div key={key} className="rounded-lg border border-border p-3">
              <div className="text-xs tracking-[0.16em] text-primary uppercase">
                {rival.name} · {action.side === "hold" ? t("noOrder") : t("orderExecuted")}
              </div>
              <div className="mt-1 text-lg font-semibold">
                {action.side === "hold" ? t("heldCash") : `${action.side === "buy" ? t("buy") : t("sell")} ${action.ticker}`}
              </div>
              {action.side === "hold" ? null : (
                <div className="text-sm text-muted-foreground">
                  {action.side === "sell" ? t("sold") : t("allocated")} {action.allocationPct.toFixed(1)}%
                  {action.side === "sell" ? ` ${t("ofPosition")}` : ` ${t("ofEquity")}`} · {t("positionAfterTrade")} {action.positionAfterPct.toFixed(1)}%
                </div>
              )}
              <Button className="mt-2" variant="outline" onClick={() => explain(action.decisionId, key)}>
                {openKey === key ? t("hideExplanation") : t("seeThisAction")}
              </Button>
              {openKey === key && detail ? (
                <div className="mt-3 space-y-1 text-sm">
                  <p>{action.side.toUpperCase()} {action.ticker}{action.quantity ? ` · ${action.quantity}` : ""}</p>
                  <p>{presentMarketText(detail.summary)}</p>
                  <p className="text-muted-foreground">{presentMarketText(detail.thesis)}</p>
                  <p>{t("catalyst")}: {detail.expectedCatalyst}</p>
                  <p>{t("mainRisk")}: {detail.risks?.[0] ?? action.risk}</p>
                  <p>{t("invalidation")}: {detail.invalidation}</p>
                  <p>{t("confidence")}: {(detail.confidence * 100).toFixed(0)}%</p>
                  <p>{t("source")}: {detail.source === "model" ? t("deskResearch") : t("deskPolicy")}</p>
                  {detail.marketConditions ? <p>{t("market")}: {presentMarketText(detail.marketConditions)}</p> : null}
                  {detail.bullCase?.length ? <p>{t("bullCase")}: {detail.bullCase.join("; ")}</p> : null}
                  {detail.bearCase?.length ? <p>{t("bearCase")}: {detail.bearCase.join("; ")}</p> : null}
                  {detail.portfolioImplications ? <p>{t("portfolio")}: {detail.portfolioImplications}</p> : null}
                  {detail.evidence?.length ? <p>{t("evidence")}: {detail.evidence.join("; ")}</p> : null}
                  {detail.risks?.length ? <p>{t("risks")}: {detail.risks.join("; ")}</p> : null}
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
  const t = deskCopy(game.language === "ja" ? "ja" : "en");
  if (!game.results) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("stillOpen")}</CardTitle>
          <CardDescription>{t("stillOpenHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button disabled={busy} onClick={close}>
            {t("closeAndScore")}
          </Button>
        </CardContent>
      </Card>
    );
  }
  const jas = game.results.jas;
  const rows = [
    [t("finalValue"), formatMoney(game.results.player.finalEquity, game.baseCurrency), formatMoney(game.results.sam.finalEquity, game.baseCurrency), jas ? formatMoney(jas.finalEquity, game.baseCurrency) : "—"],
    [t("totalReturn"), formatPct(game.results.player.totalReturnPct), formatPct(game.results.sam.totalReturnPct), jas ? formatPct(jas.totalReturnPct) : "—"],
    [t("maxDrawdown"), formatPct(-game.results.player.maxDrawdownPct), formatPct(-game.results.sam.maxDrawdownPct), jas ? formatPct(-jas.maxDrawdownPct) : "—"],
    [t("riskScore"), riskLabel(game.results.player), riskLabel(game.results.sam), jas ? riskLabel(jas) : "—"],
    [t("returnComponent"), componentLabel(game.results.player.returnScore), componentLabel(game.results.sam.returnScore), jas ? componentLabel(jas.returnScore) : "—"],
    [t("drawdownComponent"), componentLabel(game.results.player.drawdownScore), componentLabel(game.results.sam.drawdownScore), jas ? componentLabel(jas.drawdownScore) : "—"],
    [t("benchmarkComponent"), componentLabel(game.results.player.benchmarkScore), componentLabel(game.results.sam.benchmarkScore), jas ? componentLabel(jas.benchmarkScore) : "—"],
    [t("benchmarkRelative"), formatPct(game.results.player.benchmarkRelativePct ?? 0), formatPct(game.results.sam.benchmarkRelativePct ?? 0), jas ? formatPct(jas.benchmarkRelativePct ?? 0) : "—"],
    [t("combinedScore"), game.results.player.combined.toFixed(1), game.results.sam.combined.toFixed(1), jas ? jas.combined.toFixed(1) : "—"],
  ];
  const ranking = [
    { name: t("you"), score: game.results.player.combined },
    { name: "SAM Ltd.", score: game.results.sam.combined },
    { name: "JAS CORP", score: jas?.combined ?? 0 },
  ].sort((a, b) => b.score - a.score);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{game.results.winner === "Tie" ? t("tie") : t("wins", { name: game.results.winner === "You" ? t("you") : game.results.winner })}</CardTitle>
        <CardDescription>{t("scoreHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <EquityChart points={game.equityCurve} />
        <div className="text-sm">
          {t("ranking")}: {ranking.map((row, index) => `${index + 1}. ${row.name} (${row.score.toFixed(1)})`).join(" · ")}
        </div>
        {rows.map((row) => (
          <div key={row[0]} className="rounded-lg bg-muted/40 px-3 py-2">
            <div className="text-xs text-muted-foreground">{row[0]}</div>
            <div className="mt-1 grid gap-1 text-sm sm:grid-cols-3">
              <span>{t("you")} · {row[1]}</span>
              <span>SAM Ltd. · {row[2]}</span>
              <span>JAS CORP · {row[3]}</span>
            </div>
          </div>
        ))}
        {game.results.analysis ? (
          <div className="space-y-1 text-sm">
            <p className="font-medium">{t("yourReview")}</p>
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
          <p className="font-medium">{t("yourTrades")}</p>
          {game.orders.filter((order) => order.participant === "player").map((order) => (
            <p key={order.id}>
              {order.side === "buy" ? t("buy") : t("sell")} {formatQty(order.quantity)} {order.ticker}
              {order.price == null ? "" : ` ${t("atPrice")} ${formatMoney(order.price, game.baseCurrency)}`}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} render={<Link href="/new" />}>{t("startNew")}</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>{t("returnLobby")}</Button>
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
  language = "en",
}: {
  positions: { ticker: string; name: string; quantity: number; averageCost: number; price: number; marketValue: number; unrealizedPnl: number; returnPct: number; weight: number }[];
  currency: string;
  empty: string;
  language?: "en" | "ja";
}) {
  const t = deskCopy(language === "ja" ? "ja" : "en");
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
            <span>{formatQty(position.quantity)} {t("shares")}</span>
            <span className={pnlClass(position.unrealizedPnl)}>{formatMoney(position.unrealizedPnl, currency)}</span>
            <span>{(position.weight * 100).toFixed(1)}% {t("ofBook")}</span>
          </div>
          {open === position.ticker ? (
            <div className="mt-2 grid gap-1 text-xs">
              <span>{t("avgPrice")} {formatMoney(position.averageCost, currency)}</span>
              <span>{t("currentPrice")} {formatMoney(position.price, currency)}</span>
              <span>{t("returnWord")} {formatPct(position.returnPct)}</span>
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
  language = "en",
}: {
  positions: { ticker: string; quantity: number; marketValue: number; unrealizedPnl: number; weight: number }[];
  currency: string;
  empty: string;
  language?: "en" | "ja";
}) {
  const t = deskCopy(language === "ja" ? "ja" : "en");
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
              <span className="text-muted-foreground"> · {(position.weight * 100).toFixed(1)}% {t("ofBook")}</span>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
