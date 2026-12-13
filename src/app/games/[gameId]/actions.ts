"use server";

import { getSignedInHost } from "@/lib/auth/session";
import { launchGame } from "@/lib/game/launch-game";
import { createClient } from "@/lib/supabase/server";

export type LaunchGameState =
  | { status: "launched"; sessionId: string }
  | { status: "signed_out" }
  | { status: "error"; message: string };

const NOT_FOUND = "That game couldn't be found.";
const TRY_AGAIN = "The game couldn't be launched. Please try again.";

const MESSAGES = {
  not_found: NOT_FOUND,
  invalid_board: "This game's board is incomplete, so it can't be launched.",
  no_final_round: "This game has the Final Round turned on but no Final Round clue, so it can't be launched.",
  no_join_code: TRY_AGAIN,
} as const;

/**
 * Launch button action. Checks the host first (fail closed); row-level security
 * then limits the launch to the host's own games. Only the session id goes back
 * to the browser, never the engine state.
 */
export async function launchGameAction(gameId: unknown): Promise<LaunchGameState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  // Arguments come from the client, so the type is not guaranteed.
  if (typeof gameId !== "string") return { status: "error", message: NOT_FOUND };

  try {
    const result = await launchGame(await createClient(), gameId);
    if (!result.ok) return { status: "error", message: MESSAGES[result.reason] };
    return { status: "launched", sessionId: result.sessionId };
  } catch (error) {
    console.error("[launch]", error instanceof Error ? error.message : error);
    return { status: "error", message: TRY_AGAIN };
  }
}
