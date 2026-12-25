/**
 * AI generation of a whole themed board: the categories for each round and,
 * optionally, a Final Round clue. SERVER ONLY (it calls the client in
 * ./claude). Nothing here reads or writes the database.
 *
 * It makes a few bounded calls: one per round, plus one for the Final Round
 * clue. There is no retry loop. If any call fails or its answer is unusable,
 * the whole generation fails with a typed error and nothing partial is returned.
 *
 * The theme is typed by the host and the model's answer is untrusted. The theme
 * only ever travels inside the <data> section, and every string the model
 * returns is checked against the same limits as a host's own edits.
 */
import { askClaude, type ClaudeDeps, type ClaudeErrorReason } from "@/lib/ai/claude";
import {
  comparable,
  dataSection,
  DIFFICULTY_LADDER,
  parseObject,
  SYSTEM_PROMPT,
  usablePairs,
  usableText,
} from "@/lib/ai/suggestions";
import {
  ANSWER_MAX_LENGTH,
  CATEGORY_HINT_MAX_LENGTH,
  CATEGORY_TITLE_MAX_LENGTH,
  CLUE_TEXT_MAX_LENGTH,
  CLUES_PER_CATEGORY,
  validateText,
} from "@/lib/board/edits";
import { DEFAULT_GAME_DIFFICULTY, type RoundNumber } from "@/lib/game/rules";
import type { StarterBank, StarterCategory, StarterClue, StarterFinalClue } from "@/lib/starter-bank/types";

/** Categories on one round's board. */
export const CATEGORIES_PER_ROUND = 6;
/** The longest theme accepted (the same cap as a category hint). */
export const THEME_MAX_LENGTH = CATEGORY_HINT_MAX_LENGTH;
/**
 * Limits for one round's request (30 clues plus thinking). Two rounds at this
 * time limit plus the Final Round clue stay within the pages' maxDuration (300s).
 */
export const ROUND_MAX_TOKENS = 16_000;
export const ROUND_TIMEOUT_MS = 110_000;

export const ROUND_CATEGORIES_PROMPT = [
  `Write ${CATEGORIES_PER_ROUND} different categories for one round of the board, each with exactly ${CLUES_PER_CATEGORY} clue and answer pairs ordered from easiest to hardest.`,
  DIFFICULTY_LADDER,
  "Use the theme as the subject of the whole board, but give every category its own angle so they do not overlap.",
  "No title may match one in usedTitles, and no two titles may match each other.",
  'Reply format: {"categories":[{"title":"...","clues":[{"clueText":"...","answer":"..."}]}]}',
].join("\n");

export const FINAL_ROUND_PROMPT = [
  "Write one Final Round clue about the theme. It should be a little harder than the board clues, but still fair.",
  DIFFICULTY_LADDER,
  "As the Final Round clue, pitch it at the bottom of that ladder.",
  "Its category must not match any title in usedTitles.",
  'Reply format: {"category":"...","clueText":"...","answer":"..."}',
].join("\n");

/** A board written from a typed theme is always stored as mixed, so the AI is told that. */
const THEMED_DIFFICULTY = DEFAULT_GAME_DIFFICULTY;

export type ThemedBoardFailureReason = ClaudeErrorReason | "invalid_theme";
export type ThemedBoardFailure = { ok: false; error: ThemedBoardFailureReason; message: string };
export type ThemedBoardResult = ({ ok: true } & StarterBank) | ThemedBoardFailure;

const UNREADABLE: ThemedBoardFailure = {
  ok: false,
  error: "bad_response",
  message: "The AI's answer could not be read",
};

type Clues5 = StarterCategory["clues"];

/** Exactly five usable pairs, or null. Extra pairs mean the reply is not what was asked for. */
function fiveClues(raw: unknown): Clues5 | null {
  if (!Array.isArray(raw) || raw.length !== CLUES_PER_CATEGORY) return null;
  const pairs = usablePairs(raw);
  if (pairs.length !== CLUES_PER_CATEGORY) return null;
  const clues: StarterClue[] = pairs.map(({ clueText, answer }) => ({ clue: clueText, answer }));
  return clues as unknown as Clues5;
}

/** Records a title as used. False if it repeats one already seen. */
function claimTitle(seen: Set<string>, title: string): boolean {
  const key = comparable(title);
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}

async function generateRound(
  theme: string,
  round: RoundNumber,
  seen: Set<string>,
  deps?: ClaudeDeps,
): Promise<{ ok: true; categories: StarterCategory[] } | ThemedBoardFailure> {
  const reply = await askClaude(
    {
      system: SYSTEM_PROMPT,
      maxTokens: ROUND_MAX_TOKENS,
      timeoutMs: ROUND_TIMEOUT_MS,
      prompt: `${ROUND_CATEGORIES_PROMPT}\n\n${dataSection({ theme, round, usedTitles: [...seen], difficulty: THEMED_DIFFICULTY })}`,
    },
    deps,
  );
  if (!reply.ok) return { ok: false, error: reply.error, message: reply.message };

  const raw = parseObject(reply.text)?.categories;
  if (!Array.isArray(raw) || raw.length !== CATEGORIES_PER_ROUND) return UNREADABLE;

  const categories: StarterCategory[] = [];
  for (const item of raw as ({ title?: unknown; clues?: unknown } | null)[]) {
    const title = usableText(item?.title, CATEGORY_TITLE_MAX_LENGTH);
    const clues = fiveClues(item?.clues);
    if (!title || !clues || !claimTitle(seen, title)) return UNREADABLE;
    categories.push({ title, difficulty: "medium", clues });
  }
  return { ok: true, categories };
}

async function generateFinalClue(
  theme: string,
  seen: Set<string>,
  deps?: ClaudeDeps,
): Promise<{ ok: true; finalClue: StarterFinalClue } | ThemedBoardFailure> {
  const reply = await askClaude(
    { system: SYSTEM_PROMPT, prompt: `${FINAL_ROUND_PROMPT}\n\n${dataSection({ theme, usedTitles: [...seen], difficulty: THEMED_DIFFICULTY })}` },
    deps,
  );
  if (!reply.ok) return { ok: false, error: reply.error, message: reply.message };

  const parsed = parseObject(reply.text);
  const category = usableText(parsed?.category, CATEGORY_TITLE_MAX_LENGTH);
  const clue = usableText(parsed?.clueText, CLUE_TEXT_MAX_LENGTH);
  const answer = usableText(parsed?.answer, ANSWER_MAX_LENGTH);
  if (!category || !clue || !answer || !claimTitle(seen, category)) return UNREADABLE;
  return { ok: true, finalClue: { category, clue, answer } };
}

/**
 * Generates the categories for `rounds` rounds (6 each) and, if `finalRound`
 * is true, one Final Round clue. Makes at most `rounds + 1` requests.
 */
export async function generateThemedBoard(
  theme: string,
  rounds: RoundNumber,
  finalRound: boolean,
  deps?: ClaudeDeps,
): Promise<ThemedBoardResult> {
  const checked = validateText(theme, THEME_MAX_LENGTH, "theme", "The theme");
  if (!checked.ok || !checked.value) {
    return { ok: false, error: "invalid_theme", message: checked.ok ? "Enter a theme" : checked.message };
  }

  const seen = new Set<string>();
  const categories: StarterCategory[] = [];
  for (let round = 1; round <= rounds; round++) {
    const result = await generateRound(checked.value, round as RoundNumber, seen, deps);
    if (!result.ok) return result;
    categories.push(...result.categories);
  }

  const finalClues: StarterFinalClue[] = [];
  if (finalRound) {
    const result = await generateFinalClue(checked.value, seen, deps);
    if (!result.ok) return result;
    finalClues.push(result.finalClue);
  }
  return { ok: true, categories, finalClues };
}
