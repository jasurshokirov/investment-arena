import { Suspense } from "react";
import { NewGameForm } from "@/components/arena/new-game-form";

export default function NewGamePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading setup…</div>}>
      <NewGameForm />
    </Suspense>
  );
}
