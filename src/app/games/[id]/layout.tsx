import { Suspense } from "react";
import { GameShell } from "@/components/arena/game-shell";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading the desk…</div>}>
      <GameShell>{children}</GameShell>
    </Suspense>
  );
}
