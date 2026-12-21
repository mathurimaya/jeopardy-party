"use client";

import { useEffect, useRef } from "react";
import { allAnswered, type Finalist, type RevealRow } from "@/lib/game/control";
import { secondsLeft, useServerNow } from "@/lib/game/countdown";
import type { Phase } from "@/lib/game/engine";
import type { HostRequest } from "@/lib/game/host-events";
import { formatValue } from "@/lib/games/format";
import { Button } from "@/components/ui/button";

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
    <section aria-label="Final Round" className="space-y-5 rounded-card bg-blue-card p-5 shadow-[inset_0_0_0_3px_var(--french-blue)] sm:p-7">
      <h2 className="flex flex-wrap items-center gap-x-3.5 gap-y-2 break-words">
        <span className="rounded-[12px] bg-cayenne-red px-[18px] py-2 font-display text-host-category leading-none font-normal tracking-[0.02em]">
          Final Round: {category}
        </span>
      </h2>
      {answering && (
        <>
          <p className="max-w-[24ch] font-display text-host-clue leading-[1.15] font-normal tracking-[0.01em] break-words">
            {clueText}
          </p>
          <p className="rounded-tile bg-regal-navy px-5 py-4 text-[1.375rem] break-words shadow-[inset_0_0_0_2px_var(--bright-amber)]">
            <span className="mb-1.5 block text-sm leading-none text-bright-amber">Answer (only you can see this)</span>
            <strong className="font-medium">{answer}</strong>
          </p>
        </>
      )}

      {left !== null && (
        <p role="timer" className="number-shadow font-display text-host-value leading-none font-normal text-golden-orange">
          {left > 0 ? `${left} seconds left` : "Time's up"}
        </p>
      )}
      {(phase === "final_answers_locked" || phase === "final_reveal") && (
        <p role="status" className="font-display text-host-category font-normal tracking-[0.02em]">
          Answers are locked.
        </p>
      )}

      {shown && (
        <div className="space-y-3 rounded-tile bg-regal-navy p-5 shadow-[inset_0_0_0_2px_var(--bright-amber)]">
          <h3 className="font-display text-host-category font-normal tracking-[0.02em] [overflow-wrap:anywhere]">On the TV: {shown.name}</h3>
          <p className="text-[1.375rem] [overflow-wrap:anywhere]">{shown.answer || "No answer"}</p>
          <p className="text-golden-orange">Wager: {formatValue(shown.wager)}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending}
              onClick={() => onSend({ type: "judge_final", playerId: shown.id, correct: true })}
            >
              Right
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => onSend({ type: "judge_final", playerId: shown.id, correct: false })}
            >
              Wrong
            </Button>
          </div>
        </div>
      )}

      {revealing ? (
        <>
          <h3 className="font-display text-xl font-normal tracking-[0.02em] text-text-soft">Reveal order</h3>
          <ol aria-label="Reveal order" className="space-y-1">
            {reveal.map((row, index) => (
              <li key={row.id} className="flex items-center gap-3">
                <span className="font-display text-xl text-text-soft">{index + 1}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row.name}</span>
                <span className="number-shadow font-display text-xl whitespace-nowrap text-golden-orange">{formatValue(row.score)}</span>
                {reorderable ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Move ${row.name} up`}
                      disabled={pending || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Move ${row.name} down`}
                      disabled={pending || index === reveal.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </Button>
                  </>
                ) : (
                  <span className="whitespace-nowrap text-text-soft">
                    {row.correct === null ? (row.id === revealedId ? "On the TV" : "Waiting") : row.correct ? "Right" : "Wrong"}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <h3 className="font-display text-xl font-normal tracking-[0.02em] text-text-soft">Playing</h3>
          <ul className="space-y-1">
            {finalists.map((player) => (
              <li key={player.id} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{player.name}</span>
                {phase !== "final" && <span className="whitespace-nowrap text-text-soft">{status(player)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {sittingOut.length > 0 && (
        <>
          <h3 className="font-display text-xl font-normal tracking-[0.02em] text-text-soft">Sitting out</h3>
          <ul className="space-y-1 text-text-soft">
            {sittingOut.map((player) => (
              <li key={player.id} className="break-words">
                {player.name}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {phase === "final" && (
          <Button disabled={pending} onClick={() => onSend({ type: "open_final_wagers" })}>
            Open wagers
          </Button>
        )}
        {phase === "final_wagers" && (
          <Button disabled={pending} onClick={lockWagers}>
            {missing.length > 0 ? "Force lock wagers" : "Lock wagers"}
          </Button>
        )}
        {phase === "final_wagers_locked" && (
          <Button disabled={pending} onClick={() => onSend({ type: "show_final_clue" })}>
            Show clue and start countdown
          </Button>
        )}
        {phase === "final_clue" && (
          <Button
            disabled={pending || (left !== 0 && !allAnswered(finalists))}
            onClick={() => onSend({ type: "lock_final_answers" })}
          >
            Lock answers
          </Button>
        )}
        {next && !shown && (
          <Button
            className="min-w-0 [overflow-wrap:anywhere] whitespace-normal!"
            disabled={pending}
            onClick={() => onSend({ type: "reveal_final", playerId: next.id })}
          >
            Reveal {next.name}
          </Button>
        )}
        <Button variant="secondary" className="ml-auto" disabled={pending} onClick={endGame}>
          End game
        </Button>
      </div>
    </section>
  );
}
