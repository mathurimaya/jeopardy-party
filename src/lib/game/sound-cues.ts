/**
 * Which sound to play when a new public view arrives. The view has no explicit
 * judgement event, so each cue is derived from how the view changed. That needs
 * no answer data and nothing beyond what the TV already shows.
 */
import type { Effect } from "@/lib/sound-effects";
import type { PublicView } from "./projection";

const scoreOf = (view: PublicView, playerId: string) =>
  view.players.find((player) => player.id === playerId)?.score;

/**
 * How the clue was judged between two views: the player who was answering, and
 * whether their score rose or fell once the host judged. Only a wrong answer has
 * a sound; a correct one is silent. A score that moves
 * while the same player is still answering is a manual adjustment, not a verdict.
 */
function judgement(previous: PublicView, next: PublicView): Effect | null {
  let playerId: string | undefined;
  let judged = false;
  if (previous.buzz) {
    playerId = previous.buzz.playerId;
    judged = next.buzz?.playerId !== playerId;
  } else if (previous.phase === "double_eureka_clue" && previous.doubleEureka) {
    // A Double Eureka! clue has no buzz: the picker answers alone.
    playerId = previous.doubleEureka.playerId;
    judged = next.phase !== "double_eureka_clue";
  }
  if (playerId === undefined || !judged) return null;

  const before = scoreOf(previous, playerId);
  const after = scoreOf(next, playerId);
  if (before === undefined || after === undefined) return null;
  if (after > before) return null;
  if (after < before || next.lockedOutPlayerIds.includes(playerId)) return "incorrect";
  return null;
}

/**
 * The effects to play for `next`, given the view before it. Nothing plays for
 * the first view, or when `resynced` (the view was loaded to catch up after a
 * reload or reconnect), or when a version was skipped: those mean the change
 * was not watched live, and replaying it would only be noise.
 */
export function soundCues(
  previous: PublicView | null,
  next: PublicView | null,
  resynced = false,
): Effect[] {
  if (!previous || !next || resynced) return [];
  if (previous.sessionId !== next.sessionId || next.version !== previous.version + 1) return [];

  const cues: Effect[] = [];
  if (!previous.buzz && next.buzz) cues.push("buzz");
  const verdict = judgement(previous, next);
  if (verdict) cues.push(verdict);
  if (previous.phase !== "game_over" && next.phase === "game_over") cues.push("winner");
  return cues;
}
