/**
 * Clue packs: which part of the starter bank a new game's board is filled from.
 * Pass the result of getStarterBank() to generateBoard().
 */
import { STARTER_BANK } from "./categories";
import { CHRISTMAS_BANK } from "./christmas";
import type { StarterBank } from "./types";
import { WORDPLAY_CATEGORIES } from "./wordplay";

export type CluePack = "regular" | "christmas" | "mixed";

/** The packs a host can choose from, in the order they are offered, with labels. */
export const CLUE_PACKS: readonly { readonly id: CluePack; readonly label: string }[] = [
  { id: "regular", label: "Regular" },
  { id: "christmas", label: "Christmas" },
  { id: "mixed", label: "Mixed (regular and Christmas)" },
];

export const DEFAULT_CLUE_PACK: CluePack = "regular";

/** The regular pack: the starter bank plus the wordplay categories. */
const REGULAR_BANK: StarterBank = {
  categories: [...STARTER_BANK.categories, ...WORDPLAY_CATEGORIES],
  finalClues: STARTER_BANK.finalClues,
};

const MIXED_BANK: StarterBank = {
  categories: [...REGULAR_BANK.categories, ...CHRISTMAS_BANK.categories],
  finalClues: [...REGULAR_BANK.finalClues, ...CHRISTMAS_BANK.finalClues],
};

const BANKS: Readonly<Record<CluePack, StarterBank>> = {
  regular: REGULAR_BANK,
  christmas: CHRISTMAS_BANK,
  mixed: MIXED_BANK,
};

/** Narrows untrusted input (such as a form field) to a known pack. */
export function isCluePack(value: unknown): value is CluePack {
  return typeof value === "string" && Object.hasOwn(BANKS, value);
}

/** The bank for a pack. */
export function getStarterBank(pack: CluePack): StarterBank {
  return BANKS[pack];
}
