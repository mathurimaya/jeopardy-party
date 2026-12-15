/**
 * The Final Round reads and writes the host's steps need. Pass the request-scoped
 * server client, so row-level security limits them to the host's own sessions.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";

/** Gives every listed player without a wager a wager of 0. Wagers already in are kept. */
export async function lockMissingWagers(
  supabase: SupabaseClient<Database>,
  sessionId: string,
  playerIds: readonly string[],
): Promise<void> {
  if (playerIds.length === 0) return;
  const { error } = await supabase.from("session_final_entries").upsert(
    playerIds.map((playerId) => ({ session_id: sessionId, player_id: playerId, wager: 0 })),
    { onConflict: "session_id,player_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Could not lock the wagers: ${error.message}`);
}

/** Each player's wager, by player id. */
export async function loadFinalWagers(
  supabase: SupabaseClient<Database>,
  sessionId: string,
): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("session_final_entries")
    .select("player_id, wager")
    .eq("session_id", sessionId);
  if (error) throw new Error(`Could not load the wagers: ${error.message}`);
  return Object.fromEntries((data ?? []).map((row) => [row.player_id, row.wager ?? 0]));
}

/** The ids of the players who have sent an answer, blank or not. */
export async function loadAnsweredPlayers(
  supabase: SupabaseClient<Database>,
  sessionId: string,
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("session_final_entries")
    .select("player_id, submitted_at")
    .eq("session_id", sessionId);
  if (error) throw new Error(`Could not load the answers: ${error.message}`);
  return new Set((data ?? []).filter((row) => typeof row.submitted_at === "string").map((row) => row.player_id));
}

/** The saved Final Round clue, or "" if there is none. */
export async function loadFinalClueText(
  supabase: SupabaseClient<Database>,
  gameId: string,
): Promise<string> {
  const { data, error } = await supabase
    .from("game_final_rounds")
    .select("clue_text")
    .eq("game_id", gameId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the Final Round: ${error.message}`);
  return data?.clue_text ?? "";
}
