/**
 * Launching a game: one live session per game at a time.
 *
 * Always pass the request-scoped server client (createClient from
 * @/lib/supabase/server), never the service-role client: row-level security is
 * what stops one host launching, or reading, another host's game.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameId } from "@/lib/games/queries";
import type { Database, LiveSessionRow } from "@/lib/types/db";
import { createInitialState } from "./engine";
import { generateJoinCode } from "./join-code";

/** Unique indexes on live_sessions, as Postgres names them in a 23505 error. */
const JOIN_CODE_INDEX = "live_sessions_active_join_code_key";
const ONE_PER_GAME_INDEX = "live_sessions_one_active_per_game_key";
const MAX_CODE_ATTEMPTS = 5;

export type LaunchResult =
  | { ok: true; sessionId: string; reused: boolean }
  | { ok: false; reason: "not_found" | "invalid_board" | "no_final_round" | "no_join_code" };

export type ActiveSession = Pick<LiveSessionRow, "id" | "join_code" | "status">;

/** The game's session that has not ended, or null. Never loads the state (it holds answers). */
export async function findActiveSession(
  supabase: SupabaseClient<Database>,
  gameId: string,
): Promise<ActiveSession | null> {
  if (!isGameId(gameId)) return null;
  const { data, error } = await supabase
    .from("live_sessions")
    .select("id, join_code, status")
    .eq("game_id", gameId)
    .is("ended_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the session: ${error.message}`);
  return data ?? null;
}

/**
 * Returns the game's active session, creating one if there is none. A game the
 * signed-in host does not own is "not_found". Throws if the database fails.
 */
export async function launchGame(
  supabase: SupabaseClient<Database>,
  gameId: string,
  makeCode: () => string = generateJoinCode,
): Promise<LaunchResult> {
  if (!isGameId(gameId)) return { ok: false, reason: "not_found" };

  const { data: game, error: gameError } = await supabase
    .from("games")
    .select("id, round_count, final_round_enabled")
    .eq("id", gameId)
    .maybeSingle();
  if (gameError) throw new Error(`Could not load the game: ${gameError.message}`);
  if (!game) return { ok: false, reason: "not_found" };

  const existing = await findActiveSession(supabase, gameId);
  if (existing) return { ok: true, sessionId: existing.id, reused: true };

  const { data: categories, error: categoriesError } = await supabase
    .from("game_categories")
    .select("*")
    .eq("game_id", gameId);
  if (categoriesError) throw new Error(`Could not load the board: ${categoriesError.message}`);

  const { data: clues, error: cluesError } = await supabase
    .from("game_clues")
    .select("*")
    .in(
      "category_id",
      (categories ?? []).map((category) => category.id),
    );
  if (cluesError) throw new Error(`Could not load the board: ${cluesError.message}`);

  let finalRound: { id: string } | null = null;
  if (game.final_round_enabled) {
    const { data, error: finalError } = await supabase
      .from("game_final_rounds")
      .select("id, clue_text")
      .eq("game_id", gameId)
      .maybeSingle();
    if (finalError) throw new Error(`Could not load the Final Round: ${finalError.message}`);
    if (!data) return { ok: false, reason: "no_final_round" };
    // A blank clue is no Final Round: the game goes straight to game over.
    finalRound = data.clue_text?.trim() === "" ? null : data;
  }

  const initial = createInitialState({
    game,
    categories: categories ?? [],
    clues: clues ?? [],
    finalRound,
  });
  if (!initial.ok) return { ok: false, reason: "invalid_board" };

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const { data, error } = await supabase
      .from("live_sessions")
      .insert({ game_id: gameId, join_code: makeCode(), state: initial.state })
      .select("id")
      .single();
    if (!error) return { ok: true, sessionId: data.id, reused: false };

    if (error.code === "23505") {
      // Another launch of this game got there first: use its session.
      if (error.message.includes(ONE_PER_GAME_INDEX)) {
        const winner = await findActiveSession(supabase, gameId);
        if (winner) return { ok: true, sessionId: winner.id, reused: true };
      }
      // The code is taken by an active session (perhaps another host's): try another.
      if (error.message.includes(JOIN_CODE_INDEX)) continue;
    }
    throw new Error(`Could not create the session: ${error.message}`);
  }
  return { ok: false, reason: "no_join_code" };
}
