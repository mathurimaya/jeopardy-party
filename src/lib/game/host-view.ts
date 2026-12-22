/**
 * The host's view of a session, answers included.
 *
 * Always pass the request-scoped server client (createClient from
 * @/lib/supabase/server), never the admin client: row-level security is what
 * returns null for anyone who does not own the game.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, GameFinalRoundRow, SessionFinalEntryRow } from "@/lib/types/db";
import type { GameState } from "./engine";
import { CLUE_MEDIA_BUCKET } from "@/lib/board/media";
import { onScreenClue } from "./projection";
import { supabaseSessionRepo } from "./store";

/** How long the host's picture link works. Every reload mints a fresh one. */
export const HOST_CLUE_IMAGE_LINK_SECONDS = 5 * 60;

/**
 * A signed link to the picture of the clue on screen, made with the host's own
 * (row-level security) client so only the game's owner can ever get one. A
 * failure, or a picture the owner cannot read, just means no thumbnail.
 */
async function signHostClueImage(
  supabase: SupabaseClient<Database>,
  state: GameState,
): Promise<string | undefined> {
  const path = onScreenClue(state)?.imagePath;
  if (!path) return undefined;
  try {
    const { data, error } = await supabase.storage
      .from(CLUE_MEDIA_BUCKET)
      .createSignedUrl(path, HOST_CLUE_IMAGE_LINK_SECONDS);
    if (error) throw error;
    return data?.signedUrl || undefined;
  } catch (error) {
    console.error("[clue-media]", error instanceof Error ? error.message : (error as { message?: string }).message);
    return undefined;
  }
}

export type HostView = {
  sessionId: string;
  gameId: string;
  version: number;
  /** The server's clock when this was loaded, for the Final Round countdown. */
  serverNow: number;
  state: GameState;
  /** A short-lived link to the on-screen clue's picture, for the host only. */
  clueImageUrl?: string;
  /** True once the host has ended the session. */
  ended: boolean;
  finalRound: Pick<GameFinalRoundRow, "category" | "clue_text" | "answer"> | null;
  finalEntries: Pick<SessionFinalEntryRow, "player_id" | "wager" | "answer" | "submitted_at" | "result">[];
};

export async function loadHostView(
  supabase: SupabaseClient<Database>,
  sessionId: string,
): Promise<HostView | null> {
  const session = await supabaseSessionRepo(supabase).load(sessionId);
  if (!session) return null;

  const { data: finalRound, error: finalError } = await supabase
    .from("game_final_rounds")
    .select("category, clue_text, answer")
    .eq("game_id", session.gameId)
    .maybeSingle();
  if (finalError) throw new Error(`Could not load the Final Round: ${finalError.message}`);
  const { data: entries, error: entriesError } = await supabase
    .from("session_final_entries")
    .select("player_id, wager, answer, submitted_at, result")
    .eq("session_id", sessionId);
  if (entriesError) throw new Error(`Could not load the Final Round: ${entriesError.message}`);

  return {
    sessionId: session.id,
    gameId: session.gameId,
    version: session.version,
    serverNow: Date.now(),
    state: session.state,
    clueImageUrl: await signHostClueImage(supabase, session.state),
    ended: session.status === "ended",
    finalRound: finalRound ?? null,
    finalEntries: entries ?? [],
  };
}
