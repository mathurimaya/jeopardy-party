/**
 * Rebuilding a game's board from Settings ("New board..."): validates the
 * Rounds, Clues and Difficulty choices, generates a fresh board and swaps it in
 * through the database's replace_board function (one transaction, so a failure
 * never leaves a half-empty board). Pass the request-scoped server client,
 * never the service-role client: row-level security decides whose game an id
 * can reach.
 *
 * The Final Round setting is kept as it is. A Final Round clue is always
 * generated and stored, so turning the Final Round on later still finds one.
 * It is refused while a session is live, so players never see the board change.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EditResult } from "@/lib/board/edits";
import { removeGameImages } from "@/lib/board/media";
import { findActiveSession } from "@/lib/game/launch-game";
import { generateBoard, type RandomSource } from "@/lib/game/generate-board";
import { isGameDifficulty } from "@/lib/game/rules";
import { getStarterBank, isCluePack } from "@/lib/starter-bank/packs";
import type { Database } from "@/lib/types/db";
import { isGameId } from "./queries";

export type RebuildResult =
  | EditResult
  /** A session is running, so the board can't change under its players. */
  | { ok: false; reason: "live"; message: string };

/** Postgres codes replace_board raises: not found (P0002) and object in use (55006). */
const NOT_FOUND = "P0002";
const LIVE = "55006";

export const REBUILD_LIVE_MESSAGE = "This game is live right now, so its board can't be changed.";

export async function rebuildBoard(
  supabase: SupabaseClient<Database>,
  gameId: unknown,
  input: { rounds: unknown; pack: unknown; difficulty: unknown },
  random: RandomSource = Math.random,
): Promise<RebuildResult> {
  const invalid = (field: string, message: string): RebuildResult => ({ ok: false, reason: "invalid", field, message });
  if (input.rounds !== "1" && input.rounds !== "2") return invalid("rounds", "Choose 1 or 2 rounds.");
  if (!isCluePack(input.pack)) return invalid("pack", "Choose which clues to use.");
  if (!isGameDifficulty(input.difficulty)) return invalid("difficulty", "Choose how hard the categories should be.");
  if (typeof gameId !== "string" || !isGameId(gameId)) return { ok: false, reason: "not_found" };
  const rounds = input.rounds === "1" ? 1 : 2;

  try {
    // Row-level security: another host's game comes back empty.
    const { data: game, error: readError } = await supabase
      .from("games")
      .select("id")
      .eq("id", gameId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!game) return { ok: false, reason: "not_found" };

    if (await findActiveSession(supabase, gameId)) return { ok: false, reason: "live", message: REBUILD_LIVE_MESSAGE };

    const board = generateBoard(
      { rounds, finalRound: true, difficulty: input.difficulty },
      random,
      getStarterBank(input.pack),
    );
    const { error } = await supabase.rpc("replace_board", {
      p_game_id: gameId,
      p_round_count: rounds,
      p_board: board,
    });
    if (error) {
      // The function re-checks both, in case something changed since the reads above.
      if (error.code === LIVE) return { ok: false, reason: "live", message: REBUILD_LIVE_MESSAGE };
      if (error.code === NOT_FOUND) return { ok: false, reason: "not_found" };
      throw new Error(error.message);
    }
    // The old clues are gone, so every picture stored for this game is now orphaned.
    await removeGameImages(supabase, gameId);
    return { ok: true };
  } catch (error) {
    console.error("[rebuild-board]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}
