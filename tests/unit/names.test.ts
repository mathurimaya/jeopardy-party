import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { createSeededRandom } from "@/lib/game/generate-board";
import {
  FUN_NAME_ADJECTIVES,
  FUN_NAME_NOUNS,
  MAX_DISPLAY_NAME_LENGTH,
  namesMatch,
  normalizeDisplayName,
  randomFunName,
} from "@/lib/game/names";

const allPairs = FUN_NAME_ADJECTIVES.flatMap((adjective) =>
  FUN_NAME_NOUNS.map((noun) => `${adjective} ${noun}`),
);
const first = () => 0;

describe("normalizeDisplayName", () => {
  it.each([
    ["  Sam  ", "Sam"],
    ["Sam \t\n  the   Great", "Sam the Great"],
    ["\u00A0Sam\u3000Lee\u00A0", "Sam Lee"],
    ["S\u200Ba\u202Em\u0000", "Sam"],
    ["Sam \u200B Lee", "Sam Lee"],
    ["Jose\u0301", "Jos\u00E9"],
    ["Ren\u200Be\u200B\u0301", "Ren\u00E9"],
    ["\u5C0F\u660E", "\u5C0F\u660E"],
    ["\u{1F389}", "\u{1F389}"],
    ["\u{1F468}\u200D\u{1F469}\u200D\u{1F467}", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}"],
  ])("cleans %j to %j", (raw, name) => {
    expect(normalizeDisplayName(raw)).toEqual({ ok: true, name });
  });

  it.each(["", "   ", "\t\n", "\u200B\u200B", "\u200D", "\u3164", "\u2800", "\u0301"])(
    "rejects %j as empty",
    (raw) => {
      expect(normalizeDisplayName(raw)).toEqual({ ok: false, reason: "empty" });
    },
  );

  it.each([undefined, null, 42, ["Sam"], { name: "Sam" }])("rejects the non-string %j", (raw) => {
    expect(normalizeDisplayName(raw)).toEqual({ ok: false, reason: "empty" });
  });

  it.each(["a", "\u660E", "\u{1F389}"])("allows 40 of %j and rejects 41", (character) => {
    const longest = character.repeat(MAX_DISPLAY_NAME_LENGTH);
    expect(normalizeDisplayName(`  ${longest}  `)).toEqual({ ok: true, name: longest });
    expect(normalizeDisplayName(longest + character)).toEqual({ ok: false, reason: "too_long" });
  });

  it("uses the same limit as the database", () => {
    const sql = readFileSync("supabase/migrations/0004_live_sessions.sql", "utf8");
    const limit = sql.match(/char_length\(btrim\(display_name\)\) between 1 and (\d+)/);
    expect(Number(limit?.[1])).toBe(MAX_DISPLAY_NAME_LENGTH);
  });
});

describe("namesMatch", () => {
  it.each([
    ["Sam", "sAM"],
    ["  jolly   OTTER ", "Jolly Otter"],
    ["Jos\u00C9", "jose\u0301"],
    ["Stra\u00DFe", "STRASSE"],
    ["S\u200Bam", "Sam"],
    ["Sam\u00AD", "Sam"],
    ["S\u034Fam", "sam"],
    ["Sam\u{E0041}", "Sam"],
    ["Sam \u00AD Lee", "Sam Lee"],
    ["Jose\u00AD\u0301", "Jos\u00E9"],
  ])("matches %j and %j", (a, b) => {
    expect(namesMatch(a, b)).toBe(true);
  });

  it.each([
    ["Sam", "Sam2"],
    ["Jolly Otter", "JollyOtter"],
    ["", ""],
    ["a".repeat(41), "a".repeat(41)],
    ["Sam", "   "],
  ])("does not match %j and %j", (a, b) => {
    expect(namesMatch(a, b)).toBe(false);
  });
});

describe("randomFunName", () => {
  it("is repeatable with a seeded random source", () => {
    const names = () => {
      const random = createSeededRandom(7);
      return Array.from({ length: 20 }, () => randomFunName([], random));
    };
    expect(names()).toEqual(names());
    expect(new Set(names()).size).toBeGreaterThan(1);
  });

  it("works with no arguments", () => {
    expect(allPairs).toContain(randomFunName());
  });

  it("covers the first and last pair", () => {
    expect(randomFunName([], first)).toBe(allPairs[0]);
    expect(randomFunName([], () => 0.999999999)).toBe(allPairs.at(-1));
  });

  it("avoids taken names, ignoring case and spacing", () => {
    const taken = [`  ${allPairs[0].toUpperCase().replace(" ", "   ")} `, "", "Sam"];
    expect(randomFunName(taken, first)).toBe(allPairs[1]);
  });

  it("accepts any iterable of taken names", () => {
    expect(randomFunName(new Set([allPairs[0]]), first)).toBe(allPairs[1]);
  });

  it("returns the only pair left", () => {
    const only = allPairs[123];
    expect(randomFunName(allPairs.filter((name) => name !== only), first)).toBe(only);
  });

  it("adds the next free number when every pair is taken", () => {
    expect(randomFunName(allPairs, first)).toBe(`${allPairs[0]} 2`);
    const taken = [...allPairs, `${allPairs[0]} 2`, `${allPairs[0].toLowerCase()} 3`];
    expect(randomFunName(taken, first)).toBe(`${allPairs[0]} 4`);
  });

  it("only builds valid names, with room for a number", () => {
    for (const name of allPairs) {
      expect(normalizeDisplayName(`${name} 9999`)).toEqual({ ok: true, name: `${name} 9999` });
    }
  });
});

describe("word lists", () => {
  it.each([
    ["adjectives", FUN_NAME_ADJECTIVES],
    ["nouns", FUN_NAME_NOUNS],
  ])("has plain, unique %s", (_label, words) => {
    expect(new Set(words).size).toBe(words.length);
    for (const word of words) expect(word).toMatch(/^[A-Z][a-z]+$/);
  });

  it("does not use the TV show's trademarks", () => {
    expect(allPairs.join("\n").toLowerCase()).not.toMatch(/jeopardy|daily double/);
  });
});
