"use client";

import { useState } from "react";
import { parseAmount, scoreAdjustment } from "@/lib/game/control";
import type { GameEvent } from "@/lib/game/engine";
import { formatValue } from "@/lib/games/format";

/** Resolves true once the server has accepted the event. */
type Adjust = (event: GameEvent) => Promise<boolean>;
type Player = { readonly id: string; readonly name: string; readonly score: number };

/** HOST ONLY: every player's score, which the host can change at any time. */
export function ControlScoresPanel({
  players,
  lockedOutPlayerIds,
  pending,
  onAdjust,
  onRemove,
}: {
  players: readonly Player[];
  lockedOutPlayerIds: readonly string[];
  pending: boolean;
  onAdjust: Adjust;
  onRemove: (playerId: string, name: string) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">Players ({players.length})</h2>
      {players.length === 0 && <p className="text-muted">No one has joined yet.</p>}
      <ul className="space-y-2">
        {players.map((player) => (
          <ScoreRow
            key={player.id}
            player={player}
            answered={lockedOutPlayerIds.includes(player.id)}
            pending={pending}
            onAdjust={onAdjust}
            onRemove={onRemove}
          />
        ))}
      </ul>
    </section>
  );
}

function ScoreRow({
  player,
  answered,
  pending,
  onAdjust,
  onRemove,
}: {
  player: Player;
  answered: boolean;
  pending: boolean;
  onAdjust: Adjust;
  onRemove: (playerId: string, name: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const amount = parseAmount(draft);
  const button = "rounded-lg border border-muted/40 px-3 py-1 font-semibold disabled:opacity-40";

  async function adjust(operation: "set" | "add" | "subtract") {
    const event = scoreAdjustment(player.id, operation, draft);
    // A refused change keeps what was typed, so it can be sent again.
    if (event && (await onAdjust(event))) setDraft("");
  }

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-muted/30 px-4 py-2">
      <span className="min-w-0 flex-1 font-semibold break-words">{player.name}</span>
      {answered && <span className="text-sm text-muted">answered</span>}
      <span className="font-mono">{formatValue(player.score)}</span>
      {/* No form: Enter would have to guess between Set and Add. */}
      <span className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={`Amount for ${player.name}`}
          aria-invalid={draft.trim() !== "" && amount === null}
          placeholder="Amount"
          autoComplete="off"
          className="w-28 rounded-lg border border-muted/40 bg-transparent px-2 py-1 aria-invalid:border-accent"
        />
        <button
          type="button"
          className={button}
          disabled={pending || amount === null}
          aria-label={`Set ${player.name}'s score`}
          onClick={() => adjust("set")}
        >
          Set
        </button>
        <button
          type="button"
          className={button}
          disabled={pending || amount === null}
          aria-label={`Add to ${player.name}'s score`}
          onClick={() => adjust("add")}
        >
          Add
        </button>
        <button
          type="button"
          className={button}
          disabled={pending || amount === null}
          aria-label={`Subtract from ${player.name}'s score`}
          onClick={() => adjust("subtract")}
        >
          Subtract
        </button>
      </span>
      <button
        type="button"
        className="text-sm text-muted underline hover:text-accent disabled:opacity-40"
        disabled={pending}
        aria-label={`Remove ${player.name}`}
        onClick={() => onRemove(player.id, player.name)}
      >
        Remove
      </button>
    </li>
  );
}
