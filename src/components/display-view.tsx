import { useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { canShowJoinQr, isFinalPhase } from "@/lib/game/engine";
import type { PublicView } from "@/lib/game/projection";
import { NO_REVEAL, trackReveal } from "@/lib/game/reveal";
import { useSoundEffects } from "@/lib/game/use-sound-effects";
import { Board } from "./board";
import { Logo } from "./logo";
import { ClueReveal, DoubleEurekaSplash, type BuzzerState } from "./clue-reveal";
import { DisplayLobby, JoinDetails, type JoinInfo } from "./display-lobby";
import { FinalRoundDisplay } from "./final-round-display";
import { HowToPlay } from "./how-to-play";
import { Scoreboard } from "./scoreboard";
import { WinnerScreen } from "./winner-screen";

const HEADING = "text-tv-heading uppercase";

const BUZZERS: Partial<Record<PublicView["phase"], BuzzerState>> = {
  clue: "closed",
  buzzers_open: "open",
  buzz_won: "won",
  double_eureka_clue: "double",
};

/** What the TV shows for a public view. It is given nothing that holds an answer. */
export function DisplayView({
  view,
  resynced = false,
  gameName,
  join,
}: {
  view: PublicView | null;
  /** True when this view was loaded to catch up after a (re)connect. */
  resynced?: boolean;
  gameName: string;
  join: JoinInfo;
}) {
  const title = gameName || APP_NAME;
  useSoundEffects(view, resynced);
  // Remembers the view before this one, to tell a fresh pick from a reload.
  const [reveal, setReveal] = useState(() => trackReveal(NO_REVEAL, view));
  if (view !== reveal.view) setReveal(trackReveal(reveal, view, resynced));

  if (!view || view.phase === "lobby") {
    return <DisplayLobby title={title} join={join} players={view?.players ?? null} />;
  }
  // A function, not early returns, so showing the QR never remounts the screen under it.
  const screen = (view: PublicView) => {
    if (view.phase === "how_to_play") return <HowToPlay finalRound={view.finalRoundEnabled} />;
    if (view.phase === "game_over") return <WinnerScreen players={view.players} />;
    if (view.phase === "round_scoreboard") {
      return (
        <div className="flex w-full flex-col items-center gap-[3vh]">
          <h1 className={HEADING}>Scoreboard</h1>
          <Scoreboard players={view.players} size="tv" />
        </div>
      );
    }
    if (view.final && isFinalPhase(view.phase)) {
      return <FinalRoundDisplay phase={view.phase} {...view.final} />;
    }
    const clue = view.currentClue;
    const buzzers = BUZZERS[view.phase];
    // The board stays underneath: the clue zooms out of its cell, and closing it
    // uncovers the board with that cell blank.
    return (
      <>
        <h1 className="sr-only">{`${title}: round ${view.round} board`}</h1>
        {/* game-board.png: logo top left, the round top right, the board filling the rest. */}
        <div className="flex h-[94vh] w-full flex-col gap-[1.5vw] text-left">
          <div className="flex items-end justify-between">
            <Logo size="tv-board" />
            <p aria-hidden="true" className="text-right text-tv-body leading-snug text-text-soft">
              <span className="mb-[0.3vw] block font-display text-tv-label leading-none text-white">
                {`Round ${view.round}`}
              </span>
              Pick a category and a value
            </p>
          </div>
          <Board categories={view.board} size="tv" />
        </div>
        {view.phase === "double_eureka_wager" && <DoubleEurekaSplash />}
        {clue && buzzers && (
          <ClueReveal
            key={clue.clueId}
            {...clue}
            buzzers={buzzers}
            winner={view.buzz?.name ?? null}
            animate={reveal.animatedClueId === clue.clueId}
          />
        )}
      </>
    );
  };
  return (
    <>
      {screen(view)}
      {view.showJoinQr && canShowJoinQr(view.phase) && <JoinOverlay join={join} />}
    </>
  );
}

/** The join QR large over the board or scoreboard, while the host shows it. */
function JoinOverlay({ join }: { join: JoinInfo }) {
  return (
    // Above the screen, below the "Tap for sound" button (z-50).
    <div
      role="region"
      aria-label="Join the game"
      data-join-overlay
      className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-[2vh] bg-regal-navy"
    >
      <h2 className={HEADING}>Join the game</h2>
      <JoinDetails join={join} width="w-[min(30vw,52vh)]" />
    </div>
  );
}
