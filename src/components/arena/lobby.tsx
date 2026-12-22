"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SCENARIOS } from "@/lib/scenarios";

type GameRow = { id: string; name: string; status: string; scenario: string; session_index: number };

export function Lobby() {
  const router = useRouter();
  const [games, setGames] = useState<GameRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/games")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load competitions.");
        setGames(payload.games);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load competitions."))
      .finally(() => setLoading(false));
  }, []);

  const active = games.find((game) => game.status === "active" || game.status === "advancing");
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  async function endAndStartNew() {
    if (!active) return;
    setEnding(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${active.id}/close`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not end the competition.");
      router.push("/new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end the competition.");
      setEnding(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.24em] text-primary uppercase">AI Investment Arena</p>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-5xl">
            Compete against SAM Ltd. and JAS CORP in a market you can actually audit.
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            Start from the latest available quotes, then trade a fictional future. You, SAM Ltd., and JAS CORP see the same
            public information. Prices move through a recorded return model, and every fill is written to the ledger.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button nativeButton={false} render={<Link href="/privacy" />} variant="outline">
            Privacy
          </Button>
          <Button nativeButton={false} render={<Link href="/terms" />} variant="outline">
            Terms
          </Button>
          <Button nativeButton={false} render={<Link href="/new" />} size="lg">
            New competition
          </Button>
        </div>
      </header>

      {loading ? <p className="text-sm text-muted-foreground">Loading your desk…</p> : null}
      {!loading && games.length === 0 ? <p className="text-sm text-muted-foreground">No competitions yet. Start one from a scenario below.</p> : null}
      {error ? <p className="text-sm text-rose-400">{error}</p> : null}

      {active ? (
        <Card>
          <CardHeader>
            <CardTitle>Active competition</CardTitle>
            <CardDescription>
              {active.name} · session {active.session_index + 1}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link href={`/games/${active.id}`} />}>
              Return to Active Game
            </Button>
            <Button variant="outline" disabled={ending} onClick={() => setConfirmEnd(true)}>
              End and start new
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {games.filter((game) => game.status === "completed").length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Completed competitions</h2>
          {games
            .filter((game) => game.status === "completed")
            .map((game) => (
              <div key={game.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                <span>{game.name}</span>
                <Button variant="outline" nativeButton={false} render={<Link href={`/games/${game.id}/results`} />}>
                  View results
                </Button>
              </div>
            ))}
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {SCENARIOS.map((scenario) => (
          <Link key={scenario.id} href={`/new?scenario=${scenario.id}`} className="block">
            <Card className="h-full transition-colors hover:bg-accent/40">
              <CardHeader>
                <CardTitle>{scenario.name}</CardTitle>
                <CardDescription>{scenario.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </section>

      <p className="text-xs leading-5 text-muted-foreground">
        This is a personal simulator. It does not place real orders, connect to a broker, or predict actual future prices.
        Simulated decisions are not investment advice.
      </p>

      <Dialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End this competition?</DialogTitle>
            <DialogDescription>
              The current book will be scored against SAM Ltd. and JAS CORP, then you can set up a new competition.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmEnd(false)}>
              Keep playing
            </Button>
            <Button disabled={ending} onClick={endAndStartNew}>
              {ending ? "Ending…" : "End and start new"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
