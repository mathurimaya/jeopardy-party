"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Board } from "@/components/board";
import { ControlCluePanel } from "@/components/control-clue-panel";
import { ControlFinalPanel } from "@/components/control-final-panel";
import { ControlScoresPanel } from "@/components/control-scores-panel";
import { PendingRejoins } from "@/components/host/pending-rejoins";
import { Scoreboard } from "@/components/scoreboard";
import { winnerLine } from "@/components/winner-screen";
import {
  advanceControl,
  advanceEvent,
  doubleEurekaStep,
  enabledControls,
  finalRoster,
  needsReload,
  newerView,
  revealRows,
  sendControl,
} from "@/lib/game/control";
import { isFinalPhase } from "@/lib/game/engine";
import type { HostActionResult, HostRequest } from "@/lib/game/host-events";
import type { HostView } from "@/lib/game/host-view";
import { projectState } from "@/lib/game/projection";
import { useLiveSession } from "@/lib/game/use-live-session";
import { endSessionAction, hostEventAction, hostViewAction } from "./actions";

/** HOST ONLY: the view holds every answer. */
export function ControlPanel({ initialView }: { initialView: HostView }) {
  const router = useRouter();
  const { sessionId } = initialView;
  const [view, setView] = useState(initialView);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outOfDate, setOutOfDate] = useState(false);
  // State updates too late to stop a fast double click.
  const busy = useRef(false);

  const reload = useCallback(async () => {
    const next = await hostViewAction(sessionId);
    if (!next) throw new Error("No host view");
    setView((current) => newerView(current, next));
    setOutOfDate(false);
  }, [sessionId]);

  // The public view only says that something changed; the host view is reloaded.
  const live = useLiveSession(sessionId);
  useEffect(() => {
    // Depends on the object, so a failed reload is retried on the next signal.
    if (!live || !needsReload(live, view)) return;
    hostViewAction(sessionId).then(
      (next) => {
        setView((current) => newerView(current, next));
        setOutOfDate(!next);
      },
      () => setOutOfDate(true),
    );
    // Not on view.version: our own reload changes it and must not fetch again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, sessionId]);

  /** True when the server accepted the step. */
  async function run(step: () => Promise<HostActionResult>): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setError(null);
    const outcome = await sendControl(step, reload);
    if (outcome.signedOut) {
      router.push("/sign-in");
      return false;
    }
    setError(outcome.error);
    setPending(false);
    busy.current = false;
    return outcome.applied;
  }

  const send = (event: HostRequest) => run(() => hostEventAction(sessionId, event, view.version));

  function endSession() {
    if (window.confirm("End the session? The join code will stop working.")) {
      void run(() => endSessionAction(sessionId, view.version));
    }
  }

  const { state } = view;
  const controls = enabledControls(state);
  const players = state.players.filter((player) => !player.removed);
  const advance = advanceControl(state);
  const clue = state.clues.find((candidate) => candidate.id === state.activeClueId);
  const winner = state.players.find((player) => player.id === state.buzz?.playerId);
  const primary = "rounded-xl bg-accent px-6 py-3 font-semibold text-background disabled:opacity-40";
  const secondary = "rounded-xl border border-muted/40 px-4 py-3 font-semibold disabled:opacity-40";

  function advanceRound() {
    if (!advance) return;
    const event = advanceEvent(advance, (question) => window.confirm(question));
    if (event) void send(event);
  }

  function remove(playerId: string, name: string) {
    if (window.confirm(`Remove ${name} from the game?`)) void send({ type: "player_removed", playerId });
  }

  return (
    <>
      {(error || outOfDate) && (
        <p role="alert" className="text-accent">
          {error ?? "The screen may be out of date. Refresh the page."}
        </p>
      )}

      {!view.ended && <PendingRejoins sessionId={sessionId} />}

      {state.phase === "lobby" && (
        <section className="space-y-3">
          <h2 className="text-2xl font-bold">Lobby</h2>
          <button type="button" className={primary} disabled={pending || !controls.start} onClick={() => send({ type: "show_how_to_play" })}>
            Start
          </button>
        </section>
      )}

      {state.phase === "how_to_play" && (
        <section className="space-y-3">
          <h2 className="text-2xl font-bold">How to play</h2>
          <p className="text-muted">Explain the rules, then begin.</p>
          <button type="button" className={primary} disabled={pending || !controls.beginRound} onClick={() => send({ type: "begin_round" })}>
            Begin round
          </button>
        </section>
      )}

      {clue && (
        <ControlCluePanel
          category={state.categories.find((category) => category.id === clue.categoryId)?.title ?? ""}
          value={clue.value}
          clueText={clue.clueText}
          answer={clue.answer}
          doubleEureka={doubleEurekaStep(state)}
          players={players}
          buzzWinner={winner?.name ?? null}
          buzzersOpen={state.phase === "buzzers_open"}
          controls={controls}
          pending={pending}
          onOpen={() => send({ type: "open_buzzers" })}
          onClose={() => send({ type: "close_buzzers" })}
          onPick={(playerId) => send({ type: "choose_picker", playerId })}
          onJudge={(correct) => send({ type: "judge", correct })}
          onSkip={() => send({ type: "skip_clue" })}
        />
      )}

      {state.phase === "board" && (
        <section className="space-y-3">
          <h2 className="text-2xl font-bold">Round {state.round}: pick a clue</h2>
          <Board
            categories={projectState(state, { sessionId, version: view.version }).board}
            disabled={pending || !controls.selectClue}
            onSelect={(clueId) => send({ type: "select_clue", clueId })}
          />
        </section>
      )}

      {state.phase === "round_scoreboard" && <p className="text-lg">The TV is showing the scoreboard.</p>}
      {isFinalPhase(state.phase) && (
        <ControlFinalPanel
          phase={state.phase}
          {...finalRoster(state, view.finalEntries)}
          category={view.finalRound?.category ?? ""}
          clueText={view.finalRound?.clue_text ?? ""}
          answer={view.finalRound?.answer ?? ""}
          deadline={state.final?.deadline ?? null}
          serverNow={view.serverNow}
          reveal={revealRows(state, view.finalEntries)}
          revealedId={state.final?.revealedId ?? null}
          pending={pending}
          onSend={send}
        />
      )}
      {state.phase === "game_over" && (
        <section aria-label="Game over" className="space-y-4">
          <h2 className="text-2xl font-bold">Game over</h2>
          <p className="text-xl font-semibold [overflow-wrap:anywhere]">{winnerLine(players)}</p>
          <Scoreboard players={players} />
          {view.ended ? (
            <p role="status">
              Session ended. The join code no longer works.{" "}
              <Link href="/games" className="text-accent underline">
                Back to My Games
              </Link>
            </p>
          ) : (
            <button type="button" className={primary} disabled={pending} onClick={endSession}>
              End session
            </button>
          )}
        </section>
      )}

      {advance && (
        <section aria-label="Round controls" className="flex flex-wrap gap-2">
          {controls.showScoreboard && (
            <button type="button" className={secondary} disabled={pending} onClick={() => send({ type: "show_scoreboard" })}>
              Show scoreboard
            </button>
          )}
          {controls.hideScoreboard && (
            <button type="button" className={secondary} disabled={pending} onClick={() => send({ type: "hide_scoreboard" })}>
              Hide scoreboard
            </button>
          )}
          <button type="button" className={`${advance.early ? secondary : primary} ml-auto`} disabled={pending} onClick={advanceRound}>
            {advance.label}
          </button>
        </section>
      )}

      {!view.ended && (
        <ControlScoresPanel
          players={players}
          lockedOutPlayerIds={state.lockedOutPlayerIds}
          pending={pending}
          onAdjust={send}
          onRemove={remove}
        />
      )}
    </>
  );
}
