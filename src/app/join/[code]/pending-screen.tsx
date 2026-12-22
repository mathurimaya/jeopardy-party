"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { KeepOpenTip } from "@/components/player/keep-open-tip";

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
    <div role="status" className="flex flex-col gap-4 text-center">
      {gameTitle && <p className="break-words text-phone-body text-text-soft">{gameTitle}</p>}
      <h1 className="text-[2.5rem] leading-none">Waiting for the host to confirm</h1>
      <p className="text-phone-body">
        That name is already in the game. Ask the host to let this phone take over.
      </p>
      <KeepOpenTip />
    </div>
  );
}
