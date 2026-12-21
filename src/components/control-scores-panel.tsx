"use client";

import { useState } from "react";
import { parseAmount, scoreAdjustment } from "@/lib/game/control";
import type { GameEvent } from "@/lib/game/engine";
import { formatValue } from "@/lib/games/format";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";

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
  buzzedPlayerId = null,
}: {
  players: readonly Player[];
  lockedOutPlayerIds: readonly string[];
  /** The player who buzzed in, highlighted in the list. */
  buzzedPlayerId?: string | null;
  pending: boolean;
  onAdjust: Adjust;
  onRemove: (playerId: string, name: string) => void;
}) {
  return (
    <section
      aria-label="Scores"
      className="space-y-3 rounded-card bg-blue-card px-5 py-5 shadow-[inset_0_0_0_3px_var(--french-blue)] sm:px-6"
    >
      <h2 className="font-display text-host-panel-heading leading-none font-normal tracking-[0.02em]">
        Players ({players.length})
      </h2>
      {players.length === 0 && <p className="text-text-soft">No one has joined yet.</p>}
      <ul>
        {players.map((player) => (
          <ScoreRow
            key={player.id}
            player={player}
            rank={1 + players.filter((other) => other.score > player.score).length}
            buzzed={player.id === buzzedPlayerId}
            answered={lockedOutPlayerIds.includes(player.id)}
          />
        ))}
      </ul>
      {players.length > 0 && (
        <AdjustRow players={players} pending={pending} onAdjust={onAdjust} onRemove={onRemove} />
      )}
    </section>
  );
}

/**
 * One "Adjust" row under the list (host-control.png): pick a player, type an
 * amount, then Set, Add or Subtract. Remove sits here too, so the rows stay clean.
 */
function AdjustRow({
  players,
  pending,
  onAdjust,
  onRemove,
}: {
  players: readonly Player[];
  pending: boolean;
  onAdjust: Adjust;
  onRemove: (playerId: string, name: string) => void;
}) {
  const [playerId, setPlayerId] = useState("");
  const [draft, setDraft] = useState("");
  const amount = parseAmount(draft);
  // A player who leaves the list (removed) is no longer picked.
  const player = players.find((candidate) => candidate.id === playerId) ?? null;
  const canAdjust = !pending && player !== null && amount !== null;

  async function adjust(operation: "set" | "add" | "subtract") {
    if (!player) return;
    const event = scoreAdjustment(player.id, operation, draft);
    // A refused change keeps what was typed, so it can be sent again.
    if (event && (await onAdjust(event))) setDraft("");
  }

  const name = player?.name ?? "the player";
  return (
    <div className="flex flex-wrap items-center gap-2 border-t-2 border-french-blue pt-4">
      <label htmlFor="adjust-player" className="text-sm text-text-soft">
        Adjust
      </label>
      <select
        id="adjust-player"
        value={player ? player.id : ""}
        onChange={(event) => setPlayerId(event.target.value)}
        className={`${inputClass} w-auto! min-w-0 flex-1 px-3! py-2! text-host-body!`}
      >
        <option value="">Pick a player</option>
        {players.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name}
          </option>
        ))}
      </select>
      {/* No form: Enter would have to guess between Set and Add. */}
      <input
        type="text"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        aria-label={player ? `Amount for ${player.name}` : "Amount"}
        aria-invalid={draft.trim() !== "" && amount === null}
        placeholder="Amount"
        autoComplete="off"
        className={`${inputClass} w-24! px-3! py-2! text-host-body! aria-invalid:shadow-[inset_0_0_0_3px_var(--bright-amber)]`}
      />
      <span className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={!canAdjust} aria-label={`Set ${name}'s score`} onClick={() => adjust("set")}>
          Set
        </Button>
        <Button variant="secondary" size="sm" disabled={!canAdjust} aria-label={`Add to ${name}'s score`} onClick={() => adjust("add")}>
          +
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canAdjust}
          aria-label={`Subtract from ${name}'s score`}
          onClick={() => adjust("subtract")}
        >
          −
        </Button>
        <Button
          variant="tertiary"
          size="sm"
          disabled={pending || player === null}
          aria-label={`Remove ${name}`}
          onClick={() => player && onRemove(player.id, player.name)}
        >
          Remove
        </Button>
      </span>
    </div>
  );
}

function ScoreRow({
  player,
  rank,
  buzzed,
  answered,
}: {
  player: Player;
  rank: number;
  buzzed: boolean;
  answered: boolean;
}) {
  return (
    <li
      data-buzzed={buzzed || undefined}
      className={`grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-3 rounded-[10px] border-t-2 border-french-blue/70 px-2 py-2.5 first:border-t-0 ${
        buzzed ? "bg-berry-lipstick/18" : ""
      }`}
    >
      <span className="font-display text-xl leading-none text-text-soft">{rank}</span>
      <span className="min-w-0 text-host-body break-words">
        {player.name}
        {answered && <span className="ml-2 text-sm text-text-soft">answered</span>}
      </span>
      <span
        className={`number-shadow font-display text-2xl leading-none ${player.score < 0 ? "text-text-soft" : "text-golden-orange"}`}
      >
        {formatValue(player.score)}
      </span>
    </li>
  );
}
