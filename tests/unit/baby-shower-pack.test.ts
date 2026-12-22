import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateBoard, createSeededRandom } from "@/lib/game/generate-board";
import {
  BABY_SHOWER_BANK,
  BABY_SHOWER_CATEGORIES,
  BABY_SHOWER_FINAL_CLUES,
} from "@/lib/starter-bank/baby-shower";
import { THEMES, getStarterBank, isCluePack } from "@/lib/starter-bank/packs";
import { MIN_FINAL_CLUES, validateStarterBank } from "@/lib/starter-bank/validate";

describe("Baby shower pack", () => {
  it("passes the bank validator on its own", () => {
    expect(validateStarterBank(BABY_SHOWER_BANK)).toEqual([]);
  });

  it("has 12 categories, enough for a full two-round board, and enough Final Round clues", () => {
    expect(BABY_SHOWER_CATEGORIES).toHaveLength(12);
    expect(BABY_SHOWER_FINAL_CLUES.length).toBeGreaterThanOrEqual(MIN_FINAL_CLUES);
  });

  it("offers a mix of difficulties so Easy and Hard boards differ", () => {
    const levels = new Set(BABY_SHOWER_CATEGORIES.map((c) => c.difficulty));
    expect(levels).toEqual(new Set(["easy", "medium", "hard"]));
  });

  it("is registered as a theme and reachable by id", () => {
    expect(isCluePack("baby-shower")).toBe(true);
    expect(THEMES.map((t) => t.id)).toContain("baby-shower");
    expect(getStarterBank("baby-shower")).toBe(BABY_SHOWER_BANK);
  });

  it("never uses the TV show's trademarked names", () => {
    const text = JSON.stringify(BABY_SHOWER_BANK).toLowerCase();
    expect(text).not.toContain("jeopardy");
    expect(text).not.toContain("daily double");
  });

  it("does not repeat a title used by the regular or Christmas packs", () => {
    const others = [...getStarterBank("mixed").categories].map((c) => c.title.trim().toLowerCase());
    for (const c of BABY_SHOWER_CATEGORIES) expect(others).not.toContain(c.title.trim().toLowerCase());
  });

  it("fills a two-round board with a Final Round using only baby shower content", () => {
    const board = generateBoard({ rounds: 2, finalRound: true }, createSeededRandom(7), getStarterBank("baby-shower"));
    const titles = new Set(BABY_SHOWER_CATEGORIES.map((c) => c.title));
    const used = board.rounds.flatMap((r) => r.categories.map((c) => c.title));
    expect(used).toHaveLength(12);
    expect(used.every((t) => titles.has(t))).toBe(true);
    expect(BABY_SHOWER_FINAL_CLUES).toContain(board.finalClue);
  });
});

describe("review doc lists the baby shower pack", () => {
  const doc = readFileSync(new URL("../../docs/starter-clue-bank-review.md", import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );

  it("lists every category, each clue next to its own answer", () => {
    BABY_SHOWER_CATEGORIES.forEach((category, i) => {
      expect(doc).toContain(`### B${i + 1}. ${category.title}`);
      category.clues.forEach((c, row) => {
        expect(doc).toContain(`${row + 1}. ${c.clue}  \n   **${c.answer}**`);
      });
    });
  });

  it("lists every Final Round clue", () => {
    BABY_SHOWER_FINAL_CLUES.forEach((f, i) => {
      expect(doc).toContain(`${i + 1}. *${f.category}:* ${f.clue}  \n   **${f.answer}**`);
    });
  });
});
