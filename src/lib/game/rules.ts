/**
 * Game rules from docs/requirements.md §4, written down once.
 * The board generator reads these values today, and the board editor and
 * live game are meant to reuse them too, so change them here and nowhere else.
 */
import { STARTER_DIFFICULTIES, type StarterDifficulty } from "@/lib/starter-bank/types";
import { CLUES_PER_CATEGORY } from "@/lib/starter-bank/validate";

/** A regular round: Round 1 or Round 2. The Final Round is separate. */
export type RoundNumber = 1 | 2;

/** How hard the categories on a board should be: one level, or "mixed" for any. */
export type GameDifficulty = StarterDifficulty | "mixed";

/** The difficulties a host can choose from, in the order they are offered. */
export const GAME_DIFFICULTIES: readonly GameDifficulty[] = ["mixed", ...STARTER_DIFFICULTIES];

/** What a new game uses when the host does not choose. */
export const DEFAULT_GAME_DIFFICULTY: GameDifficulty = "mixed";

/** Narrows untrusted input (such as a form field) to a known difficulty. */
export function isGameDifficulty(value: unknown): value is GameDifficulty {
  return typeof value === "string" && (GAME_DIFFICULTIES as readonly string[]).includes(value);
}

/** How hard a new AI clue should be, compared with the one it replaces. */
export const SUGGESTION_LEVELS = ["easier", "similar", "harder"] as const;
export type SuggestionLevel = (typeof SUGGESTION_LEVELS)[number];
export const DEFAULT_SUGGESTION_LEVEL: SuggestionLevel = "similar";

/** Narrows untrusted input (such as a form field) to a known level. */
export function isSuggestionLevel(value: unknown): value is SuggestionLevel {
  return typeof value === "string" && (SUGGESTION_LEVELS as readonly string[]).includes(value);
}

/** What the host picks when creating a game. */
export type GameFormat = {
  /** How many regular rounds: 1 or 2. */
  readonly rounds: RoundNumber;
  /** Whether the game ends with a Final Round clue. */
  readonly finalRound: boolean;
  /** Preferred category difficulty. Missing means "mixed". */
  readonly difficulty?: GameDifficulty;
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

/** How long players have to type a Final Round answer. */
export const FINAL_ANSWER_SECONDS = 60;

/** The longest Final Round answer, the same limit the database uses. */
export const MAX_ANSWER_LENGTH = 200;

/**
 * The smallest Double Eureka! wager. docs/requirements.md section 4 sets no
 * minimum, so 0 and up is accepted.
 */
export const MIN_DOUBLE_EUREKA_WAGER = 0;

/** The furthest from zero the host can set a score, or move it in one step. */
export const MAX_SCORE = 1_000_000;

type ScoredPlayer = {
  readonly id: string;
  readonly name: string;
  readonly score: number;
  readonly removed: boolean;
};

/** A player's score, or the round's top value if the score is lower. */
export function doubleEurekaWagerCap(score: number, roundTopValue: number): number {
  return Math.max(score, roundTopValue);
}

/** True for a whole number from `min` to `max`. Anything else is refused. */
export function isValidWager(wager: unknown, max: number, min = 0): wager is number {
  return typeof wager === "number" && Number.isSafeInteger(wager) && wager >= min && wager <= max;
}

/** Only players with more than 0 take part in the Final Round. */
export function isFinalEligible(player: Pick<ScoredPlayer, "score" | "removed">): boolean {
  return !player.removed && player.score > 0;
}

/** Player ids from the lowest score to the highest. Ties keep their given order. */
export function defaultRevealOrder(players: readonly Pick<ScoredPlayer, "id" | "score">[]): string[] {
  return [...players].sort((a, b) => a.score - b.score).map((player) => player.id);
}

/** True when `order` lists every id in `ids` exactly once and nothing else. */
export function isPermutationOf(order: unknown, ids: readonly string[]): order is string[] {
  if (!Array.isArray(order) || order.length !== ids.length) return false;
  const seen = new Set<unknown>(order);
  return seen.size === ids.length && ids.every((id) => seen.has(id));
}

export type Standing = {
  readonly playerId: string;
  readonly name: string;
  readonly score: number;
  /** 1 for the top score. Tied players share a place. */
  readonly place: number;
  /** True for every player tied on the top score. */
  readonly winner: boolean;
};

/** Players still in the game, highest score first. */
export function standings(
  players: readonly (Omit<ScoredPlayer, "removed"> & { readonly removed?: boolean })[],
): Standing[] {
  const sorted = players.filter((player) => !player.removed).sort((a, b) => b.score - a.score);
  return sorted.map((player) => ({
    playerId: player.id,
    name: player.name,
    score: player.score,
    place: sorted.findIndex((other) => other.score === player.score) + 1,
    winner: player.score === sorted[0].score,
  }));
}
