/**
 * Loading and broadcasting the answer-free view of a session.
 *
 * Players have no account, so this reads with the admin client. That is safe
 * only because everything it returns goes through projectState: never return a
 * row or the engine state from here.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameId } from "@/lib/games/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types/db";
import { isFinalPhase } from "./engine";
import {
  FINAL_CLUE_PHASES,
  projectState,
  SESSION_EVENT,
  sessionChannel,
  type PublicView,
} from "./projection";
import { supabaseSessionRepo } from "./store";

/** The public view, or null if there is no such session. */
export async function loadPublicView(
  sessionId: string,
  admin: SupabaseClient<Database> = createAdminClient(),
): Promise<PublicView | null> {
  if (!isGameId(sessionId)) return null;
  const session = await supabaseSessionRepo(admin).load(sessionId);
  if (!session) return null;

  const { phase, finalRoundEnabled } = session.state;
  if (!finalRoundEnabled || (!isFinalPhase(phase) && phase !== "game_over")) {
    return projectState(session.state, { sessionId, version: session.version });
  }

  // Only the category, the progress columns and, once it is showing, the clue.
  // The one answer read is that of the player being revealed.
  const { data: finalRound, error: finalError } = await admin
    .from("game_final_rounds")
    .select(FINAL_CLUE_PHASES.has(phase) ? "category, clue_text" : "category")
    .eq("game_id", session.gameId)
    .maybeSingle<{ category: string; clue_text?: string }>();
  if (finalError) throw new Error(`Could not load the Final Round: ${finalError.message}`);
  const { data: entries, error: entriesError } = await admin
    .from("session_final_entries")
    .select("player_id, wager, submitted_at, result")
    .eq("session_id", sessionId);
  if (entriesError) throw new Error(`Could not load the Final Round: ${entriesError.message}`);

  const revealedId = phase === "final_reveal" ? session.state.final?.revealedId : null;
  let revealedAnswer: { playerId: string; answer: string } | null = null;
  if (revealedId) {
    const { data: row, error: answerError } = await admin
      .from("session_final_entries")
      .select("answer")
      .eq("session_id", sessionId)
      .eq("player_id", revealedId)
      .maybeSingle();
    if (answerError) throw new Error(`Could not load the Final Round: ${answerError.message}`);
    revealedAnswer = { playerId: revealedId, answer: row?.answer ?? "" };
  }

  return projectState(session.state, {
    sessionId,
    version: session.version,
    revealedAnswer,
    finalCategory: finalRound?.category,
    finalClue: finalRound?.clue_text,
    now: Date.now(),
    finalEntries: entries ?? [],
  });
}

/**
 * Broadcasts the current public view to the session's channel. Call after every
 * change. Never throws: the change is already saved, and clients also reload
 * when they reconnect.
 */
export async function publishSession(
  sessionId: string,
  admin?: SupabaseClient<Database>,
): Promise<void> {
  try {
    const client = admin ?? createAdminClient();
    const view = await loadPublicView(sessionId, client);
    if (!view) return;
    const channel = client.channel(sessionChannel(sessionId));
    try {
      const sent = await channel.httpSend(SESSION_EVENT, view);
      if (!sent.success) console.error("[broadcast]", sent.error);
    } finally {
      await client.removeChannel(channel);
    }
  } catch (error) {
    console.error("[broadcast]", error instanceof Error ? error.message : error);
  }
}
