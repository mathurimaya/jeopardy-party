"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { launchGameAction } from "./actions";

/**
 * Launches the game, opens the TV display in a new tab and takes this tab to
 * the control panel. The tab is opened during the click itself, because
 * browsers block pop-ups opened after waiting for the server.
 */
export function LaunchButton({ gameId, gameName }: { gameId: string; gameName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function launch() {
    setError(null);
    const display = window.open("", "_blank");
    if (display) display.opener = null;

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof launchGameAction>>;
      try {
        result = await launchGameAction(gameId);
      } catch {
        display?.close();
        setError("The game couldn't be launched. Please try again.");
        return;
      }
      if (result.status === "signed_out") {
        display?.close();
        router.push("/sign-in");
        return;
      }
      if (result.status === "error") {
        display?.close();
        setError(result.message);
        return;
      }
      display?.location.replace(`/games/${gameId}/display`);
      router.push(`/games/${gameId}/control`);
    });
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={launch}
        disabled={pending}
        aria-label={`Launch ${gameName}`}
        className="rounded-xl bg-accent px-4 py-2 font-semibold text-background disabled:opacity-60"
      >
        {pending ? "Launching…" : "Launch"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
