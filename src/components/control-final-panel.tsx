"use client";

import { useEffect, useRef } from "react";
import { allAnswered, type Finalist, type RevealRow } from "@/lib/game/control";
import { secondsLeft, useServerNow } from "@/lib/game/countdown";
import type { Phase } from "@/lib/game/engine";
import type { HostRequest } from "@/lib/game/host-events";
import { formatValue } from "@/lib/games/format";

/** HOST ONLY: shows the answer. Never use it on the TV or a player screen. */
export function ControlFinalPanel({
  phase,
  finalists,
  sittingOut,
  category,
  clueText,
  answer,
  deadline,
  serverNow,
  reveal = [],
  revealedId = null,
  pending,
  onSend,
}: {
  phase: Phase;
  finalists: readonly Finalist[];
  sittingOut: readonly { id: string; name: string }[];
  category: string;
  clueText: string;
  answer: string;
  deadline: number | null;
  serverNow: number;
  /** The finalists in reveal order, once answers are locked. */
  reveal?: readonly RevealRow[];
  revealedId?: string | null;
  pending: boolean;
  onSend: (event: HostRequest) => void;
}) {
  const now = useServerNow(serverNow);
  const left = phase === "final_clue" && deadline !== null ? secondsLeft(deadline, now) : null;

  // Lock the answers when time runs out, once. The button below is the fallback,
  // and also ends the countdown early once every answer is in.
  const lockedFor = useRef<number | null>(null);
  useEffect(() => {
    if (left !== 0 || pending || lockedFor.current === deadline) return;
    lockedFor.current = deadline;
    onSend({ type: "lock_final_answers" });
  }, [left, pending, deadline, onSend]);

  const primary = "rounded-xl bg-accent px-6 py-3 font-semibold text-background disabled:opacity-40";
  const secondary = "rounded-xl border border-muted/40 px-4 py-3 font-semibold disabled:opacity-40";
  const missing = finalists.filter((player) => !player.hasWagered);
  const answering = phase === "final_clue" || phase === "final_answers_locked" || phase === "final_reveal";
  const revealing = phase === "final_answers_locked" || phase === "final_reveal";
  const reorderable = phase === "final_answers_locked";
  const next = revealing ? reveal.find((row) => row.correct === null) : undefined;
  // On the TV and waiting for Right or Wrong.
  const shown = next && next.id === revealedId ? next : undefined;

  function move(index: number, by: -1 | 1) {
    const playerIds = reveal.map((row) => row.id);
    [playerIds[index], playerIds[index + by]] = [playerIds[index + by], playerIds[index]];
    onSend({ type: "set_reveal_order", playerIds });
  }

  function status(player: Finalist) {
    if (answering) return player.hasAnswered ? "Answer in" : "No answer";
    return player.hasWagered ? "Wager in" : "No wager yet";
  }

  function lockWagers() {
    const names = missing.map((player) => player.name).join(", ");
    const question = `No wager yet from ${names}. Lock with a wager of 0 for them?`;
    if (missing.length > 0 && !window.confirm(question)) return;
    onSend({ type: "lock_final_wagers" });
  }

  function endGame() {
    const unscored = reveal.some((row) => row.correct !== null)
      ? "Players not judged yet will not be scored."
      : "Final Round wagers will not be scored.";
    if (window.confirm(`End the game now? ${unscored}`)) {
      onSend({ type: "finish_game" });
    }
  }

  return (
    <section aria-label="Final Round" className="space-y-4 rounded-2xl border border-muted/30 bg-white/5 p-4">
      <h2 className="text-2xl font-bold break-words">Final Round: {category}</h2>
      {answering && (
        <>
          <p className="text-xl break-words">{clueText}</p>
          <p className="text-2xl break-words">
            <span className="text-muted">Answer: </span>
            <strong>{answer}</strong>
          </p>
        </>
      )}

      {left !== null && (
        <p role="timer" className="text-2xl font-bold">
          {left > 0 ? `${left} seconds left` : "Time's up"}
        </p>
      )}
      {(phase === "final_answers_locked" || phase === "final_reveal") && (
        <p role="status" className="text-xl font-semibold">
          Answers are locked.
        </p>
      )}

      {shown && (
        <div className="space-y-3 rounded-xl border border-accent p-4">
          <h3 className="text-xl font-bold [overflow-wrap:anywhere]">On the TV: {shown.name}</h3>
          <p className="text-xl [overflow-wrap:anywhere]">{shown.answer || "No answer"}</p>
          <p className="font-semibold">Wager: {formatValue(shown.wager)}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              disabled={pending}
              onClick={() => onSend({ type: "judge_final", playerId: shown.id, correct: true })}
            >
              Right
            </button>
            <button
              type="button"
              className={secondary}
              disabled={pending}
              onClick={() => onSend({ type: "judge_final", playerId: shown.id, correct: false })}
            >
              Wrong
            </button>
          </div>
        </div>
      )}

      {revealing ? (
        <>
          <h3 className="font-semibold">Reveal order</h3>
          <ol aria-label="Reveal order" className="space-y-2">
            {reveal.map((row, index) => (
              <li key={row.id} className="flex items-center gap-3">
                <span className="text-muted">{index + 1}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.name}</span>
                <span className="font-mono whitespace-nowrap">{formatValue(row.score)}</span>
                {reorderable ? (
                  <>
                    <button
                      type="button"
                      className={secondary}
                      aria-label={`Move ${row.name} up`}
                      disabled={pending || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={secondary}
                      aria-label={`Move ${row.name} down`}
                      disabled={pending || index === reveal.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </button>
                  </>
                ) : (
                  <span className="whitespace-nowrap text-muted">
                    {row.correct === null ? (row.id === revealedId ? "On the TV" : "Waiting") : row.correct ? "Right" : "Wrong"}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <h3 className="font-semibold">Playing</h3>
          <ul className="space-y-1">
            {finalists.map((player) => (
              <li key={player.id} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{player.name}</span>
                {phase !== "final" && <span className="whitespace-nowrap text-muted">{status(player)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {sittingOut.length > 0 && (
        <>
          <h3 className="font-semibold">Sitting out</h3>
          <ul className="space-y-1 text-muted">
            {sittingOut.map((player) => (
              <li key={player.id} className="break-words">
                {player.name}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {phase === "final" && (
          <button type="button" className={primary} disabled={pending} onClick={() => onSend({ type: "open_final_wagers" })}>
            Open wagers
          </button>
        )}
        {phase === "final_wagers" && (
          <button type="button" className={primary} disabled={pending} onClick={lockWagers}>
            {missing.length > 0 ? "Force lock wagers" : "Lock wagers"}
          </button>
        )}
        {phase === "final_wagers_locked" && (
          <button type="button" className={primary} disabled={pending} onClick={() => onSend({ type: "show_final_clue" })}>
            Show clue and start countdown
          </button>
        )}
        {phase === "final_clue" && (
          <button
            type="button"
            className={primary}
            disabled={pending || (left !== 0 && !allAnswered(finalists))}
            onClick={() => onSend({ type: "lock_final_answers" })}
          >
            Lock answers
          </button>
        )}
        {next && !shown && (
          <button
            type="button"
            className={`${primary} min-w-0 [overflow-wrap:anywhere]`}
            disabled={pending}
            onClick={() => onSend({ type: "reveal_final", playerId: next.id })}
          >
            Reveal {next.name}
          </button>
        )}
        <button type="button" className={`${secondary} ml-auto`} disabled={pending} onClick={endGame}>
          End game
        </button>
      </div>
    </section>
  );
}
