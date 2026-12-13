/**
 * Reading one game for the host. Uses the request-scoped server client, so
 * row-level security returns only the signed-in host's own games: another
 * host's game id simply finds nothing.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, GameRow } from "@/lib/types/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type GameSummary = Pick<GameRow, "id" | "name" | "scheduled_date" | "round_count" | "final_round_enabled"> & {
  categoryCount: number;
};

/** The game with this id if it belongs to the signed-in host, otherwise null. */
export async function getGame(supabase: SupabaseClient<Database>, gameId: string): Promise<GameSummary | null> {
  if (!UUID.test(gameId)) return null;
  const { data, error } = await supabase
    .from("games")
    .select("id, name, scheduled_date, round_count, final_round_enabled")
    .eq("id", gameId)
    .maybeSingle();
  if (error || !data) return null;

  const { count } = await supabase
    .from("game_categories")
    .select("id", { count: "exact", head: true })
    .eq("game_id", gameId);
  return { ...data, categoryCount: count ?? 0 };
}

/** True when an ISO date (YYYY-MM-DD) is before `today` (also YYYY-MM-DD). */
export function isPastDate(isoDate: string, today: string): boolean {
  return isoDate < today;
}
