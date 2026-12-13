/**
 * Game rules from docs/requirements.md §4, written down once.
 * The board generator reads these values today, and the board editor and
 * live game are meant to reuse them too, so change them here and nowhere else.
 */
import { CLUES_PER_CATEGORY } from "@/lib/starter-bank/validate";

/** A regular round: Round 1 or Round 2. The Final Round is separate. */
export type RoundNumber = 1 | 2;

/** What the host picks when creating a game. */
export type GameFormat = {
  /** How many regular rounds: 1 or 2. */
  readonly rounds: RoundNumber;
  /** Whether the game ends with a Final Round clue. */
  readonly finalRound: boolean;
};

/** The regular rounds in play order. */
export const ROUND_NUMBERS: readonly RoundNumber[] = [1, 2];

/** Categories on the board in each round. */
export const CATEGORIES_PER_ROUND = 6;

/** Clues in each category: one per board row. Shared with the starter bank. */
export const CLUES_PER_ROUND_CATEGORY = CLUES_PER_CATEGORY;

/**
 * Clue values for each board row, top (easiest) to bottom (hardest).
 * Round 2 is double Round 1.
 */
export const ROUND_VALUES: Readonly<Record<RoundNumber, readonly number[]>> = {
  1: [200, 400, 600, 800, 1000],
  2: [400, 800, 1200, 1600, 2000],
};

/** How many Double Eureka! clues are hidden on the board by default. */
export const DOUBLE_EUREKA_COUNTS: Readonly<Record<RoundNumber, number>> = {
  1: 1,
  2: 2,
};
