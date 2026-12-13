/** Decides when the TV animates a clue opening, and when it shows it already open. */
import type { PublicView } from "./projection";

export type RevealTracking = {
  /** The last view seen, or null before the first one loads. */
  view: PublicView | null;
  /** The clue on screen that was picked while this screen watched. */
  animatedClueId: string | null;
};

export const NO_REVEAL: RevealTracking = { view: null, animatedClueId: null };

/**
 * The tracking after `view` arrives. A clue animates only when the pick was
 * watched live: the view before it is the board one version back, and this one
 * was not loaded to catch up after a reload or reconnect (`resynced`). Anything
 * else shows the clue settled. Later updates to the same clue keep the answer,
 * so nothing replays.
 */
export function trackReveal(
  previous: RevealTracking,
  view: PublicView | null,
  resynced = false,
): RevealTracking {
  const clueId = view?.currentClue?.clueId ?? null;
  if (clueId === null) return { view, animatedClueId: null };

  if (previous.view?.currentClue?.clueId === clueId) {
    return { view, animatedClueId: previous.animatedClueId };
  }
  const before = previous.view;
  const fromBoard = before?.phase === "board" || before?.phase === "double_eureka_wager";
  // A skipped version means something was missed in between.
  const live = !resynced && fromBoard && view?.version === before.version + 1;
  return { view, animatedClueId: live ? clueId : null };
}
