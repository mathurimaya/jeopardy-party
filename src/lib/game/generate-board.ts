/**
 * Builds a ready-to-play board from the starter bank. This is a pure function:
 * it touches no database, and all of its randomness comes from the `random`
 * argument, so the same seed always gives the same board.
 */
import { STARTER_BANK } from "@/lib/starter-bank/categories";
import {
  STARTER_DIFFICULTIES,
  type StarterBank,
  type StarterCategory,
  type StarterFinalClue,
} from "@/lib/starter-bank/types";
import {
  CATEGORIES_PER_ROUND,
  CLUES_PER_ROUND_CATEGORY,
  DOUBLE_EUREKA_COUNTS,
  ROUND_NUMBERS,
  ROUND_VALUES,
  isGameDifficulty,
  type GameDifficulty,
  type GameFormat,
  type RoundNumber,
} from "./rules";

/** A source of random numbers in [0, 1), like Math.random. */
export type RandomSource = () => number;

/** One clue cell on the board. */
export type BoardClue = {
  /** Board row, 0 (top, easiest) to 4 (bottom, hardest). */
  readonly row: number;
  readonly value: number;
  readonly clue: string;
  readonly answer: string;
  readonly isDoubleEureka: boolean;
};

/** One category column on the board. */
export type BoardCategory = {
  readonly title: string;
  readonly clues: readonly BoardClue[];
};

/** One regular round of the board. */
export type BoardRound = {
  readonly round: RoundNumber;
  readonly categories: readonly BoardCategory[];
};

/** A whole generated board. */
export type Board = {
  /** Round 1, then Round 2 when the format has two rounds. */
  readonly rounds: readonly BoardRound[];
  /** The Final Round clue, or null when the Final Round is off. */
  readonly finalClue: StarterFinalClue | null;
};

/**
 * A small seeded random source (mulberry32). Use it in tests, or anywhere a
 * board must be reproducible. It is for variety, not for security.
 */
export function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks a whole number from 0 to count - 1. */
function randomIndex(random: RandomSource, count: number): number {
  const value = random();
  if (!(value >= 0 && value < 1)) {
    throw new Error(`The random source returned ${value}; it must return a number from 0 up to 1`);
  }
  return Math.floor(value * count);
}

/** Returns a shuffled copy of the list (Fisher-Yates). */
function shuffle<T>(items: readonly T[], random: RandomSource): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomIndex(random, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Orders the categories for picking. "Mixed" is one plain shuffle. A level
 * puts its own categories first, then the nearest levels, then the furthest
 * (Hard goes Hard, Medium, Easy; Medium treats Easy and Hard as equally near),
 * shuffling inside each group. So the first N always match as closely as the
 * bank allows, and a level with too few categories is filled from its
 * neighbours instead of failing.
 */
function orderByDifficulty(
  categories: readonly StarterCategory[],
  difficulty: GameDifficulty,
  random: RandomSource,
): StarterCategory[] {
  if (difficulty === "mixed") return shuffle(categories, random);
  const target = STARTER_DIFFICULTIES.indexOf(difficulty);
  const distance = (category: StarterCategory) =>
    Math.abs(STARTER_DIFFICULTIES.indexOf(category.difficulty) - target);
  const groups = [0, 1, 2].map((d) => shuffle(categories.filter((c) => distance(c) === d), random));
  return groups.flat();
}

/**
 * Generates a board for the given format.
 *
 * Each round gets 6 different categories from the bank, and no category is
 * used twice on one board. Values come from ROUND_VALUES, and the default
 * number of Double Eureka! clues from DOUBLE_EUREKA_COUNTS, placed in random
 * cells (never two in one cell). Throws if the bank cannot fill the board, or
 * if the difficulty is not one of mixed, easy, medium or hard.
 *
 * A difficulty other than "mixed" prefers categories of that level and falls
 * back to the neighbouring levels when the bank has too few, so it never
 * makes a board fail that "mixed" would have built.
 */
export function generateBoard(
  format: GameFormat,
  random: RandomSource,
  bank: StarterBank = STARTER_BANK,
): Board {
  if (!ROUND_NUMBERS.includes(format.rounds)) {
    throw new Error(`A game has 1 or 2 rounds, not ${format.rounds}`);
  }

  const difficulty = format.difficulty ?? "mixed";
  if (!isGameDifficulty(difficulty)) {
    throw new Error(`Unknown difficulty "${String(difficulty)}"; use mixed, easy, medium or hard`);
  }

  const roundNumbers = ROUND_NUMBERS.slice(0, format.rounds);
  const categoriesNeeded = roundNumbers.length * CATEGORIES_PER_ROUND;
  if (bank.categories.length < categoriesNeeded) {
    throw new Error(
      `The bank has ${bank.categories.length} categories; a ${format.rounds}-round board needs at least ${categoriesNeeded}`,
    );
  }
  if (format.finalRound && bank.finalClues.length === 0) {
    throw new Error("The bank has no Final Round clues; turn the Final Round off or add one");
  }

  const chosen = orderByDifficulty(bank.categories, difficulty, random).slice(0, categoriesNeeded);
  const cellsPerRound = CATEGORIES_PER_ROUND * CLUES_PER_ROUND_CATEGORY;

  const rounds = roundNumbers.map((round, roundIndex): BoardRound => {
    const values = ROUND_VALUES[round];
    const cellIndexes = Array.from({ length: cellsPerRound }, (_, index) => index);
    const doubleEurekaCells = new Set(
      shuffle(cellIndexes, random).slice(0, DOUBLE_EUREKA_COUNTS[round]),
    );
    const start = roundIndex * CATEGORIES_PER_ROUND;

    const categories = chosen
      .slice(start, start + CATEGORIES_PER_ROUND)
      .map((category, column): BoardCategory => {
        if (category.clues.length !== CLUES_PER_ROUND_CATEGORY) {
          throw new Error(
            `Category "${category.title}" has ${category.clues.length} clues; it needs exactly ${CLUES_PER_ROUND_CATEGORY}`,
          );
        }
        return {
          title: category.title,
          clues: category.clues.map((clue, row) => ({
            row,
            value: values[row],
            clue: clue.clue,
            answer: clue.answer,
            isDoubleEureka: doubleEurekaCells.has(column * CLUES_PER_ROUND_CATEGORY + row),
          })),
        };
      });

    return { round, categories };
  });

  const finalClue = format.finalRound
    ? bank.finalClues[randomIndex(random, bank.finalClues.length)]
    : null;

  return { rounds, finalClue };
}
