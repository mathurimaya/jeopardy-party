import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  STARTER_BANK,
  STARTER_BANK_VERSION,
  STARTER_CATEGORIES,
  STARTER_FINAL_CLUES,
} from "@/lib/starter-bank/categories";
import { getStarterBank } from "@/lib/starter-bank/packs";
import type { StarterClue, StarterFinalClue } from "@/lib/starter-bank/types";
import {
  CLUES_PER_CATEGORY,
  MIN_CATEGORIES,
  MIN_FINAL_CLUES,
  validateStarterBank,
  type BankToValidate,
} from "@/lib/starter-bank/validate";

const clue = (n: number): StarterClue => ({ clue: `Clue ${n}`, answer: `Answer ${n}` });
const fiveClues = (): StarterClue[] => [1, 2, 3, 4, 5].map(clue);
const finalClue = (n: number): StarterFinalClue => ({
  category: `Final ${n}`,
  clue: `Final clue ${n}`,
  answer: `Final answer ${n}`,
});

/** A small valid bank: 12 categories of 5 clues and 5 Final Round clues. */
function validBank(): {
  categories: { title: string; difficulty?: string; format?: string; clues: StarterClue[] }[];
  finalClues: StarterFinalClue[];
} {
  return {
    categories: Array.from({ length: MIN_CATEGORIES }, (_, i) => ({
      title: `Category ${i + 1}`,
      difficulty: "medium",
      clues: fiveClues(),
    })),
    finalClues: Array.from({ length: MIN_FINAL_CLUES }, (_, i) => finalClue(i + 1)),
  };
}

describe("validateStarterBank", () => {
  it("accepts a valid bank", () => {
    expect(validateStarterBank(validBank())).toEqual([]);
  });

  it("reports an unknown difficulty in plain words", () => {
    const bank = validBank();
    bank.categories[0].difficulty = "impossible";
    expect(validateStarterBank(bank)).toEqual([
      'Category 1 ("Category 1") has an unknown difficulty "impossible"; use one of: easy, medium, hard',
    ]);
  });

  it("reports a missing difficulty on untyped data", () => {
    const bank = validBank();
    delete bank.categories[1].difficulty;
    expect(validateStarterBank(bank)).toEqual([
      'Category 2 ("Category 2") has no difficulty; use one of: easy, medium, hard',
    ]);
  });

  it("reports an unknown format in plain words", () => {
    const bank = validBank();
    bank.categories[0].format = "pig-latin";
    expect(validateStarterBank(bank)).toEqual([
      'Category 1 ("Category 1") has an unknown format "pig-latin"; use one of: ends-with-y, before-and-after, rhyme-time, hidden-words, starts-with-letter',
    ]);
  });

  it("accepts every known format", () => {
    const bank = validBank();
    ["ends-with-y", "before-and-after", "rhyme-time", "hidden-words", "starts-with-letter"].forEach(
      (f, i) => {
        bank.categories[i].format = f;
      },
    );
    expect(validateStarterBank(bank)).toEqual([]);
  });

  it.each([4, 6])("rejects a category with %i clues", (count) => {
    const bank = validBank();
    bank.categories[0].clues = Array.from({ length: count }, (_, i) => clue(i + 1));
    expect(validateStarterBank(bank)).toEqual([
      `Category 1 ("Category 1") has ${count} clues; it needs exactly ${CLUES_PER_CATEGORY}`,
    ]);
  });

  it("rejects empty or blank clue text", () => {
    const bank = validBank();
    bank.categories[2].clues[1] = { clue: "", answer: "Fine" };
    bank.categories[2].clues[3] = { clue: "   ", answer: "Fine" };
    expect(validateStarterBank(bank)).toEqual([
      'Category 3 ("Category 3") clue 2 is empty',
      'Category 3 ("Category 3") clue 4 is empty',
    ]);
  });

  it("rejects an empty answer", () => {
    const bank = validBank();
    bank.categories[0].clues[4] = { clue: "Fine", answer: "" };
    expect(validateStarterBank(bank)).toEqual(['Category 1 ("Category 1") clue 5 answer is empty']);
  });

  it("rejects answers and clues with spaces at either end", () => {
    const bank = validBank();
    bank.categories[1].clues[0] = { clue: "Fine", answer: " Paris" };
    bank.categories[1].clues[1] = { clue: "Fine", answer: "Tokyo " };
    bank.finalClues[0] = { ...finalClue(1), answer: "\tEarth" };
    expect(validateStarterBank(bank)).toEqual([
      'Category 2 ("Category 2") clue 1 answer has spaces at the start or end',
      'Category 2 ("Category 2") clue 2 answer has spaces at the start or end',
      "Final Round clue 1 answer has spaces at the start or end",
    ]);
  });

  it("rejects an empty category title", () => {
    const bank = validBank();
    bank.categories[4].title = "";
    expect(validateStarterBank(bank)).toEqual(['Category 5 ("") title is empty']);
  });

  it("rejects duplicate titles, even when they differ only by case", () => {
    const bank = validBank();
    bank.categories[0].title = "Animals";
    bank.categories[5].title = "ANIMALS";
    expect(validateStarterBank(bank)).toEqual([
      'Category 6 ("ANIMALS") has the same title as "Animals"',
    ]);
  });

  it("rejects duplicate titles that differ only by outer spaces", () => {
    const bank = validBank();
    bank.categories[0].title = "Animals";
    bank.categories[1].title = " animals";
    const errors = validateStarterBank(bank);
    expect(errors).toContain('Category 2 (" animals") has the same title as "Animals"');
  });

  it("rejects a bank with fewer than 12 categories", () => {
    const bank = validBank();
    bank.categories.pop();
    expect(validateStarterBank(bank)).toEqual([
      `The bank has 11 categories; it needs at least ${MIN_CATEGORIES}`,
    ]);
  });

  it("rejects a bank with too few Final Round clues", () => {
    const bank = validBank();
    bank.finalClues = bank.finalClues.slice(0, MIN_FINAL_CLUES - 1);
    expect(validateStarterBank(bank)).toEqual([
      `The bank has ${MIN_FINAL_CLUES - 1} Final Round clues; it needs at least ${MIN_FINAL_CLUES}`,
    ]);
  });

  it("rejects a bank with no Final Round clues", () => {
    const bank: BankToValidate = { ...validBank(), finalClues: [] };
    expect(validateStarterBank(bank)).toEqual([
      `The bank has 0 Final Round clues; it needs at least ${MIN_FINAL_CLUES}`,
    ]);
  });

  it("rejects empty Final Round fields", () => {
    const bank = validBank();
    bank.finalClues[2] = { category: "", clue: " ", answer: "" };
    expect(validateStarterBank(bank)).toEqual([
      "Final Round clue 3 category is empty",
      "Final Round clue 3 clue is empty",
      "Final Round clue 3 answer is empty",
    ]);
  });
});

describe("the real starter bank", () => {
  it("passes the validator", () => {
    expect(validateStarterBank(STARTER_BANK)).toEqual([]);
  });

  it("has at least 30 categories and at least 10 Final Round clues", () => {
    expect(STARTER_CATEGORIES.length).toBeGreaterThanOrEqual(30);
    expect(STARTER_FINAL_CLUES.length).toBeGreaterThanOrEqual(MIN_FINAL_CLUES);
    expect(STARTER_FINAL_CLUES.length).toBeGreaterThanOrEqual(10);
  });

  it("has at least 12 regular-pack categories at every difficulty", () => {
    const regular = getStarterBank("regular");
    expect(validateStarterBank(regular)).toEqual([]);
    for (const level of ["easy", "medium", "hard"] as const) {
      const count = regular.categories.filter((c) => c.difficulty === level).length;
      expect(count, level).toBeGreaterThanOrEqual(MIN_CATEGORIES);
    }
  });

  it("never uses the TV show's trademarked names", () => {
    const text = JSON.stringify(STARTER_BANK).toLowerCase();
    expect(text).not.toContain("jeopardy");
    expect(text).not.toContain("daily double");
  });

  describe("review doc (docs/starter-clue-bank-review.md)", () => {
    const doc = readFileSync(
      new URL("../../docs/starter-clue-bank-review.md", import.meta.url),
      "utf8",
    ).replace(/\r\n/g, "\n"); // tolerate Windows line endings

    it("shows the current bank version", () => {
      expect(doc).toContain(`Bank version: **${STARTER_BANK_VERSION}**`);
    });

    it("lists every category, and each clue next to its own answer", () => {
      STARTER_CATEGORIES.forEach((category, i) => {
        expect(doc).toContain(`### ${i + 1}. ${category.title}`);
        category.clues.forEach((c, row) => {
          expect(doc).toContain(`${row + 1}. ${c.clue}  \n   **${c.answer}**`);
        });
      });
    });

    it("lists every Final Round clue", () => {
      STARTER_FINAL_CLUES.forEach((f, i) => {
        expect(doc).toContain(`${i + 1}. *${f.category}:* ${f.clue}  \n   **${f.answer}**`);
      });
    });
  });
});
