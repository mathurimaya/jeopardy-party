"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteGameAction, duplicateGameAction, type GameActionState } from "./actions";

/** Duplicate and Delete for one game on My Games. Delete asks first. */
export function GameActions({ gameId, gameName }: { gameId: string; gameName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState<"duplicate" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(kind: "duplicate" | "delete", action: (id: string) => Promise<GameActionState>) {
    setError(null);
    setRunning(kind);
    startTransition(async () => {
      let result: GameActionState;
      try {
        result = await action(gameId);
      } catch {
        setError("Something went wrong. Please refresh the page and try again.");
        return;
      }
      if (result.status === "signed_out") router.push("/sign-in");
      else if (result.status === "error") setError(result.message);
    });
  }

  function remove() {
    const message = `Delete "${gameName}"? Its board is removed, and a game being played now stops. This can't be undone.`;
    if (window.confirm(message)) run("delete", deleteGameAction);
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="tertiary"
          size="sm"
          onClick={() => run("duplicate", duplicateGameAction)}
          disabled={pending}
          aria-label={`Duplicate ${gameName}`}
        >
          {pending && running === "duplicate" ? "Duplicating…" : "Duplicate"}
        </Button>
        <Button variant="tertiary" size="sm" onClick={remove} disabled={pending} aria-label={`Delete ${gameName}`}>
          {pending && running === "delete" ? "Deleting…" : "Delete"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
