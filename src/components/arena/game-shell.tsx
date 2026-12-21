"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { GameView } from "@/lib/game/types";
import { formatMoney, formatPct, pnlClass } from "@/lib/format";

type GameContextValue = {
  game: GameView | null;
  error: string | null;
  loading: boolean;
  busy: boolean;
  refresh: () => Promise<void>;
  advance: () => Promise<void>;
  close: () => Promise<void>;
  trade: (input: { ticker: string; side: "buy" | "sell"; quantity?: number; notional?: number }) => Promise<void>;
};

const GameContext = createContext<GameContextValue | null>(null);

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error("Game context missing");
  return value;
}

const NAV = [
  { href: "", label: "Dashboard" },
  { href: "/markets", label: "Markets" },
  { href: "/news", label: "News" },
  { href: "/trading", label: "Trading" },
  { href: "/sam", label: "SAM Ltd." },
  { href: "/results", label: "Results" },
];

export function GameShell({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const gameId = params.id;
  const pathname = usePathname();
  const [game, setGame] = useState<GameView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/games/${gameId}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not load the competition.");
    setGame(payload.game);
    setError(null);
  }, [gameId]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/games/${gameId}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load the competition.");
        if (!cancelled) {
          setGame(payload.game);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the competition.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const advance = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${gameId}/advance`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not prepare the next session.");
      setGame(payload.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the next session.");
    } finally {
      setBusy(false);
    }
  }, [gameId]);

  const close = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/games/${gameId}/close`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not close the competition.");
      setGame(payload.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close the competition.");
    } finally {
      setBusy(false);
    }
  }, [gameId]);

  const trade = useCallback(
    async (input: { ticker: string; side: "buy" | "sell"; quantity?: number; notional?: number }) => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch(`/api/games/${gameId}/orders`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Order rejected.");
        setGame(payload.game);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Order rejected.");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [gameId],
  );

  const value = useMemo(
    () => ({ game, error, loading, busy, refresh, advance, close, trade }),
    [game, error, loading, busy, refresh, advance, close, trade],
  );

  return (
    <GameContext.Provider value={value}>
      <div className="min-h-screen pb-20 md:pb-0">
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div>
              <Link href="/" className="text-xs tracking-[0.2em] text-primary uppercase">
                AI Investment Arena
              </Link>
              <div className="text-lg font-semibold">{game?.name ?? "Loading desk"}</div>
              {game ? (
                <div className="text-xs text-muted-foreground">
                  Session {game.sessionIndex + 1} of {game.sessionCount} · {game.sessionDate} · {game.dataSource}
                </div>
              ) : null}
            </div>
            {game ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Equity</div>
                  <div>{formatMoney(game.equity, game.baseCurrency)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Return</div>
                  <div className={pnlClass(game.totalReturnPct)}>{formatPct(game.totalReturnPct)}</div>
                </div>
                {game.status === "active" ? (
                  <Button onClick={advance} disabled={busy}>
                    {busy ? "Preparing session…" : game.sessionIndex + 1 >= game.sessionCount ? "Close and score" : "Move to next day"}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          <nav className="mx-auto hidden max-w-7xl gap-1 px-4 pb-3 md:flex">
            {NAV.map((item) => {
              const href = `/games/${gameId}${item.href}`;
              const active = pathname === href;
              return (
                <Link
                  key={item.label}
                  href={href}
                  className={`rounded-md px-3 py-1.5 text-sm ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <div className="mx-auto max-w-7xl px-4 py-5">
          {loading ? <p className="text-sm text-muted-foreground">Loading the competition…</p> : null}
          {error ? <p className="mb-4 text-sm text-rose-400">{error}</p> : null}
          {busy && game?.status === "active" ? (
            <p className="mb-4 text-sm text-primary">Preparing the next session. You can leave this page; the desk keeps the work.</p>
          ) : null}
          {game?.dataNote ? <p className="mb-4 text-xs text-muted-foreground">{game.dataNote}</p> : null}
          {children}
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map((item) => {
            const href = `/games/${gameId}${item.href}`;
            const active = pathname === href;
            return (
              <Link key={item.label} href={href} className={`px-1 py-3 text-center text-[11px] ${active ? "text-primary" : "text-muted-foreground"}`}>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </GameContext.Provider>
  );
}
