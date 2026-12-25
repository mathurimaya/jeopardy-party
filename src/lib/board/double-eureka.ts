/**
 * How many Double Eureka! cells a host may mark in each round of a game. The
 * database enforces the same limit (supabase/migrations/0007).
 *
 * Keep this file free of server-only imports so forms can use it.
 */
import type { BoardRound } from "@/lib/board/load";
import { DOUBLE_EUREKA_COUNTS, type RoundNumber } from "@/lib/game/rules";

/** The name the database triggers raise, to tell their refusal from other errors. */
export const DOUBLE_EUREKA_LIMIT_CONSTRAINT = "game_clues_double_eureka_limit";

/**
 * Whether a cell may be switched to `on`. `chosen` is how many cells in the
 * round are marked now, and `alreadyOn` whether this cell is one of them.
 * Unmarking is always allowed.
 */
export function canSetDoubleEureka(change: {
  round: RoundNumber;
  chosen: number;
  alreadyOn: boolean;
  on: boolean;
}): boolean {
  if (!change.on || change.alreadyOn) return true;
  return change.chosen < DOUBLE_EUREKA_COUNTS[change.round];
}

export function doubleEurekaLimitMessage(round: RoundNumber): string {
  const limit = DOUBLE_EUREKA_COUNTS[round];
  return `Round ${round} already has ${limit} Double Eureka! ${limit === 1 ? "cell" : "cells"}. Unmark one first.`;
}

/**
 * Whether marking another cell in a full round moves the mark there instead of
 * being refused. Only where the round has one, so there is no choice to make
 * about which cell gives it up.
 */
export function canMoveDoubleEureka(round: RoundNumber): boolean {
  return DOUBLE_EUREKA_COUNTS[round] === 1;
}

/** Said under the switch of another cell. `value` is formatted, such as "$200". */
export function doubleEurekaMoveNote(round: RoundNumber, category: string, value: string): string {
  return `Round ${round}'s Double Eureka! is on ${category} ${value}. Turn this on to move it here.`;
}

/** How many cells of a loaded round are marked. */
export function countDoubleEureka(round: BoardRound): number {
  return round.categories.flatMap((category) => category?.clues ?? []).filter((clue) => clue?.is_double_eureka).length;
}
