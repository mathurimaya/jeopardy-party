"use client";

import { useEffect } from "react";
import type { Phase } from "@/lib/game/engine";
import { useLiveSession } from "@/lib/game/use-live-session";
import { rememberName } from "./remembered-name";

const PHASE_MESSAGES: Record<Phase, string> = {
  lobby: "Waiting for the host to start.",
  how_to_play: "Watch the TV to learn how to play.",
  board: "The game is on. Watch the TV for the next clue.",
  clue: "A clue is on the TV.",
  buzzers_open: "Buzzers are open.",
  buzz_won: "Someone has buzzed in.",
  double_eureka_wager: "Double Eureka! A wager is being placed.",
  double_eureka_clue: "Double Eureka! Watch the TV.",
  round_scoreboard: "Check the scores on the TV.",
  final: "The Final Round is starting. Watch the TV.",
  final_wagers: "Final Round: wagers are being placed.",
  final_wagers_locked: "Wagers are in. Watch the TV.",
  final_clue: "The Final Round clue is on the TV.",
  final_answers_locked: "Final answers are in.",
  final_reveal: "Watch the TV for the reveal.",
  game_over: "The game has finished. Thanks for playing!",
};

/** What a joined player sees. Follows the game, so a late joiner lands on the current phase. */
export function WaitingRoom({
  sessionId,
  playerId,
  name,
  gameTitle,
  initialPhase,
}: {
  sessionId: string;
  playerId: string;
  name: string;
  gameTitle: string;
  initialPhase: Phase;
}) {
  useEffect(() => rememberName(name), [name]);
  const view = useLiveSession(sessionId);
  const removed = view !== null && !view.players.some((player) => player.id === playerId);

  return (
    <div role="status" className="space-y-4 rounded-2xl border border-muted/30 p-6">
      {gameTitle && <p className="break-words text-muted">{gameTitle}</p>}
      {removed ? (
        <p className="text-xl font-semibold">The host removed you from this game.</p>
      ) : (
        <>
          <h1 className="break-words text-3xl font-bold">You&apos;re in, {name}!</h1>
          <p className="text-lg">{PHASE_MESSAGES[view?.phase ?? initialPhase]}</p>
        </>
      )}
    </div>
  );
}
