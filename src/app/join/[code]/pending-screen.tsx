"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often a waiting phone asks whether the host has decided. */
const POLL_MS = 2500;

/** Shown to a new phone until the host confirms or denies it. */
export function PendingScreen({ gameTitle }: { gameTitle: string }) {
  const router = useRouter();
  useEffect(() => {
    // Re-runs the server page, which picks the screen from the request's status.
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <div role="status" className="space-y-4 rounded-2xl border border-muted/30 p-6">
      {gameTitle && <p className="break-words text-muted">{gameTitle}</p>}
      <h1 className="text-2xl font-bold">Waiting for the host to confirm</h1>
      <p className="text-lg">That name is already in the game. Ask the host to let this phone take over.</p>
    </div>
  );
}
