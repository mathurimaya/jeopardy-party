"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteGameAction, duplicateGameAction, type GameActionState } from "./actions";

const BUTTON = "rounded-xl border border-muted/40 px-4 py-2 font-semibold hover:border-accent disabled:opacity-60";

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
        <button
          type="button"
          onClick={() => run("duplicate", duplicateGameAction)}
          disabled={pending}
          aria-label={`Duplicate ${gameName}`}
          className={BUTTON}
        >
          {pending && running === "duplicate" ? "Duplicating…" : "Duplicate"}
        </button>
        <button type="button" onClick={remove} disabled={pending} aria-label={`Delete ${gameName}`} className={BUTTON}>
          {pending && running === "delete" ? "Deleting…" : "Delete"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
