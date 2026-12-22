/**
 * Clue packs: which part of the starter bank a new game's board is filled from.
 * Pass the result of getStarterBank() to generateBoard().
 */
import { BABY_SHOWER_BANK } from "./baby-shower";
import { STARTER_BANK } from "./categories";
import { CHRISTMAS_BANK } from "./christmas";
import type { StarterBank } from "./types";
import { WORDPLAY_CATEGORIES } from "./wordplay";

export type CluePack = "regular" | "christmas" | "baby-shower" | "mixed";

/** A theme: one choice in the New game / New board pack list. */
export type Theme = {
  readonly id: CluePack;
  readonly label: string;
  readonly description: string;
  readonly bank: StarterBank;
};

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

/** The theme registry, in the order themes are offered. Add a theme here. */
export const THEMES: readonly Theme[] = [
  { id: "regular", label: "Regular", description: "General knowledge and wordplay clues.", bank: REGULAR_BANK },
  { id: "christmas", label: "Christmas", description: "Christmas clues only.", bank: CHRISTMAS_BANK },
  { id: "baby-shower", label: "Baby shower", description: "Baby shower clues only.", bank: BABY_SHOWER_BANK },
  { id: "mixed", label: "Mixed (regular and Christmas)", description: "Regular and Christmas clues together.", bank: MIXED_BANK },
];

/** The packs a host can choose from, in the order they are offered, with labels. */
export const CLUE_PACKS: readonly { readonly id: CluePack; readonly label: string; readonly description: string }[] =
  THEMES.map(({ id, label, description }) => ({ id, label, description }));

/** Narrows untrusted input (such as a form field) to a known theme id. */
export function isCluePack(value: unknown): value is CluePack {
  return typeof value === "string" && THEMES.some((theme) => theme.id === value);
}

/** The bank for a theme. */
export function getStarterBank(pack: CluePack): StarterBank {
  const theme = THEMES.find((t) => t.id === pack);
  if (!theme) throw new Error(`Unknown theme: ${String(pack)}`);
  return theme.bank;
}
