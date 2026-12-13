import { describe, expect, it } from "vitest";
import {
  createSeededRandom,
  generateBoard,
  type Board,
} from "@/lib/game/generate-board";
import {
  CATEGORIES_PER_ROUND,
  CLUES_PER_ROUND_CATEGORY,
  DOUBLE_EUREKA_COUNTS,
  ROUND_VALUES,
} from "@/lib/game/rules";
import { STARTER_BANK } from "@/lib/starter-bank/categories";
import type { StarterBank, StarterCategory } from "@/lib/starter-bank/types";

const category = (n: number): StarterCategory => ({
  title: `Category ${n}`,
  clues: [1, 2, 3, 4, 5].map((row) => ({
    clue: `Clue ${n}.${row}`,
    answer: `Answer ${n}.${row}`,
  })) as unknown as StarterCategory["clues"],
});

/** A bank with the given number of categories and Final Round clues. */
function bankOf(categoryCount: number, finalCount = 1): StarterBank {
  return {
    categories: Array.from({ length: categoryCount }, (_, i) => category(i + 1)),
    finalClues: Array.from({ length: finalCount }, (_, i) => ({
      category: `Final ${i + 1}`,
      clue: `Final clue ${i + 1}`,
      answer: `Final answer ${i + 1}`,
    })),
  };
}

const twoRoundsWithFinal = { rounds: 2, finalRound: true } as const;
const titles = (board: Board) => board.rounds.flatMap((r) => r.categories.map((c) => c.title));
const doubleEurekaCells = (board: Board, roundIndex: number) =>
  board.rounds[roundIndex].categories.flatMap((c, column) =>
    c.clues.filter((clue) => clue.isDoubleEureka).map((clue) => `${column}:${clue.row}`),
  );

describe("generateBoard", () => {
  it("gives 6 categories x 5 clues in each regular round", () => {
    const board = generateBoard(twoRoundsWithFinal, createSeededRandom(1));
    expect(board.rounds).toHaveLength(2);
    for (const round of board.rounds) {
      expect(round.categories).toHaveLength(CATEGORIES_PER_ROUND);
      for (const column of round.categories) {
        expect(column.clues).toHaveLength(CLUES_PER_ROUND_CATEGORY);
        expect(column.clues.map((c) => c.row)).toEqual([0, 1, 2, 3, 4]);
      }
    }
  });

  it("a 1-round format produces only Round 1", () => {
    const board = generateBoard({ rounds: 1, finalRound: true }, createSeededRandom(2));
    expect(board.rounds.map((r) => r.round)).toEqual([1]);
    expect(board.finalClue).not.toBeNull();
  });

  it("a 2-round format produces 12 distinct categories from the bank", () => {
    for (let seed = 0; seed < 50; seed++) {
      const board = generateBoard(twoRoundsWithFinal, createSeededRandom(seed));
      const used = titles(board);
      expect(used).toHaveLength(12);
      expect(new Set(used).size).toBe(12);
      const bankTitles = STARTER_BANK.categories.map((c) => c.title);
      for (const title of used) expect(bankTitles).toContain(title);
    }
  });

  it("uses the value ladder from rules.ts for each round", () => {
    const board = generateBoard(twoRoundsWithFinal, createSeededRandom(3));
    for (const round of board.rounds) {
      for (const column of round.categories) {
        expect(column.clues.map((c) => c.value)).toEqual(ROUND_VALUES[round.round]);
      }
    }
    expect(ROUND_VALUES[1]).toEqual([200, 400, 600, 800, 1000]);
    expect(ROUND_VALUES[2]).toEqual([400, 800, 1200, 1600, 2000]);
  });

  it("keeps each category's clues in bank order (easiest first)", () => {
    const board = generateBoard(twoRoundsWithFinal, createSeededRandom(4));
    for (const column of board.rounds.flatMap((r) => r.categories)) {
      const source = STARTER_BANK.categories.find((c) => c.title === column.title);
      expect(column.clues.map((c) => c.clue)).toEqual(source?.clues.map((c) => c.clue));
      expect(column.clues.map((c) => c.answer)).toEqual(source?.clues.map((c) => c.answer));
    }
  });

  it("hides exactly 1 Double Eureka! in Round 1 and 2 in Round 2, never in the same cell", () => {
    expect(DOUBLE_EUREKA_COUNTS).toEqual({ 1: 1, 2: 2 });
    const placements = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const board = generateBoard(twoRoundsWithFinal, createSeededRandom(seed));
      const round1 = doubleEurekaCells(board, 0);
      const round2 = doubleEurekaCells(board, 1);
      expect(round1).toHaveLength(DOUBLE_EUREKA_COUNTS[1]);
      expect(round2).toHaveLength(DOUBLE_EUREKA_COUNTS[2]);
      expect(new Set(round2).size).toBe(round2.length);
      placements.add(round1[0]);
    }
    // Placement is random, not fixed to one cell.
    expect(placements.size).toBeGreaterThan(10);
  });

  it("includes a Final Round clue from the bank only when Final Round is on", () => {
    const on = generateBoard({ rounds: 2, finalRound: true }, createSeededRandom(5));
    expect(STARTER_BANK.finalClues).toContain(on.finalClue);
    const off = generateBoard({ rounds: 2, finalRound: false }, createSeededRandom(5));
    expect(off.finalClue).toBeNull();
    const oneRoundOff = generateBoard({ rounds: 1, finalRound: false }, createSeededRandom(5));
    expect(oneRoundOff.rounds).toHaveLength(1);
    expect(oneRoundOff.finalClue).toBeNull();
  });

  it("gives the same board for the same seed and different boards for different seeds", () => {
    const a = generateBoard(twoRoundsWithFinal, createSeededRandom(42));
    const b = generateBoard(twoRoundsWithFinal, createSeededRandom(42));
    const c = generateBoard(twoRoundsWithFinal, createSeededRandom(43));
    expect(b).toEqual(a);
    expect(c).not.toEqual(a);
  });

  it("builds a valid 2-round board from a bank of exactly 12 categories", () => {
    const board = generateBoard(twoRoundsWithFinal, createSeededRandom(6), bankOf(12));
    expect(new Set(titles(board)).size).toBe(12);
    expect(board.finalClue?.category).toBe("Final 1");
  });

  it("throws a clear error when the bank has too few categories", () => {
    expect(() => generateBoard(twoRoundsWithFinal, createSeededRandom(7), bankOf(11))).toThrow(
      "The bank has 11 categories; a 2-round board needs at least 12",
    );
    expect(() =>
      generateBoard({ rounds: 1, finalRound: false }, createSeededRandom(7), bankOf(5)),
    ).toThrow("The bank has 5 categories; a 1-round board needs at least 6");
    // 6 categories is enough for a 1-round game.
    expect(
      generateBoard({ rounds: 1, finalRound: false }, createSeededRandom(7), bankOf(6)).rounds,
    ).toHaveLength(1);
  });

  it("throws when the Final Round is on and the bank has no Final Round clues", () => {
    expect(() => generateBoard(twoRoundsWithFinal, createSeededRandom(8), bankOf(12, 0))).toThrow(
      /no Final Round clues/,
    );
    expect(
      generateBoard({ rounds: 2, finalRound: false }, createSeededRandom(8), bankOf(12, 0)).finalClue,
    ).toBeNull();
  });

  it("throws on an unsupported round count or a bad random source", () => {
    expect(() =>
      generateBoard({ rounds: 3 as never, finalRound: false }, createSeededRandom(9)),
    ).toThrow("A game has 1 or 2 rounds, not 3");
    expect(() => generateBoard(twoRoundsWithFinal, () => 1)).toThrow(/random source returned 1/);
  });

  it("does not use Math.random", () => {
    const original = Math.random;
    Math.random = () => {
      throw new Error("Math.random was called");
    };
    try {
      expect(() => generateBoard(twoRoundsWithFinal, createSeededRandom(10))).not.toThrow();
    } finally {
      Math.random = original;
    }
  });

  it("prints a sample board for a quick eyeball check", () => {
    const board = generateBoard(twoRoundsWithFinal, createSeededRandom(Date.UTC(2026, 11, 14)));
    const lines = board.rounds.map(
      (r) =>
        `Round ${r.round}: ${r.categories
          .map((c) => `${c.title}${c.clues.some((clue) => clue.isDoubleEureka) ? " (DE)" : ""}`)
          .join(" | ")}`,
    );
    lines.push(`Final: ${board.finalClue?.category}`);
    console.info(lines.join("\n"));
    expect(lines).toHaveLength(3);
  });
});
