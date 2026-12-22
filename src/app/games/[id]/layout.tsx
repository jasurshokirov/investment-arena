import { Suspense } from "react";
import { GameShell } from "@/components/arena/game-shell";
import { requireApprovedPage } from "@/lib/page-guard";

export const instant = false;

export default async function GameLayout({ children }: { children: React.ReactNode }) {
  await requireApprovedPage();
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading the desk…</div>}>
      <GameShell>{children}</GameShell>
    </Suspense>
  );
}
