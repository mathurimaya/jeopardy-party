import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { getStarterBank } from "@/lib/starter-bank/packs";
import { validateStarterBank } from "@/lib/starter-bank/validate";
import { WORDPLAY_CATEGORIES } from "@/lib/starter-bank/wordplay";

const endsWithY = WORDPLAY_CATEGORIES.filter((c) => c.format === "ends-with-y");
const startsWith = WORDPLAY_CATEGORIES.filter((c) => c.format === "starts-with-letter");
const beforeAfter = WORDPLAY_CATEGORIES.filter((c) => c.format === "before-and-after");
const rhymeTime = WORDPLAY_CATEGORIES.filter((c) => c.format === "rhyme-time");
const hiddenWords = WORDPLAY_CATEGORIES.filter((c) => c.format === "hidden-words");

/** Letters only, lower case: how a hidden word is matched across spaces and punctuation. */
const lettersOnly = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");

/**
 * The two phrases each Before & After answer joins. The answer must be the first phrase
 * followed by the second with their shared word written once.
 */
const BEFORE_AFTER_PARTS: Record<string, [string, string]> = {
  "Peanut Butterfly": ["Peanut Butter", "Butterfly"],
  "Hot Doghouse": ["Hot Dog", "Doghouse"],
  "Ice Cream Cheese": ["Ice Cream", "Cream Cheese"],
  "Apple Pie Chart": ["Apple Pie", "Pie Chart"],
  "Cupcake Walk": ["Cupcake", "Cake Walk"],
  "Bus Stop Sign": ["Bus Stop", "Stop Sign"],
  "Post Office Chair": ["Post Office", "Office Chair"],
  "Fire Truck Stop": ["Fire Truck", "Truck Stop"],
  "Swimming Pool Table": ["Swimming Pool", "Pool Table"],
  "Traffic Lighthouse": ["Traffic Light", "Lighthouse"],
  "Polar Bear Hug": ["Polar Bear", "Bear Hug"],
  "Catfish Sticks": ["Catfish", "Fish Sticks"],
  "Bulldog Sled": ["Bulldog", "Dog Sled"],
  "Bald Eagle Scout": ["Bald Eagle", "Eagle Scout"],
  Seahorseshoe: ["Seahorse", "Horseshoe"],
  "Statue of Liberty Bell": ["Statue of Liberty", "Liberty Bell"],
  "Christopher Columbus Day": ["Christopher Columbus", "Columbus Day"],
  "Abraham Lincoln Memorial": ["Abraham Lincoln", "Lincoln Memorial"],
  "Leonardo da Vinci Code": ["Leonardo da Vinci", "Da Vinci Code"],
  "Golden Gate Bridge Over Troubled Water": ["Golden Gate Bridge", "Bridge Over Troubled Water"],
};

/** Joins two phrases on the longest end of the first that starts the second (case-insensitive). */
function joinOnOverlap(first: string, second: string): string | null {
  const a = first.toLowerCase().replace(/\s+/g, "");
  const b = second.toLowerCase().replace(/\s+/g, "");
  for (let n = Math.min(a.length, b.length) - 1; n >= 3; n--) {
    if (a.endsWith(b.slice(0, n))) return a + b.slice(n);
  }
  return null;
}

describe("wordplay categories", () => {
  it("has at least 4 of each format, 8 or more in all", () => {
    expect(endsWithY.length).toBeGreaterThanOrEqual(4);
    expect(startsWith.length).toBeGreaterThanOrEqual(4);
    expect(WORDPLAY_CATEGORIES.length).toBeGreaterThanOrEqual(8);
  });

  it("has at least 4 Before & After and 4 Rhyme Time categories", () => {
    expect(beforeAfter.length).toBeGreaterThanOrEqual(4);
    expect(rhymeTime.length).toBeGreaterThanOrEqual(4);
    expect(WORDPLAY_CATEGORIES.length).toBeGreaterThanOrEqual(16);
  });

  it("tags every category with a format", () => {
    expect(
      endsWithY.length + startsWith.length + beforeAfter.length + rhymeTime.length + hiddenWords.length,
    ).toBe(WORDPLAY_CATEGORIES.length);
  });

  it("Before & After answers join two phrases on the word they share", () => {
    beforeAfter.forEach((cat) =>
      cat.clues.forEach((c) => {
        const parts = BEFORE_AFTER_PARTS[c.answer];
        expect(parts, `${cat.title}: ${c.answer} has no listed parts`).toBeDefined();
        expect(joinOnOverlap(parts[0], parts[1]), c.answer).toBe(c.answer.toLowerCase().replace(/\s+/g, ""));
        expect(c.clue.toLowerCase(), `${cat.title}: clue says "meets"`).toContain(" meets ");
      }),
    );
  });

  // Rhymes by sound but spelled differently, so the spelling check below skips them.
  const SOUND_RHYMES = new Set(["Mellow Cello", "Ocean Emotion"]);

  it("Rhyme Time answers are two words that end in the same sound", () => {
    rhymeTime.forEach((cat) =>
      cat.clues.forEach((c) => {
        const words = c.answer.toLowerCase().split(" ");
        expect(words, c.answer).toHaveLength(2);
        if (!SOUND_RHYMES.has(c.answer)) expect(words[0].slice(-2), c.answer).toBe(words[1].slice(-2));
        expect(words[0], c.answer).not.toBe(words[1]);
      }),
    );
  });

  it("has at least 4 hidden-words categories whose titles explain the format", () => {
    expect(hiddenWords.length).toBeGreaterThanOrEqual(4);
    hiddenWords.forEach((cat) => expect(cat.title).toMatch(/^Hidden .+ in the Quote$/));
  });

  it("hides each hidden-words answer inside the clue's quoted phrase", () => {
    hiddenWords.forEach((cat) =>
      cat.clues.forEach((c) => {
        const quote = c.clue.match(/"([^"]+)"/)?.[1];
        expect(quote, `${cat.title}: ${c.answer} has no quoted phrase`).toBeDefined();
        expect(lettersOnly(quote!), `${cat.title}: ${c.answer}`).toContain(lettersOnly(c.answer));
        // The answer never appears as a plain word, so players have to find it.
        expect(quote!.toLowerCase().split(/[^a-z]+/), `${cat.title}: ${c.answer}`).not.toContain(
          c.answer.toLowerCase(),
        );
      }),
    );
  });

  it("matches hidden words across spaces, punctuation and capitals", () => {
    expect(lettersOnly("Stop! I got it!")).toContain("pig");
    expect(lettersOnly("Hop in, Kim!")).toContain(lettersOnly("Pink"));
  });

  it("keeps every clue short enough to read on the TV", () => {
    WORDPLAY_CATEGORIES.forEach((cat) =>
      cat.clues.forEach((c) => expect(c.clue.length, `${cat.title}: ${c.answer}`).toBeLessThanOrEqual(140)),
    );
  });

  it("ends-with-y answers all end in y", () => {
    endsWithY.forEach((cat) =>
      cat.clues.forEach((c) => expect(c.answer.toLowerCase(), `${cat.title}: ${c.answer}`).toMatch(/y$/)),
    );
  });

  it("starts-with-letter answers all start with the letter in the title", () => {
    startsWith.forEach((cat) => {
      const letter = cat.title.charAt(0).toLowerCase();
      cat.clues.forEach((c) =>
        expect(c.answer.toLowerCase().startsWith(letter), `${cat.title}: ${c.answer}`).toBe(true),
      );
    });
  });

  it("is part of the regular and mixed packs, which still validate", () => {
    const titles = WORDPLAY_CATEGORIES.map((c) => c.title);
    for (const pack of ["regular", "mixed"] as const) {
      const bank = getStarterBank(pack);
      expect(validateStarterBank(bank)).toEqual([]);
      titles.forEach((t) => expect(bank.categories.map((c) => c.title)).toContain(t));
    }
    expect(getStarterBank("christmas").categories.map((c) => c.title)).not.toContain(titles[0]);
  });

  it("can be used by generateBoard, including on an easy-first board", () => {
    const board = generateBoard(
      { rounds: 2, finalRound: true, difficulty: "medium" },
      createSeededRandom(3),
      getStarterBank("regular"),
    );
    expect(board.rounds.flatMap((r) => r.categories)).toHaveLength(12);
  });

  it("is listed in the review doc, each clue next to its own answer", () => {
    const doc = readFileSync(new URL("../../docs/starter-clue-bank-review.md", import.meta.url), "utf8").replace(
      /\r\n/g,
      "\n",
    );
    WORDPLAY_CATEGORIES.forEach((cat, i) => {
      expect(doc).toContain(`### W${i + 1}. ${cat.title}`);
      cat.clues.forEach((c, row) => expect(doc).toContain(`${row + 1}. ${c.clue}  \n   **${c.answer}**`));
    });
  });
});
