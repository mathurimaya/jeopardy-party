/**
 * Types for the starter clue bank. The board generator and the clue editor
 * share these. They map onto the database rows in src/lib/types/db.ts:
 * `title`, `answer` and `category` keep their names, and `clue` becomes
 * `clue_text`.
 */

/** One clue and its expected answer. */
export type StarterClue = {
  readonly clue: string;
  readonly answer: string;
};

/** How hard a whole category is to play. */
export const STARTER_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type StarterDifficulty = (typeof STARTER_DIFFICULTIES)[number];

/** The word-game formats a category can follow. */
export const STARTER_FORMATS = [
  "ends-with-y",
  "before-and-after",
  "rhyme-time",
  "hidden-words",
  "starts-with-letter",
] as const;
export type StarterFormat = (typeof STARTER_FORMATS)[number];

/**
 * A category of exactly five clues, ordered easiest to hardest.
 * The array index is the board row (0-4), so the dollar values are worked
 * out when a game is generated, not stored here.
 */
export type StarterCategory = {
  readonly title: string;
  readonly difficulty: StarterDifficulty;
  readonly format?: StarterFormat;
  readonly clues: readonly [StarterClue, StarterClue, StarterClue, StarterClue, StarterClue];
};

/** One Final Round clue: its category, the clue and the answer. */
export type StarterFinalClue = {
  readonly category: string;
  readonly clue: string;
  readonly answer: string;
};

/** The whole starter bank. */
export type StarterBank = {
  readonly categories: readonly StarterCategory[];
  readonly finalClues: readonly StarterFinalClue[];
};
