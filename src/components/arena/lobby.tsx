"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SCENARIOS } from "@/lib/scenarios";

type GameRow = { id: string; name: string; status: string; scenario: string; session_index: number };

export function Lobby() {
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

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.24em] text-primary uppercase">AI Investment Arena</p>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-5xl">
            Compete against SAM Ltd. in a market you can actually audit.
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            Start from the latest available quotes, then trade a fictional future. You and SAM see the same
            public information. Prices move through a recorded return model, and every fill is written to the ledger.
          </p>
        </div>
        <Button nativeButton={false} render={<Link href="/new" />} size="lg">
          New competition
        </Button>
      </header>

      {loading ? <p className="text-sm text-muted-foreground">Loading your desk…</p> : null}
      {error ? <p className="text-sm text-rose-400">{error}</p> : null}

      {active ? (
        <Card>
          <CardHeader>
            <CardTitle>Active competition</CardTitle>
            <CardDescription>
              {active.name} · session {active.session_index + 1}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button nativeButton={false} render={<Link href={`/games/${active.id}`} />}>
              Return to the desk
            </Button>
          </CardContent>
        </Card>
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
    </main>
  );
}
