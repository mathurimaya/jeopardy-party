import type { EngineErrorCode } from "@/lib/game/engine";
import type { JoinFailure } from "@/lib/game/join-game";
import type { PlayerFailureReason } from "@/lib/game/player-events";
import { MAX_ANSWER_LENGTH } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";

/** What a player is told when they cannot join. */
export const JOIN_ERRORS: Record<JoinFailure, string> = {
  not_found: "We can't find a game with that code. It may have finished. Check the code on the TV.",
  finished: "That game has finished.",
  throttled: "Too many wrong codes. Wait a minute, then try again.",
  invalid_name: "Enter a name.",
  name_too_long: "That name is too long. Use 40 characters or fewer.",
  taken: "Someone already has that name. Pick another one.",
  busy: "Lots of people are joining at once. Try again.",
};

/** Shown with name entry after a request to take over a player was turned down. */
export const REJOIN_DENIED = "The host didn't confirm this phone. Enter a name to try again.";

const NOT_ELIGIBLE = "Only players above $0 play the Final Round.";

/** What a player is told when their Final Round answer is refused. */
export function answerError(reason: PlayerFailureReason): string {
  switch (reason) {
    case "deadline_passed":
    case "wrong_phase":
      return "Time's up. Your answer didn't arrive in time.";
    case "invalid_answer":
      return `That answer is too long. Use ${MAX_ANSWER_LENGTH} characters or fewer.`;
    case "rejected":
      return "Your answer is already in, or no wager was recorded for you.";
    case "not_eligible":
      return NOT_ELIGIBLE;
    case "unknown_player":
      return "This phone isn't in the game any more. Reload the page.";
    case "ended":
    case "not_found":
      return "This game has finished.";
  }
  return "That didn't get through. Try again.";
}

/** What a player is told when their wager is refused. */
export function wagerError(
  reason: PlayerFailureReason,
  code: EngineErrorCode | undefined,
  min: number,
  max: number,
): string {
  switch (reason) {
    case "invalid_wager":
      return `Wager a whole number from ${formatValue(min)} to ${formatValue(max)}.`;
    case "wrong_phase":
      return "Wagering is closed: your wager is already in, or the host moved on.";
    case "already_submitted":
      return "Your wager is already in.";
    case "not_eligible":
      return NOT_ELIGIBLE;
    case "unknown_player":
      return "This phone isn't in the game any more. Reload the page.";
    case "ended":
    case "not_found":
      return "This game has finished.";
    case "rejected":
      if (code === "not_picker" || code === "no_picker") {
        return "Only the player who picked this clue can wager.";
      }
  }
  return "That didn't get through. Try again.";
}

/** Shown on the phone join and waiting screens so nobody closes the page by mistake. */
export const KEEP_TAB_OPEN_TIP = "Keep this tab open: closing it takes you out of the game.";

/** Shown on the phone join screen: how long player names are kept. */
export const RETENTION_NOTE = "Player names are deleted 30 days after the game ends.";
