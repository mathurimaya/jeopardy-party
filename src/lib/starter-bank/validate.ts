import { STARTER_DIFFICULTIES, STARTER_FORMATS } from "./types";
import type { StarterClue, StarterFinalClue } from "./types";

/** Clues in every category: one per board row. */
export const CLUES_PER_CATEGORY = 5;

/** Enough categories for two rounds of 6 with no category repeated. */
export const MIN_CATEGORIES = 12;

/** Final Round clues the bank must hold. */
export const MIN_FINAL_CLUES = 5;

/**
 * The shape the validator accepts. It is looser than StarterBank (any number
 * of clues per category) so it can check data that has not been typed yet.
 */
export type BankToValidate = {
  readonly categories: readonly {
    readonly title: string;
    readonly difficulty?: string;
    readonly format?: string;
    readonly clues: readonly StarterClue[];
  }[];
  readonly finalClues: readonly StarterFinalClue[];
};

/** Checks one piece of text: it must have words and no spaces at either end. */
function checkText(value: unknown, label: string, errors: string[]): void {
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${label} is empty`);
  } else if (value !== value.trim()) {
    errors.push(`${label} has spaces at the start or end`);
  }
}

/**
 * Checks the starter bank and returns a list of problems in plain words.
 * An empty list means the bank is valid.
 */
export function validateStarterBank(bank: BankToValidate): string[] {
  const errors: string[] = [];

  if (bank.categories.length < MIN_CATEGORIES) {
    errors.push(
      `The bank has ${bank.categories.length} categories; it needs at least ${MIN_CATEGORIES}`,
    );
  }

  // Titles are compared ignoring case and outer spaces, so "Animals" and
  // " animals" count as the same category.
  const seenTitles = new Map<string, string>();

  bank.categories.forEach((category, index) => {
    const name = `Category ${index + 1} ("${category.title}")`;
    checkText(category.title, `${name} title`, errors);

    const key = String(category.title ?? "").trim().toLowerCase();
    const earlier = seenTitles.get(key);
    if (key !== "" && earlier !== undefined) {
      errors.push(`${name} has the same title as "${earlier}"`);
    } else if (key !== "") {
      seenTitles.set(key, category.title);
    }

    const known: readonly string[] = STARTER_DIFFICULTIES;
    if (category.difficulty === undefined || category.difficulty === "") {
      errors.push(`${name} has no difficulty; use one of: ${STARTER_DIFFICULTIES.join(", ")}`);
    } else if (!known.includes(category.difficulty)) {
      errors.push(
        `${name} has an unknown difficulty "${category.difficulty}"; use one of: ${STARTER_DIFFICULTIES.join(", ")}`,
      );
    }

    const knownFormats: readonly string[] = STARTER_FORMATS;
    if (category.format !== undefined && !knownFormats.includes(category.format)) {
      errors.push(
        `${name} has an unknown format "${category.format}"; use one of: ${STARTER_FORMATS.join(", ")}`,
      );
    }

    if (category.clues.length !== CLUES_PER_CATEGORY) {
      errors.push(
        `${name} has ${category.clues.length} clues; it needs exactly ${CLUES_PER_CATEGORY}`,
      );
    }

    category.clues.forEach((clue, row) => {
      checkText(clue.clue, `${name} clue ${row + 1}`, errors);
      checkText(clue.answer, `${name} clue ${row + 1} answer`, errors);
    });
  });

  if (bank.finalClues.length < MIN_FINAL_CLUES) {
    errors.push(
      `The bank has ${bank.finalClues.length} Final Round clues; it needs at least ${MIN_FINAL_CLUES}`,
    );
  }

  bank.finalClues.forEach((finalClue, index) => {
    const name = `Final Round clue ${index + 1}`;
    checkText(finalClue.category, `${name} category`, errors);
    checkText(finalClue.clue, `${name} clue`, errors);
    checkText(finalClue.answer, `${name} answer`, errors);
  });

  return errors;
}
