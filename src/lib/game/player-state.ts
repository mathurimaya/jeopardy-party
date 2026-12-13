/**
 * What a joined phone needs to draw itself: the public view of its session and
 * which player it is. Nothing else leaves here: the device token stays on the
 * server, and the view is the answer-free projection.
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PublicView } from "./projection";
import { resolveSessionPlayer, type ResolveDeps } from "./player-session";
import { loadPublicView } from "./public-view";
import { supabaseSessionRepo } from "./store";

export type PhoneState = { view: PublicView; playerId: string };

/** Null if this phone's cookie matches no player in the session, or they were removed. */
export async function loadPlayerState(
  sessionId: string,
  { admin, readCookie }: ResolveDeps = {},
): Promise<PhoneState | null> {
  const player = await resolveSessionPlayer(sessionId, { admin, readCookie });
  if (!player) return null;
  const view = await loadPublicView(sessionId, admin);
  return view ? { view, playerId: player.playerId } : null;
}

/**
 * This phone's locked Double Eureka! wager. Null unless its cookie is the picker
 * and the clue is showing: the amount is never part of the public view.
 */
export async function loadLockedWager(
  sessionId: string,
  { admin, readCookie }: ResolveDeps = {},
): Promise<number | null> {
  const player = await resolveSessionPlayer(sessionId, { admin, readCookie });
  if (!player) return null;
  const session = await supabaseSessionRepo(admin ?? createAdminClient()).load(sessionId);
  const eureka = session?.state.doubleEureka;
  return session?.state.phase === "double_eureka_clue" && eureka?.playerId === player.playerId
    ? eureka.wager
    : null;
}
