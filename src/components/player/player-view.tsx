/** What a joined player's phone shows for each phase. No hooks: PlayerShell feeds it. */
import type { ReactNode } from "react";
import { HowToPlay } from "@/components/how-to-play";
import { KeepOpenTip } from "@/components/player/keep-open-tip";
import { PhoneTopBar } from "@/components/player/phone-frame";
import { Pill, type PillTone } from "@/components/ui/button";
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

/** Phones never show clue text: players read it on the TV. Live-clue phases show the pill instead. */
const PHASE_MESSAGES: Partial<Record<Phase, string>> = {
  board: "Watch the TV for the next clue.",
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

/**
 * The status pill above the buzzer (phone-states.png). Pink when the player can act
 * or has the floor, French Blue otherwise. Null outside a live clue.
 */
export function buzzPill(view: PublicView, playerId: string): { tone: PillTone; label: string } | null {
  switch (view.phase) {
    case "clue":
      return { tone: "quiet", label: "Buzzers closed" };
    case "buzzers_open":
      return { tone: "live", label: "Buzzers open" };
    case "buzz_won":
      return view.buzz?.playerId === playerId
        ? { tone: "live", label: "You're up" }
        : { tone: "quiet", label: "Buzzed in" };
    default:
      return null;
  }
}

function Score({ score, rank, label }: { score: number; rank: string; label: string }) {
  return (
    <dl className="grid grid-cols-2 rounded-card bg-blue-card px-[22px] py-[18px]">
      <div>
        <dt className="text-[0.9375rem] text-text-soft">{label}</dt>
        <dd className="number-shadow break-all font-display text-phone-value leading-[1.05] text-golden-orange">
          {formatValue(score)}
        </dd>
      </div>
      <div className="border-l-2 border-french-blue pl-5">
        <dt className="text-[0.9375rem] text-text-soft">Place</dt>
        <dd className="font-display text-[1.875rem] leading-[1.6] whitespace-nowrap">{rank}</dd>
      </div>
    </dl>
  );
}

export function PlayerView({
  view,
  playerId,
  buzzer,
  finalEntry,
}: {
  view: PublicView;
  playerId: string;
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
  const pill = screen === "round" ? buzzPill(view, playerId) : null;

  const bar = (
    <PhoneTopBar>
      {mine && (
        <span
          data-player-name
          className="min-w-0 truncate text-right font-display text-[1.625rem] leading-[1.1] tracking-[0.02em]"
        >
          {mine.name}
        </span>
      )}
    </PhoneTopBar>
  );

  // Waiting, how to play, sitting out, results and removed stay centred in the
  // space under the bar; the round and Final Round screens sit at the top so the
  // buzzer stays in one place.
  return (
    <div className="flex flex-1 flex-col gap-5">
      {bar}
      {!mine ? (
        <div role="status" className="my-auto space-y-2">
          <h1 className="font-display text-[2rem]">The host removed you from this game.</h1>
          <p className="text-phone-body">Thanks for playing. Talk to the host if that was a mistake.</p>
        </div>
      ) : (
        <>
          {screen === "waiting" && (
            <div className="my-auto space-y-5">
              <div role="status" className="space-y-2">
                <h1 className="font-display text-phone-heading text-bright-amber">You&apos;re in!</h1>
                <p className="text-phone-body">Waiting for host…</p>
              </div>
              <KeepOpenTip />
            </div>
          )}
          {screen === "how_to_play" && (
            <div className="my-auto">
              <HowToPlay size="phone" finalRound={view.finalRoundEnabled} />
            </div>
          )}
          {(screen === "round" || screen === "final") && (
            <>
              <Score label="Score" score={mine.score} rank={describeRank(table, mine)} />
              {pill ? (
                <div role="status" className="mt-7 flex justify-center">
                  <Pill tone={pill.tone} size="phone">
                    {pill.label}
                  </Pill>
                </div>
              ) : (
                <p role="status" className="text-center text-[1rem] text-text-soft">
                  {PHASE_MESSAGES[view.phase]}
                </p>
              )}
              {screen === "round" ? <div className="mt-2">{buzzer}</div> : finalEntry}
            </>
          )}
          {screen === "sitting_out" && (
            <div className="my-auto flex flex-col gap-5">
              <div role="status" className="space-y-2">
                <h1 className="font-display text-[2.75rem] leading-tight">You&apos;re sitting out this round</h1>
                <p className="text-phone-body">
                  Only players above $0 play the Final Round. Watch the TV.
                </p>
              </div>
              <Score label="Score" score={mine.score} rank={describeRank(table, mine)} />
            </div>
          )}
          {screen === "results" && (
            <div className="my-auto flex flex-col gap-5">
              <div
                role="status"
                className={mine.winner ? "rounded-card bg-celebration px-5 py-7 text-center" : ""}
              >
                <h1
                  className={`font-display ${
                    mine.winner
                      ? "text-[4.5rem] leading-none text-bright-amber [text-shadow:0_4px_0_rgba(0,0,0,0.25)]"
                      : "text-phone-heading"
                  }`}
                >
                  {mine.winner ? "You won!" : "Game over"}
                </h1>
              </div>
              <Score label="Final score" score={mine.score} rank={describeRank(table, mine)} />
              <p className="text-phone-body">Thanks for playing!</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
