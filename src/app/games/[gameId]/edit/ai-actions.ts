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
  suggestFinalClue,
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

export type FinalSuggestionState = AiFailure | { status: "final"; category: string; clueText: string; answer: string };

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

/** Form fields: gameId, level (easier, similar or harder; anything else means similar). */
export async function suggestFinalRoundAction(
  _previous: FinalSuggestionState,
  formData: FormData,
): Promise<FinalSuggestionState> {
  return suggest<FinalSuggestionState>(formData, async (supabase, form, hostId) => {
    const gameId = form.get("gameId");
    if (!isId(gameId)) return notFound("game");
    const asked = form.get("level");
    const level = isSuggestionLevel(asked) ? asked : DEFAULT_SUGGESTION_LEVEL;

    const game = await supabase.from("games").select("final_round_enabled").eq("id", gameId);
    if (game.error) throw game.error;
    if (!game.data[0]) return notFound("game");
    if (!game.data[0].final_round_enabled) {
      return { status: "error", reason: "invalid", message: "The Final Round is turned off for this game." };
    }

    // Accepting only updates the row, so without one there is nothing to suggest for.
    const final = await supabase.from("game_final_rounds").select("category, clue_text, answer").eq("game_id", gameId);
    if (final.error) throw final.error;
    if (!final.data[0]) return notFound("Final Round clue");
    const { category, clue_text, answer } = final.data[0];

    const columns = await supabase.from("game_categories").select("title").eq("game_id", gameId);
    if (columns.error) throw columns.error;
    const settings = await readGameSettings(supabase, gameId);

    if (!suggestionThrottle.take(hostId)) return tooMany;
    const result = await suggestFinalClue({
      clueText: clue_text,
      answer,
      usedTitles: [...columns.data.map((column) => column.title), category].filter(Boolean),
      theme: settings?.themeText ?? "",
      difficulty: isGameDifficulty(settings?.difficulty) ? settings.difficulty : DEFAULT_GAME_DIFFICULTY,
      level,
    });
    return result.ok
      ? { status: "final", category: result.category, clueText: result.clueText, answer: result.answer }
      : aiError(result);
  });
}
