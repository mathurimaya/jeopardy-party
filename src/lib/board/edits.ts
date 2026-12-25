/**
 * Saving a host's edits to a board: category titles, clues, the Final Round and
 * which cells are Double Eureka!. The free-text editor and the AI accept flow both save through here
 * (by way of the Server Actions in app/games/[gameId]/edit/actions.ts).
 *
 * Every value is validated here, whatever the caller. The text functions only
 * write text columns, and setDoubleEureka only the flag: nothing here writes a
 * value or an owner. Pass the
 * request-scoped server client, never the service-role client: row-level
 * security decides whose rows an id can reach.
 *
 * Keep this file free of server-only imports so forms can use the limits.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canMoveDoubleEureka,
  canSetDoubleEureka,
  DOUBLE_EUREKA_LIMIT_CONSTRAINT,
  doubleEurekaLimitMessage,
} from "@/lib/board/double-eureka";
import type { RoundNumber } from "@/lib/game/rules";
import { isGameId } from "@/lib/games/queries";
import type { Database } from "@/lib/types/db";

// These match the length checks in the database.
export const CATEGORY_TITLE_MAX_LENGTH = 100;
export const CLUE_TEXT_MAX_LENGTH = 500;
export const ANSWER_MAX_LENGTH = 200;
/** The longest idea a host can type for an AI-filled category. */
export const CATEGORY_HINT_MAX_LENGTH = 200;
/** Clues in one category, rows 0 (easiest) to 4. */
export const CLUES_PER_CATEGORY = 5;

export type EditFailure =
  | { ok: false; reason: "invalid"; field: string; message: string }
  /** No such row, or it belongs to another host. */
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "failed" };
export type EditResult = { ok: true } | EditFailure;

export type TextResult = { ok: true; value: string } | { ok: false; reason: "invalid"; field: string; message: string };

/**
 * Trims the value and checks it fits. An empty string is allowed, as in the
 * database. `field` and `label` say which input was wrong.
 */
export function validateText(raw: unknown, max: number, field: string, label: string): TextResult {
  const invalid = (message: string) => ({ ok: false, reason: "invalid", field, message }) as const;
  if (typeof raw !== "string") return invalid(`${label} must be text.`);
  // Forms send line breaks as CRLF, which would count twice against the limit.
  const value = raw.replace(/\r\n?/g, "\n").trim();
  // Postgres cannot store a NUL character.
  if (value.includes("\0")) return invalid(`${label} has a character that can't be saved.`);
  // Spread counts code points like char_length does, so an emoji is not counted twice.
  if ([...value].length > max) return invalid(`${label} must be ${max} characters or fewer.`);
  return { ok: true, value };
}

type Texts<K extends string> = { ok: true; values: Record<K, string> } | Extract<TextResult, { ok: false }>;

/** Validates several inputs, stopping at the first one that is wrong. */
function validateAll<K extends string>(inputs: Record<K, [raw: unknown, max: number, label: string]>): Texts<K> {
  const values = {} as Record<K, string>;
  for (const field of Object.keys(inputs) as K[]) {
    const [raw, max, label] = inputs[field];
    const result = validateText(raw, max, field, label);
    if (!result.ok) return result;
    values[field] = result.value;
  }
  return { ok: true, values };
}

export const NOT_FOUND = { ok: false, reason: "not_found" } as const;
export const FAILED = { ok: false, reason: "failed" } as const;

export const isId = (value: unknown): value is string => typeof value === "string" && isGameId(value);

type Response = { data: unknown[] | null; error: { message: string } | null };

/**
 * Runs one query that returns the rows it touched. Row-level security hides
 * other hosts' rows without an error, so no rows means not found, not saved.
 */
export async function touched(query: () => PromiseLike<Response>): Promise<EditResult> {
  try {
    const { data, error } = await query();
    if (error) {
      console.error("[board-edits]", error.message);
      return FAILED;
    }
    return data && data.length > 0 ? { ok: true } : NOT_FOUND;
  } catch (error) {
    console.error("[board-edits]", error instanceof Error ? error.message : error);
    return FAILED;
  }
}

export async function updateCategoryTitle(
  supabase: SupabaseClient<Database>,
  categoryId: unknown,
  title: unknown,
): Promise<EditResult> {
  const text = validateAll({ title: [title, CATEGORY_TITLE_MAX_LENGTH, "The category title"] });
  if (!text.ok) return text;
  if (!isId(categoryId)) return NOT_FOUND;

  return touched(() =>
    supabase.from("game_categories").update({ title: text.values.title }).eq("id", categoryId).select("id"),
  );
}

export async function updateClue(
  supabase: SupabaseClient<Database>,
  clueId: unknown,
  input: { clueText: unknown; answer: unknown },
): Promise<EditResult> {
  const text = validateAll({
    clueText: [input.clueText, CLUE_TEXT_MAX_LENGTH, "The clue"],
    answer: [input.answer, ANSWER_MAX_LENGTH, "The answer"],
  });
  if (!text.ok) return text;
  if (!isId(clueId)) return NOT_FOUND;

  const { clueText, answer } = text.values;
  return touched(() =>
    supabase.from("game_clues").update({ clue_text: clueText, answer }).eq("id", clueId).select("id"),
  );
}

/** A game has at most one Final Round, so the game's id picks the row. */
export async function updateFinalRound(
  supabase: SupabaseClient<Database>,
  gameId: unknown,
  input: { category: unknown; clueText: unknown; answer: unknown },
): Promise<EditResult> {
  const text = validateAll({
    category: [input.category, CATEGORY_TITLE_MAX_LENGTH, "The Final Round category"],
    clueText: [input.clueText, CLUE_TEXT_MAX_LENGTH, "The Final Round clue"],
    answer: [input.answer, ANSWER_MAX_LENGTH, "The Final Round answer"],
  });
  if (!text.ok) return text;
  if (!isId(gameId)) return NOT_FOUND;

  const { category, clueText, answer } = text.values;
  return touched(() =>
    supabase
      .from("game_final_rounds")
      .update({ category, clue_text: clueText, answer })
      .eq("game_id", gameId)
      .select("id"),
  );
}

export type ClueTextInput = { clueText: unknown; answer: unknown };

/**
 * Replaces a column's title and the text of its five clues (`clues` is indexed
 * by row). Everything is validated here, before the database is called. The
 * save is then one database function call (replace_category_content, migration
 * 0008), so it is all or nothing: a "failed" result leaves the column as it was.
 */
export async function replaceCategory(
  supabase: SupabaseClient<Database>,
  categoryId: unknown,
  input: { title: unknown; clues: readonly ClueTextInput[] },
): Promise<EditResult> {
  const title = validateAll({ title: [input.title, CATEGORY_TITLE_MAX_LENGTH, "The category title"] });
  if (!title.ok) return title;

  if (input.clues.length !== CLUES_PER_CATEGORY) {
    return { ok: false, reason: "invalid", field: "clues", message: `A category needs ${CLUES_PER_CATEGORY} clues.` };
  }
  const clues: { clue_text: string; answer: string }[] = [];
  for (const [row, clue] of input.clues.entries()) {
    const text = validateAll({
      [`clueText${row}`]: [clue.clueText, CLUE_TEXT_MAX_LENGTH, `Clue ${row + 1}`],
      [`answer${row}`]: [clue.answer, ANSWER_MAX_LENGTH, `Answer ${row + 1}`],
    });
    if (!text.ok) return text;
    clues.push({ clue_text: text.values[`clueText${row}`], answer: text.values[`answer${row}`] });
  }
  if (!isId(categoryId)) return NOT_FOUND;

  // The function runs as the signed-in host, so another host's column matches
  // no row and it raises "not found" (SQLSTATE P0002), changing nothing.
  try {
    const { error } = await supabase.rpc("replace_category_content", {
      p_category_id: categoryId,
      p_title: title.values.title,
      p_clues: clues,
    });
    if (!error) return { ok: true };
    if (error.code === "P0002") return NOT_FOUND;
    console.error("[board-edits]", error.message);
    return FAILED;
  } catch (error) {
    console.error("[board-edits]", error instanceof Error ? error.message : error);
    return FAILED;
  }
}

export type DoubleEurekaResult = EditResult | { ok: false; reason: "limit"; message: string };

const overLimit = (round: RoundNumber) =>
  ({ ok: false, reason: "limit", message: doubleEurekaLimitMessage(round) }) as const;

/**
 * Marks or unmarks one cell as Double Eureka!. In a full round with one of
 * them, marking another cell moves it there. In a full round with more, no
 * other cell is changed: the host has to unmark one first. The count read here
 * can be stale if two tabs save at once, so the database checks again.
 *
 * A move is two writes (the old cell off, then the new one on), not one
 * transaction: if the second fails, the old cell is marked again.
 */
export async function setDoubleEureka(
  supabase: SupabaseClient<Database>,
  clueId: unknown,
  on: unknown,
): Promise<DoubleEurekaResult> {
  if (typeof on !== "boolean") {
    return { ok: false, reason: "invalid", field: "on", message: "Choose whether the cell is Double Eureka!." };
  }
  if (!isId(clueId)) return NOT_FOUND;

  const write = () => supabase.from("game_clues").update({ is_double_eureka: on }).eq("id", clueId).select("id");
  if (!on) return touched(write);

  let round: RoundNumber;
  /** The cells that give up their mark so this one can have it. */
  let previous: string[] = [];
  try {
    // Another host's rows are invisible here, so they read as not found.
    const clue = await supabase.from("game_clues").select("category_id, is_double_eureka").eq("id", clueId);
    if (clue.error) throw clue.error;
    if (!clue.data[0]) return NOT_FOUND;
    const { category_id, is_double_eureka } = clue.data[0];

    const category = await supabase.from("game_categories").select("game_id, round").eq("id", category_id);
    if (category.error) throw category.error;
    if (!category.data[0]) return NOT_FOUND;
    round = category.data[0].round as RoundNumber;

    const columns = await supabase
      .from("game_categories")
      .select("id")
      .eq("game_id", category.data[0].game_id)
      .eq("round", round);
    if (columns.error) throw columns.error;
    const marked = await supabase
      .from("game_clues")
      .select("id")
      .eq("is_double_eureka", true)
      .in(
        "category_id",
        columns.data.map((column) => column.id),
      );
    if (marked.error) throw marked.error;

    const change = { round, chosen: marked.data.length, alreadyOn: is_double_eureka, on };
    if (!canSetDoubleEureka(change)) {
      if (!canMoveDoubleEureka(round)) return overLimit(round);
      previous = marked.data.map((cell) => cell.id);
    }
  } catch (error) {
    console.error("[board-edits]", (error as { message?: string }).message ?? error);
    return FAILED;
  }

  const flagPrevious = (flag: boolean) =>
    touched(() => supabase.from("game_clues").update({ is_double_eureka: flag }).in("id", previous).select("id"));
  if (previous.length > 0) {
    // Off first: the database refuses the new mark while the old one is there.
    const cleared = await flagPrevious(false);
    if (!cleared.ok && cleared.reason === "failed") {
      // The write may have landed even so.
      await flagPrevious(true);
      return FAILED;
    }
  }

  // Another tab can fill the round between the count and this write.
  let refused = false;
  const saved = await touched(async () => {
    const response = await write();
    refused = response.error?.message.includes(DOUBLE_EUREKA_LIMIT_CONSTRAINT) ?? false;
    return response;
  });
  // Put the mark back. If another tab has taken the slot, the database refuses this.
  if (!saved.ok && previous.length > 0) await flagPrevious(true);
  return refused ? overLimit(round) : saved;
}
