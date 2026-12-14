/**
 * Deleting a game. Only the games row is deleted here: the schema's cascades
 * remove its categories, clues, Final Round and any live sessions.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";
import { isGameId } from "./queries";

export type DeleteGameResult = { ok: true } | { ok: false; reason: "not_found" | "failed" };

/**
 * Deletes one of the host's own games. Pass the request-scoped server client,
 * never the service-role client. Row-level security limits the delete to the
 * signed-in host's rows; the host filter repeats that in the query itself.
 * `hostId` must come from the session, never from the browser.
 */
export async function deleteGame(
  supabase: SupabaseClient<Database>,
  gameId: string,
  hostId: string,
): Promise<DeleteGameResult> {
  if (!isGameId(gameId)) return { ok: false, reason: "not_found" };

  try {
    const { data, error } = await supabase
      .from("games")
      .delete()
      .eq("id", gameId)
      .eq("host_id", hostId)
      .select("id");
    if (error) {
      console.error("[delete-game]", error.message);
      return { ok: false, reason: "failed" };
    }
    // No row means it does not exist or belongs to someone else.
    return data && data.length > 0 ? { ok: true } : { ok: false, reason: "not_found" };
  } catch (error) {
    console.error("[delete-game]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}
