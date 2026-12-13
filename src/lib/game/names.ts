/**
 * Player display names: random fun names, cleaning, checking and comparing.
 * Pure functions with no Supabase or React imports, so the join form and the
 * server action can share them.
 *
 * The length limit is the session_players_display_name_length check in
 * supabase/migrations/0004_live_sessions.sql. Names are untrusted input:
 * always render them as React text, never as HTML.
 */

import type { RandomSource } from "./generate-board";

/** Longest allowed name, in characters as the database counts them (code points). */
export const MAX_DISPLAY_NAME_LENGTH = 40;

export const FUN_NAME_ADJECTIVES: readonly string[] = [
  "Breezy", "Bubbly", "Cheerful", "Clever", "Cosmic", "Cozy", "Dapper", "Dazzling",
  "Fancy", "Fearless", "Fluffy", "Frosty", "Fuzzy", "Gentle", "Giggly", "Glittery",
  "Jazzy", "Jolly", "Jumpy", "Merry", "Nimble", "Peppy", "Plucky", "Quirky",
  "Rosy", "Shiny", "Snappy", "Snazzy", "Sparkly", "Speedy", "Sunny", "Swift",
  "Twinkly", "Wiggly", "Zany", "Zesty",
];

export const FUN_NAME_NOUNS: readonly string[] = [
  "Alpaca", "Badger", "Biscuit", "Cactus", "Comet", "Cupcake", "Dolphin", "Dumpling",
  "Falcon", "Ferret", "Gecko", "Giraffe", "Hedgehog", "Koala", "Lemur", "Llama",
  "Mango", "Meerkat", "Muffin", "Narwhal", "Noodle", "Octopus", "Otter", "Owl",
  "Pancake", "Panda", "Parrot", "Penguin", "Pickle", "Puffin", "Quokka", "Raccoon",
  "Toucan", "Turtle", "Waffle", "Walrus", "Wombat", "Yeti",
];

export type DisplayNameResult =
  | { ok: true; name: string }
  | { ok: false; reason: "empty" | "too_long" };

// Control characters, lone surrogates, zero-width spaces and text-direction
// overrides: invisible, and able to disguise a name or scramble the screen.
// Zero-width joiners stay, because emoji and some scripts need them.
const STRIPPED = /[\p{Cc}\p{Cs}\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/gu;
// Characters that draw nothing: a name made only of these counts as empty.
const BLANK = /[\p{Default_Ignorable_Code_Point}\u2800]/gu;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/**
 * Trim, collapse runs of whitespace and drop control, zero-width-space and
 * text-direction characters, then check the length. Other invisible characters
 * stay in the name (emoji need some) but namesMatch ignores them.
 * Save the returned `name`, not the raw input.
 */
export function normalizeDisplayName(raw: unknown): DisplayNameResult {
  if (typeof raw !== "string") return { ok: false, reason: "empty" };

  const name = raw
    .replace(/\s+/g, " ") // first, so tabs and newlines become spaces
    .replace(STRIPPED, "")
    .replace(/\s+/g, " ") // again, to close gaps left by stripped characters
    .trim()
    .normalize("NFC");

  if (!VISIBLE.test(name.replace(BLANK, ""))) return { ok: false, reason: "empty" };
  // Spread counts code points like Postgres does, so an emoji is not counted twice.
  if ([...name].length > MAX_DISPLAY_NAME_LENGTH) return { ok: false, reason: "too_long" };
  return { ok: true, name };
}

/** The key two names share when they differ only by case, spacing or invisible characters. */
function matchKey(raw: string): string | null {
  const result = normalizeDisplayName(raw);
  if (!result.ok) return null;
  // Upper then lower, so pairs like "ß" and "SS" match too.
  return result.name
    .replace(BLANK, "")
    .replace(/ +/g, " ")
    .trim()
    .toUpperCase()
    .toLowerCase()
    .normalize("NFC");
}

/** True when two valid names look the same, ignoring case. Invalid names match nothing. */
export function namesMatch(a: string, b: string): boolean {
  const key = matchKey(a);
  return key !== null && key === matchKey(b);
}

/**
 * A random "Adjective Noun" name that is not in `taken` (compared as namesMatch
 * does). If every pair is taken, a number is added, e.g. "Jolly Otter 2".
 * `random` is for variety and tests, not for security.
 */
export function randomFunName(
  taken: Iterable<string> = [],
  random: RandomSource = Math.random,
): string {
  const used = new Set(Array.from(taken, matchKey));
  const isFree = (name: string) => !used.has(matchKey(name));
  const pick = (list: readonly string[]) => list[Math.floor(random() * list.length)];

  const pairs = FUN_NAME_ADJECTIVES.flatMap((adjective) =>
    FUN_NAME_NOUNS.map((noun) => `${adjective} ${noun}`),
  );
  const free = pairs.filter(isFree);
  if (free.length > 0) return pick(free);

  const base = pick(pairs);
  let number = 2;
  while (!isFree(`${base} ${number}`)) number += 1;
  return `${base} ${number}`;
}
