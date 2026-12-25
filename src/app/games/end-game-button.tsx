"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { END_GAME_CONFIRM } from "@/lib/game/end-game";
import { endGameAction, type GameActionState } from "./actions";

/** Runs `end` only if the host says yes. */
export function confirmEndGame(confirm: (question: string) => boolean, end: () => void): void {
  if (confirm(END_GAME_CONFIRM)) end();
}

/** End game for a live game on My Games, so it can be edited again. */
export function EndGameButton({ gameId, gameName }: { gameId: string; gameName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function end() {
    setError(null);
    startTransition(async () => {
      let result: GameActionState;
      try {
        result = await endGameAction(gameId);
      } catch {
        setError("Something went wrong. Please refresh the page and try again.");
        return;
      }
      if (result.status === "signed_out") router.push("/sign-in");
      else if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div className="space-y-1">
      <Button
        variant="danger"
        size="sm"
        onClick={() => confirmEndGame((question) => window.confirm(question), end)}
        disabled={pending}
        aria-label={`End game ${gameName}`}
      >
        {pending ? "Ending…" : "End game"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
