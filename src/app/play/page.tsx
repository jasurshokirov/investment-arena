"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

async function enterArena(invite: string) {
  const response = await fetch("/api/access", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ invite }),
  });
  if (response.ok) return;
  if (response.status === 401 && !invite) {
    throw new Error("Open the full invite link from the Arena owner. No account is needed.");
  }
  const payload = await response.json().catch(() => null);
  throw new Error(payload?.error || "Could not open the Arena. Reload to try again.");
}

export default function PlayPage() {
  const request = useRef<Promise<void> | null>(null);
  const [message, setMessage] = useState("Opening the desk…");
  useEffect(() => {
    let active = true;
    // The part after # stays in the browser until this first-party request.
    request.current ??= enterArena(window.location.hash.slice(1));
    request.current.then(
      () => {
        if (active) window.location.replace("/");
      },
      (error: Error) => {
        if (active) setMessage(error.message);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>AI Investment Arena</CardTitle>
          <CardDescription role="status">{message}</CardDescription>
        </CardHeader>
      </Card>
    </main>
  );
}
