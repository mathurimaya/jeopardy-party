/**
 * Duplicating a game: the source game and its board are read with the host's
 * own client, then saved as a new game through the create_game database
 * function. That is one transaction, so a failure never leaves a partial copy,
 * and it generates new ids for every row. The new game's owner comes from the
 * signed-in session (auth.uid()), never from the input.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Board } from "@/lib/game/generate-board";
import type { Database } from "@/lib/types/db";
import { GAME_NAME_MAX_LENGTH } from "./limits";
import { getGameWithBoard, type GameWithBoard } from "./queries";
import { readGameSettings } from "./settings";

const SUFFIX = " (copy)";

/**
 * The copy's name: "<name> (copy)", shortening the name if needed so the whole
 * thing fits the database's limit. Cuts on whole characters, so an emoji is
 * never split in half.
 */
export function copyGameName(name: string): string {
  let base = "";
  for (const character of name.trim()) {
    if (base.length + character.length + SUFFIX.length > GAME_NAME_MAX_LENGTH) break;
    base += character;
  }
  return `${base.trimEnd()}${SUFFIX}`;
}

/** The stored board in the shape create_game takes. */
function toBoard({ rounds, finalRound }: GameWithBoard): Board {
  return {
    rounds: rounds.map(({ round, categories }) => ({
      round,
      categories: categories.map((category) => ({
        title: category.title,
        clues: category.clues.map((clue) => ({
          row: clue.row,
          value: clue.value,
          clue: clue.clue_text,
          answer: clue.answer,
          isDoubleEureka: clue.is_double_eureka,
        })),
      })),
    })),
    finalClue: finalRound && {
      category: finalRound.category,
      clue: finalRound.clue_text,
      answer: finalRound.answer,
    },
  };
}

export type DuplicateGameResult = { ok: true; gameId: string } | { ok: false; reason: "not_found" | "failed" };

/**
 * Copies one of the signed-in host's games. Pass the request-scoped server
 * client (createClient from @/lib/supabase/server), never the service-role
 * client: row-level security is what stops another host's board being read.
 */
export async function duplicateGame(
  supabase: SupabaseClient<Database>,
  gameId: string,
): Promise<DuplicateGameResult> {
  try {
    const source = await getGameWithBoard(supabase, gameId);
    if (!source) return { ok: false, reason: "not_found" };

    const { game } = source;
    const settings = await readGameSettings(supabase, gameId);
    const { data, error } = await supabase.rpc("create_game", {
      p_name: copyGameName(game.name),
      p_scheduled_date: game.scheduled_date,
      p_round_count: game.round_count,
      p_final_round_enabled: game.final_round_enabled,
      // Always fresh: a reused id would hand back an existing game.
      p_request_id: crypto.randomUUID(),
      p_board: settings ? { ...toBoard(source), settings } : toBoard(source),
    });
    if (error || typeof data !== "string") {
      console.error("[duplicate-game]", error?.message ?? "no game id returned");
      return { ok: false, reason: "failed" };
    }
    return { ok: true, gameId: data };
  } catch (error) {
    console.error("[duplicate-game]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}
