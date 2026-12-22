/**
 * Editing a game's settings from the game page: name, date and whether it has a
 * Final Round. Validation is the New game form's own (validate.ts). Pass the
 * request-scoped server client, never the service-role client: row-level
 * security decides whose game an id can reach.
 *
 * Turning the Final Round on for a game that has no Final Round clue adds one
 * from the starter bank first, and only then flips the flag, so a game is never
 * left with the Final Round on and no clue. Turning it off only flips the flag:
 * the clue stays stored but is hidden from play.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EditResult } from "@/lib/board/edits";
import { findActiveSession } from "@/lib/game/launch-game";
import { getStarterBank, DEFAULT_CLUE_PACK } from "@/lib/starter-bank/packs";
import type { Database } from "@/lib/types/db";
import { isGameId } from "./queries";
import { gameDateError, gameNameError } from "./validate";

export type SettingsResult =
  | EditResult
  /** A session is running, so the game can't change under its players. */
  | { ok: false; reason: "live"; message: string };

export const LIVE_MESSAGE = "This game is live right now, so its settings can't be changed.";

/** Postgres's unique violation, as when a clue was added by another request meanwhile. */
const UNIQUE_VIOLATION = "23505";

export async function updateGameSettings(
  supabase: SupabaseClient<Database>,
  gameId: unknown,
  input: { name: unknown; date: unknown; finalRound: unknown },
  random: () => number = Math.random,
): Promise<SettingsResult> {
  if (typeof input.name !== "string") {
    return { ok: false, reason: "invalid", field: "name", message: "The name must be text." };
  }
  if (typeof input.date !== "string") {
    return { ok: false, reason: "invalid", field: "date", message: "The date must be text." };
  }
  const name = input.name.trim();
  const date = input.date.trim();
  const nameError = gameNameError(name);
  if (nameError) return { ok: false, reason: "invalid", field: "name", message: nameError };
  const dateError = gameDateError(date);
  if (dateError) return { ok: false, reason: "invalid", field: "date", message: dateError };
  if (input.finalRound !== "true" && input.finalRound !== "false") {
    return { ok: false, reason: "invalid", field: "finalRound", message: "Choose whether to use the Final Round." };
  }
  const finalRound = input.finalRound === "true";
  if (typeof gameId !== "string" || !isGameId(gameId)) return { ok: false, reason: "not_found" };

  try {
    // Row-level security: another host's game comes back empty.
    const { data: game, error: readError } = await supabase
      .from("games")
      .select("id, final_round_enabled")
      .eq("id", gameId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!game) return { ok: false, reason: "not_found" };

    if (await findActiveSession(supabase, gameId)) return { ok: false, reason: "live", message: LIVE_MESSAGE };

    if (finalRound && !game.final_round_enabled) {
      const { data: existing, error: finalReadError } = await supabase
        .from("game_final_rounds")
        .select("id")
        .eq("game_id", gameId)
        .maybeSingle();
      if (finalReadError) throw new Error(finalReadError.message);
      if (!existing) {
        // The pack a game was built from isn't stored, so the regular clues are used.
        const clues = getStarterBank(DEFAULT_CLUE_PACK).finalClues;
        const clue = clues[Math.min(clues.length - 1, Math.floor(random() * clues.length))];
        const { error: insertError } = await supabase
          .from("game_final_rounds")
          .insert({ game_id: gameId, category: clue.category, clue_text: clue.clue, answer: clue.answer });
        if (insertError && insertError.code !== UNIQUE_VIOLATION) throw new Error(insertError.message);
      }
    }

    const { data, error } = await supabase
      .from("games")
      .update({ name, scheduled_date: date, final_round_enabled: finalRound })
      .eq("id", gameId)
      .select("id");
    if (error) throw new Error(error.message);
    return data && data.length > 0 ? { ok: true } : { ok: false, reason: "not_found" };
  } catch (error) {
    console.error("[game-settings]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}
