"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GameView } from "@/lib/game/types";
import { formatMoney, formatPct, pnlClass, presentMarketText } from "@/lib/format";

type GameContextValue = {
  game: GameView | null;
  error: string | null;
  loading: boolean;
  busy: boolean;
  refresh: () => Promise<void>;
  advance: () => Promise<void>;
  close: () => Promise<void>;
  trade: (input: { ticker: string; side: "buy" | "sell"; quantity?: number; notional?: number; clientOrderId?: string }) => Promise<void>;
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
  { href: "/sam", label: "Rivals" },
  { href: "/results", label: "Results" },
];

export function GameShell({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const gameId = params.id;
  const pathname = usePathname();
  const router = useRouter();
  const [game, setGame] = useState<GameView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<"order" | "advance" | "other" | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);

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
    setPending("advance");
    setError(null);
    try {
      const response = await fetch(`/api/games/${gameId}/advance`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fromSessionIndex: game?.sessionIndex }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not prepare the next session.");
      setGame(payload.game);
      if (payload.game?.status === "completed") router.push(`/games/${gameId}/results`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the next session.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }, [game, gameId, router]);

  const close = useCallback(async () => {
    setBusy(true);
    setPending("other");
    try {
      const response = await fetch(`/api/games/${gameId}/close`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not close the competition.");
      setGame(payload.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close the competition.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }, [gameId]);

  const trade = useCallback(
    async (input: { ticker: string; side: "buy" | "sell"; quantity?: number; notional?: number; clientOrderId?: string }) => {
      setBusy(true);
      setPending("order");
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
        setPending(null);
      }
    },
    [gameId],
  );

  async function endAndStartNew() {
    setBusy(true);
    setError(null);
    try {
      if (game?.status === "active" || game?.status === "advancing") {
        const response = await fetch(`/api/games/${gameId}/close`, { method: "POST" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not end the competition.");
      }
      router.push("/new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start a new competition.");
      setBusy(false);
      setConfirmNew(false);
    }
  }

  const value = useMemo(
    () => ({ game, error, loading, busy, refresh, advance, close, trade }),
    [game, error, loading, busy, refresh, advance, close, trade],
  );

  return (
    <GameContext.Provider value={value}>
      <div className="min-h-screen pb-24 md:pb-0">
        <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xs tracking-[0.2em] text-primary uppercase">AI Investment Arena</p>
                <div className="text-lg font-semibold">{game?.name ?? "Loading desk"}</div>
                {game ? (
                  <div className="text-xs text-muted-foreground">
                    Session {game.sessionIndex + 1} of {game.sessionCount} · {game.sessionDate} · vs SAM Ltd. and JAS CORP
                  </div>
                ) : null}
              </div>
              {game ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <div className="mr-2">
                    <div className="text-xs text-muted-foreground">Your equity</div>
                    <div>
                      {formatMoney(game.equity, game.baseCurrency)}{" "}
                      <span className={pnlClass(game.totalReturnPct)}>{formatPct(game.totalReturnPct)}</span>
                    </div>
                  </div>
                  <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
                    Exit desk
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => setConfirmNew(true)}>
                    New competition
                  </Button>
                  {game.status === "active" ? (
                    <Button onClick={advance} disabled={busy}>
                      {pending === "advance" ? "Preparing…" : game.sessionIndex + 1 >= game.sessionCount ? "Finish and score" : "Next day"}
                    </Button>
                  ) : (
                    <Button nativeButton={false} render={<Link href={`/games/${gameId}/results`} />}>
                      View results
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
            <nav className="hidden gap-1 md:flex" aria-label="Competition sections">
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
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-4 py-5">
          {loading ? <p className="text-sm text-muted-foreground">Loading the competition…</p> : null}
          {error ? <p className="mb-4 text-sm text-rose-400">{error}</p> : null}
          {pending === "advance" && game?.status === "active" ? (
            <p className="mb-4 text-sm text-primary">Preparing the next session. Exit desk keeps this competition saved.</p>
          ) : null}
          {pending === "order" ? <p className="mb-4 text-sm text-primary">Sending the order…</p> : null}
          {game?.dataNote ? <p className="mb-4 text-xs text-muted-foreground">{presentMarketText(game.dataNote)}</p> : null}
          {game?.status === "completed" ? (
            <div className="mb-4 flex flex-wrap gap-2">
              <Button nativeButton={false} render={<Link href="/new" />}>
                Start a new competition
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
                Back to lobby
              </Button>
            </div>
          ) : null}
          {children}
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Competition sections">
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

      <Dialog open={confirmNew} onOpenChange={setConfirmNew}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a new competition?</DialogTitle>
            <DialogDescription>
              This ends the current competition and saves the final score against SAM Ltd. and JAS CORP. Exit desk leaves the competition open so you can return to it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmNew(false)}>
              Keep playing
            </Button>
            <Button disabled={busy} onClick={endAndStartNew}>
              End and start new
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GameContext.Provider>
  );
}
