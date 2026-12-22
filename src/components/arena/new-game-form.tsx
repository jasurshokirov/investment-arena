"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { BENCHMARKS, PRESETS } from "@/lib/universe";
import { SCENARIOS, getScenario } from "@/lib/scenarios";
import { deskCopy, type UiLanguage } from "@/lib/i18n";

function addDays(start: string, sessions: number): string {
  const date = new Date(`${start}T00:00:00Z`);
  let left = sessions - 1;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return date.toISOString().slice(0, 10);
}

export function NewGameForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialScenario = params.get("scenario") || "ai-boom";
  const scenario = getScenario(initialScenario);
  const today = new Date().toISOString().slice(0, 10);

  const [mode, setMode] = useState<"quick" | "advanced">("quick");
  const [name, setName] = useState(`${scenario.name} desk`);
  const [scenarioId, setScenarioId] = useState(scenario.id);
  const [preset, setPreset] = useState(scenario.defaultUniverse);
  const [tickers, setTickers] = useState<string[]>(PRESETS[scenario.defaultUniverse].tickers);
  const [capital, setCapital] = useState(100000);
  const [currency, setCurrency] = useState<"USD" | "JPY">("USD");
  const [startDate, setStartDate] = useState(today);
  const [sessions, setSessions] = useState(10);
  const [volatility, setVolatility] = useState<"low" | "medium" | "high">("medium");
  const [eventIntensity, setEventIntensity] = useState<"low" | "medium" | "high">("medium");
  const [conditions, setConditions] = useState<"ai" | "manual">("ai");
  const [benchmark, setBenchmark] = useState(scenario.defaultBenchmark);
  const [maxPosition, setMaxPosition] = useState(35);
  const [fractional, setFractional] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ ticker: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [termsOpen, setTermsOpen] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const t = deskCopy(language);

  const endDate = useMemo(() => addDays(startDate, sessions), [startDate, sessions]);

  function applyScenario(id: string) {
    const next = getScenario(id);
    setScenarioId(next.id);
    setName(`${next.name} desk`);
    setPreset(next.defaultUniverse);
    setTickers(PRESETS[next.defaultUniverse].tickers);
    setBenchmark(next.defaultBenchmark);
  }

  async function search(value: string) {
    setQuery(value);
    if (value.trim().length < 1) {
      setResults([]);
      return;
    }
    const response = await fetch(`/api/search?q=${encodeURIComponent(value)}`);
    const payload = await response.json();
    setResults(payload.results ?? []);
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          scenario: scenarioId,
          tickers,
          startingCapital: currency === "JPY" ? capital : capital,
          baseCurrency: currency,
          startDate,
          endDate,
          volatility,
          eventIntensity,
          marketConditionsMode: conditions,
          benchmarkTicker: benchmark,
          maxPositionPct: maxPosition,
          allowFractional: fractional,
          language,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not start the competition.");
      router.push(`/games/${payload.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the competition.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.2em] text-primary uppercase">New competition</p>
          <h1 className="text-3xl font-semibold">Set the desk</h1>
        </div>
        <Button variant="ghost" nativeButton={false} render={<Link href="/" />}>
          Back
        </Button>
      </div>

      <div className="flex gap-2">
        <Button variant={mode === "quick" ? "default" : "outline"} onClick={() => setMode("quick")}>
          Quick start
        </Button>
        <Button variant={mode === "advanced" ? "default" : "outline"} onClick={() => setMode("advanced")}>
          Advanced
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Scenario</CardTitle>
          <CardDescription>Ready-made conditions, or override them in advanced setup.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-2">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Choose ${item.name}`}
              onClick={() => applyScenario(item.id)}
              className={`rounded-lg border px-3 py-3 text-left ${scenarioId === item.id ? "border-primary bg-primary/10" : "border-border"}`}
            >
              <div className="font-medium">{item.name}</div>
              <div className="text-xs text-muted-foreground">{item.description}</div>
            </button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Market universe</CardTitle>
          <CardDescription>Presets plus individual search. Two to sixteen names.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([key, value]) => (
              <Button
                key={key}
                variant={preset === key ? "default" : "outline"}
                onClick={() => {
                  setPreset(key);
                  setTickers(value.tickers);
                }}
              >
                {value.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {tickers.map((ticker) => (
              <button
                key={ticker}
                type="button"
                aria-label={`Remove ${ticker}`}
                className="rounded-full bg-secondary px-3 py-1 text-xs"
                onClick={() => setTickers((current) => current.filter((item) => item !== ticker))}
              >
                {ticker} ×
              </button>
            ))}
          </div>
          <Input aria-label="Search a ticker or company" value={query} onChange={(event) => search(event.target.value)} placeholder="Search a ticker or company" />
          {results.length > 0 ? (
            <div className="grid gap-1">
              {results.map((row) => (
                <button
                  key={row.ticker}
                  type="button"
                  aria-label={`Add ${row.ticker}`}
                  className="rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    setTickers((current) => (current.includes(row.ticker) || current.length >= 16 ? current : [...current, row.ticker]));
                    setQuery("");
                    setResults([]);
                  }}
                >
                  {row.ticker} · {row.name}
                </button>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {mode === "advanced" ? (
        <Card>
          <CardHeader>
            <CardTitle>Advanced settings</CardTitle>
            <CardDescription>AI-generated conditions are the default. You can still set the path by hand.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Game name">
              <Input aria-label="Game name" value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Starting capital">
              <Input aria-label="Starting capital" type="number" value={capital} onChange={(event) => setCapital(Number(event.target.value))} />
            </Field>
            <Field label="Currency">
              <select
                aria-label="Currency"
                className="h-8 rounded-lg border border-input bg-transparent px-2"
                value={currency}
                onChange={(event) => {
                  const next = event.target.value as "USD" | "JPY";
                  setCurrency(next);
                  setCapital(next === "JPY" ? 10000000 : 100000);
                }}
              >
                <option value="USD">USD</option>
                <option value="JPY">JPY</option>
              </select>
            </Field>
            <Field label="Start date">
              <Input aria-label="Start date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </Field>
            <Field label="Trading sessions">
              <Input aria-label="Trading sessions" type="number" min={3} max={40} value={sessions} onChange={(event) => setSessions(Number(event.target.value))} />
            </Field>
            <Field label="Volatility">
              <select aria-label="Volatility" className="h-8 rounded-lg border border-input bg-transparent px-2" value={volatility} onChange={(event) => setVolatility(event.target.value as "low" | "medium" | "high")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </Field>
            <Field label="Event intensity">
              <select aria-label="Event intensity" className="h-8 rounded-lg border border-input bg-transparent px-2" value={eventIntensity} onChange={(event) => setEventIntensity(event.target.value as "low" | "medium" | "high")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </Field>
            <Field label="Market conditions">
              <select aria-label="Market conditions" className="h-8 rounded-lg border border-input bg-transparent px-2" value={conditions} onChange={(event) => setConditions(event.target.value as "ai" | "manual")}>
                <option value="ai">AI-generated, with model fallback</option>
                <option value="manual">Scenario model only</option>
              </select>
            </Field>
            <Field label="Benchmark">
              <select aria-label="Benchmark" className="h-8 rounded-lg border border-input bg-transparent px-2" value={benchmark} onChange={(event) => setBenchmark(event.target.value)}>
                {BENCHMARKS.map((item) => (
                  <option key={item.ticker} value={item.ticker}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Max position %">
              <Input aria-label="Max position percent" type="number" value={maxPosition} onChange={(event) => setMaxPosition(Number(event.target.value))} />
            </Field>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <Label>Fractional shares</Label>
              <Switch checked={fractional} onCheckedChange={setFractional} />
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Quick start uses {currency} {capital.toLocaleString()}, {sessions} sessions ending {endDate}, medium volatility, and both SAM Ltd. and JAS CORP as rivals.
        </p>
      )}

      {error ? <p className="text-sm text-rose-400">{error}</p> : null}
      <Button size="lg" disabled={busy || tickers.length < 2} onClick={() => setLanguageOpen(true)}>
        {busy ? "Opening the session…" : "Open the first session"}
      </Button>
      <Dialog open={languageOpen} onOpenChange={setLanguageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose a language / 言語を選ぶ</DialogTitle>
            <DialogDescription>The desk will use this language after the game starts. ゲーム開始後のデスクはこの言語になります。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Button
              variant={language === "en" ? "default" : "outline"}
              onClick={() => {
                setLanguage("en");
                setLanguageOpen(false);
                setTermsOpen(true);
              }}
            >
              English
            </Button>
            <Button
              variant={language === "ja" ? "default" : "outline"}
              onClick={() => {
                setLanguage("ja");
                setLanguageOpen(false);
                setTermsOpen(true);
              }}
            >
              日本語
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={termsOpen} onOpenChange={setTermsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("beforeSession")}</DialogTitle>
            <DialogDescription>{t("termsBody")}</DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={acceptedTerms} onCheckedChange={(checked) => setAcceptedTerms(checked === true)} aria-label={t("agreeTerms")} />
            <span>
              {language === "ja" ? (
                <>
                  <Link className="underline" href="/terms">
                    {t("terms")}
                  </Link>
                  と
                  <Link className="underline" href="/privacy">
                    {t("privacy")}
                  </Link>
                  に同意します。これが教育目的のフィクションのゲームであることを理解しています。
                </>
              ) : (
                <>
                  I agree to the{" "}
                  <Link className="underline" href="/terms">
                    terms
                  </Link>{" "}
                  and{" "}
                  <Link className="underline" href="/privacy">
                    privacy policy
                  </Link>
                  . I understand this is a fictional educational game.
                </>
              )}
            </span>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTermsOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              disabled={!acceptedTerms || busy}
              onClick={() => {
                setTermsOpen(false);
                void start();
              }}
            >
              {t("agreeAndStart")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
