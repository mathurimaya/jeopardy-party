/** What a joined player's phone shows for each phase. No hooks: PlayerShell feeds it. */
import type { ReactNode } from "react";
import { HowToPlay } from "@/components/how-to-play";
import { isFinalPhase, type Phase } from "@/lib/game/engine";
import type { PublicView } from "@/lib/game/projection";
import { standings, type Standing } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";

export type PlayerScreen =
  | "waiting"
  | "how_to_play"
  | "round"
  | "final"
  | "sitting_out"
  | "results";

const PHASE_SCREENS: Record<Phase, Exclude<PlayerScreen, "sitting_out">> = {
  lobby: "waiting",
  how_to_play: "how_to_play",
  board: "round",
  clue: "round",
  buzzers_open: "round",
  buzz_won: "round",
  double_eureka_wager: "round",
  double_eureka_clue: "round",
  round_scoreboard: "round",
  final: "final",
  final_wagers: "final",
  final_wagers_locked: "final",
  final_clue: "final",
  final_answers_locked: "final",
  final_reveal: "final",
  game_over: "results",
};

/**
 * The screen for a phase. `eligible` is the engine's answer, fixed when the Final
 * Round starts, so losing everything at the reveal does not sit a finalist out.
 */
export function playerScreen(phase: Phase, eligible: boolean): PlayerScreen {
  return isFinalPhase(phase) && !eligible ? "sitting_out" : PHASE_SCREENS[phase];
}

function ordinal(place: number): string {
  const teen = place % 100 >= 11 && place % 100 <= 13;
  return `${place}${teen ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th")}`;
}

/** "2nd of 5", or "Tied 2nd of 5" when someone else has the same score. */
export function describeRank(table: readonly Standing[], mine: Standing): string {
  const tied = table.filter((entry) => entry.place === mine.place).length > 1;
  return `${tied ? "Tied " : ""}${ordinal(mine.place)} of ${table.length}`;
}

/** Phones never show clue text: players read it on the TV. */
const PHASE_MESSAGES: Partial<Record<Phase, string>> = {
  board: "Watch the TV for the next clue.",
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
};

function Score({ score, rank, label }: { score: number; rank: string; label: string }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      <div>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="break-all font-mono text-3xl font-bold text-accent">{formatValue(score)}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Place</dt>
        <dd className="text-2xl font-bold">{rank}</dd>
      </div>
    </dl>
  );
}

export function PlayerView({
  view,
  playerId,
  gameTitle,
  buzzer,
  finalEntry,
}: {
  view: PublicView;
  playerId: string;
  gameTitle: string;
  /** Slot for the buzzer during a round. */
  buzzer?: ReactNode;
  /** Slot for the wager and answer forms during the Final Round. */
  finalEntry?: ReactNode;
}) {
  const table = standings(view.players);
  const mine = table.find((entry) => entry.playerId === playerId);
  const eligible =
    view.final?.players.some((player) => player.playerId === playerId && player.eligible) ?? false;
  const screen = mine && playerScreen(view.phase, eligible);

  return (
    <div className="space-y-4 rounded-2xl border border-muted/30 p-6">
      {gameTitle && <p className="break-words text-muted">{gameTitle}</p>}
      {!mine ? (
        <div role="status" className="space-y-2">
          <h1 className="text-2xl font-bold">The host removed you from this game.</h1>
          <p className="text-lg">Thanks for playing. Talk to the host if that was a mistake.</p>
        </div>
      ) : (
        <>
          <p className="break-words text-xl font-semibold">{mine.name}</p>
          {screen === "waiting" && (
            <div role="status" className="space-y-2">
              <h1 className="text-3xl font-bold">You&apos;re in!</h1>
              <p className="text-lg">Waiting for host…</p>
            </div>
          )}
          {screen === "how_to_play" && <HowToPlay size="phone" />}
          {(screen === "round" || screen === "final") && (
            <>
              <Score label="Score" score={mine.score} rank={describeRank(table, mine)} />
              <p role="status" className="text-lg">
                {PHASE_MESSAGES[view.phase]}
              </p>
              {screen === "round" ? buzzer : finalEntry}
            </>
          )}
          {screen === "sitting_out" && (
            <>
              <div role="status" className="space-y-2">
                <h1 className="text-2xl font-bold">You&apos;re sitting out this round</h1>
                <p className="text-lg">
                  Only players above $0 play the Final Round. Watch the TV.
                </p>
              </div>
              <Score label="Score" score={mine.score} rank={describeRank(table, mine)} />
            </>
          )}
          {screen === "results" && (
            <>
              <div role="status">
                <h1 className="text-3xl font-bold">{mine.winner ? "You won!" : "Game over"}</h1>
              </div>
              <Score label="Final score" score={mine.score} rank={describeRank(table, mine)} />
              <p className="text-lg">Thanks for playing!</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
