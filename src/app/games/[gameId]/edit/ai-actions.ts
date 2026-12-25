"use server";

/**
 * AI suggestions for the board editor. These only read: the host accepts a
 * suggestion through the actions in ./actions.ts, which validate it again.
 *
 * Every call to the AI costs money, so the host is checked first (fail closed)
 * and the clue or category must be one the database lets this host see.
 * Row-level security hides other hosts' rows. Then the host's suggestion cap is
 * taken, just before the call.
 */
import { SUGGESTION_THROTTLE_MESSAGE, suggestionThrottle } from "@/lib/ai/generation-throttle";
import {
  CATEGORY_HINT_MAX_LENGTH,
  suggestClueAlternatives,
  suggestReplacementCategory,
  type ClueSuggestion,
  type SuggestionFailure,
} from "@/lib/ai/suggestions";
import { getSignedInHost } from "@/lib/auth/session";
import { validateText } from "@/lib/board/edits";
import { DEFAULT_GAME_DIFFICULTY, DEFAULT_SUGGESTION_LEVEL, isGameDifficulty, isSuggestionLevel } from "@/lib/game/rules";
import { isGameId } from "@/lib/games/queries";
import { readGameSettings } from "@/lib/games/settings";
import { createClient } from "@/lib/supabase/server";

type AiFailure =
  | { status: "idle" }
  | { status: "signed_out" }
  /** `reason` is why the AI gave nothing, unless it is one of the first three. */
  | { status: "error"; reason: "invalid" | "not_found" | "failed" | SuggestionFailure["error"]; message: string };

export type ClueSuggestionState = AiFailure | { status: "suggestions"; suggestions: ClueSuggestion[] };
export type CategorySuggestionState = AiFailure | { status: "suggestion"; title: string; clues: ClueSuggestion[] };

type Client = Awaited<ReturnType<typeof createClient>>;

const isId = (value: unknown): value is string => typeof value === "string" && isGameId(value);

const notFound = (what: string) =>
  ({ status: "error", reason: "not_found", message: `That ${what} couldn't be found.` }) as const;

const tooMany = { status: "error", reason: "rate_limited", message: SUGGESTION_THROTTLE_MESSAGE } as const;

const aiError = ({ error, message }: SuggestionFailure) =>
  ({
    status: "error",
    reason: error,
    message:
      error === "unavailable"
        ? "AI suggestions aren't available right now. You can still edit the board yourself."
        : `${message}. Try again, or edit the board yourself.`,
  }) as const;

/** Checks the host and the form, and turns a failed lookup into a message. */
async function suggest<State>(
  formData: unknown,
  run: (supabase: Client, form: FormData, hostId: string) => Promise<State>,
): Promise<State | AiFailure> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  // Arguments come from the client, so the type is not guaranteed.
  if (!(formData instanceof FormData)) {
    return { status: "error", reason: "invalid", message: "That request couldn't be read." };
  }
  try {
    return await run(await createClient(), formData, host.id);
  } catch (error) {
    console.error("[ai-actions]", (error as { message?: string } | null)?.message ?? error);
    return { status: "error", reason: "failed", message: "Couldn't get a suggestion. Please try again." };
  }
}

/** The board's difficulty, read from the database. "mixed" when it isn't known. */
async function boardDifficulty(supabase: Client, gameId: string) {
  const difficulty = (await readGameSettings(supabase, gameId))?.difficulty;
  return isGameDifficulty(difficulty) ? difficulty : DEFAULT_GAME_DIFFICULTY;
}

/** Form fields: clueId, level (easier, similar or harder; anything else means similar). */
export async function suggestClueAlternativesAction(
  _previous: ClueSuggestionState,
  formData: FormData,
): Promise<ClueSuggestionState> {
  return suggest<ClueSuggestionState>(formData, async (supabase, form, hostId) => {
    const clueId = form.get("clueId");
    if (!isId(clueId)) return notFound("clue");
    const asked = form.get("level");
    const level = isSuggestionLevel(asked) ? asked : DEFAULT_SUGGESTION_LEVEL;

    const clue = await supabase.from("game_clues").select("category_id, value, clue_text, answer").eq("id", clueId);
    if (clue.error) throw clue.error;
    if (!clue.data[0]) return notFound("clue");
    const { category_id, value, clue_text, answer } = clue.data[0];

    const category = await supabase.from("game_categories").select("title, game_id").eq("id", category_id);
    if (category.error) throw category.error;
    if (!category.data[0]) return notFound("clue");

    if (!suggestionThrottle.take(hostId)) return tooMany;
    const result = await suggestClueAlternatives({
      categoryTitle: category.data[0].title,
      value,
      clueText: clue_text,
      answer,
      difficulty: await boardDifficulty(supabase, category.data[0].game_id),
      level,
    });
    return result.ok ? { status: "suggestions", suggestions: result.suggestions } : aiError(result);
  });
}

/** Form fields: categoryId, hint (optional). */
export async function suggestReplacementCategoryAction(
  _previous: CategorySuggestionState,
  formData: FormData,
): Promise<CategorySuggestionState> {
  return suggest<CategorySuggestionState>(formData, async (supabase, form, hostId) => {
    const hint = validateText(form.get("hint") ?? "", CATEGORY_HINT_MAX_LENGTH, "hint", "The hint");
    if (!hint.ok) return { status: "error", reason: "invalid", message: hint.message };
    const categoryId = form.get("categoryId");
    if (!isId(categoryId)) return notFound("category");

    const category = await supabase.from("game_categories").select("game_id, round").eq("id", categoryId);
    if (category.error) throw category.error;
    if (!category.data[0]) return notFound("category");
    const { game_id, round } = category.data[0];

    // Both rounds, so a new column doesn't repeat one the players see later.
    const columns = await supabase.from("game_categories").select("title").eq("game_id", game_id);
    if (columns.error) throw columns.error;

    if (!suggestionThrottle.take(hostId)) return tooMany;
    const result = await suggestReplacementCategory({
      round,
      usedTitles: columns.data.map((column) => column.title).filter(Boolean),
      hint: hint.value,
      difficulty: await boardDifficulty(supabase, game_id),
    });
    return result.ok ? { status: "suggestion", title: result.title, clues: result.clues } : aiError(result);
  });
}
