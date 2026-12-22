import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateBoard, createSeededRandom } from "@/lib/game/generate-board";
import { STARTER_BANK } from "@/lib/starter-bank/categories";
import { CHRISTMAS_BANK, CHRISTMAS_CATEGORIES, CHRISTMAS_FINAL_CLUES } from "@/lib/starter-bank/christmas";
import { WORDPLAY_CATEGORIES } from "@/lib/starter-bank/wordplay";
import { CLUE_PACKS, THEMES, getStarterBank, isCluePack } from "@/lib/starter-bank/packs";
import { MIN_FINAL_CLUES, validateStarterBank } from "@/lib/starter-bank/validate";

describe("Christmas pack", () => {
  it("passes the bank validator on its own", () => {
    expect(validateStarterBank(CHRISTMAS_BANK)).toEqual([]);
  });

  it("has 12 categories, enough for a full two-round board, and enough Final Round clues", () => {
    expect(CHRISTMAS_CATEGORIES).toHaveLength(12);
    expect(CHRISTMAS_FINAL_CLUES.length).toBeGreaterThanOrEqual(MIN_FINAL_CLUES);
  });

  it("passes the validator when mixed with the regular bank (no repeated titles)", () => {
    expect(validateStarterBank(getStarterBank("mixed"))).toEqual([]);
    expect(getStarterBank("mixed").categories).toHaveLength(
      getStarterBank("regular").categories.length + CHRISTMAS_CATEGORIES.length,
    );
  });

  it("never uses the TV show's trademarked names", () => {
    const text = JSON.stringify(CHRISTMAS_BANK).toLowerCase();
    expect(text).not.toContain("jeopardy");
    expect(text).not.toContain("daily double");
  });

  it("fills a two-round board with a Final Round using only Christmas content", () => {
    const board = generateBoard({ rounds: 2, finalRound: true }, createSeededRandom(7), getStarterBank("christmas"));
    const christmasTitles = new Set(CHRISTMAS_CATEGORIES.map((c) => c.title));
    const used = board.rounds.flatMap((r) => r.categories.map((c) => c.title));
    expect(used).toHaveLength(12);
    expect(used.every((t) => christmasTitles.has(t))).toBe(true);
    expect(CHRISTMAS_FINAL_CLUES).toContain(board.finalClue);
  });
});

describe("clue packs", () => {
  it("maps each pack to its bank", () => {
    expect(getStarterBank("regular").categories).toEqual([...STARTER_BANK.categories, ...WORDPLAY_CATEGORIES]);
    expect(getStarterBank("regular").finalClues).toBe(STARTER_BANK.finalClues);
    expect(getStarterBank("christmas")).toBe(CHRISTMAS_BANK);
  });

  it("offers every pack exactly once", () => {
    expect(CLUE_PACKS.map((p) => p.id)).toEqual(["regular", "christmas", "baby-shower", "mixed"]);
  });

  it("accepts only known pack names from untrusted input", () => {
    expect(isCluePack("christmas")).toBe(true);
    expect(isCluePack("Christmas")).toBe(false);
    expect(isCluePack("toString")).toBe(false);
    expect(isCluePack(undefined)).toBe(false);
  });

  it("rejects prototype keys as theme ids", () => {
    for (const key of ["constructor", "__proto__", "hasOwnProperty", "length", "0"]) expect(isCluePack(key)).toBe(false);
  });

  it("registers every theme with a label, description and a non-empty bank", () => {
    expect(THEMES.map((t) => t.id)).toEqual(CLUE_PACKS.map((p) => p.id));
    for (const theme of THEMES) {
      expect(theme.label.length).toBeGreaterThan(0);
      expect(theme.description.length).toBeGreaterThan(0);
      expect(getStarterBank(theme.id)).toBe(theme.bank);
      expect(theme.bank.categories.length).toBeGreaterThan(0);
      expect(theme.bank.finalClues.length).toBeGreaterThan(0);
    }
  });
});

describe("review doc lists the Christmas pack", () => {
  const doc = readFileSync(new URL("../../docs/starter-clue-bank-review.md", import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );

  it("lists every Christmas category, each clue next to its own answer", () => {
    CHRISTMAS_CATEGORIES.forEach((category, i) => {
      expect(doc).toContain(`### C${i + 1}. ${category.title}`);
      category.clues.forEach((c, row) => {
        expect(doc).toContain(`${row + 1}. ${c.clue}  \n   **${c.answer}**`);
      });
    });
  });

  it("lists every Christmas Final Round clue", () => {
    CHRISTMAS_FINAL_CLUES.forEach((f, i) => {
      expect(doc).toContain(`${i + 1}. *${f.category}:* ${f.clue}  \n   **${f.answer}**`);
    });
  });
});
