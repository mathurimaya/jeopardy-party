"use server";

import { revalidatePath } from "next/cache";
import { endSessionAction } from "@/app/games/[gameId]/control/actions";
import { getSignedInHost } from "@/lib/auth/session";
import { findActiveSession } from "@/lib/game/launch-game";
import { supabaseSessionRepo } from "@/lib/game/store";
import { deleteGame } from "@/lib/games/delete-game";
import { duplicateGame } from "@/lib/games/duplicate-game";
import { createClient } from "@/lib/supabase/server";

export type GameActionState = { status: "done" } | { status: "signed_out" } | { status: "error"; message: string };

const NOT_FOUND = "That game couldn't be found.";
const MESSAGES = {
  duplicate: "The game couldn't be duplicated. Please try again.",
  delete: "The game couldn't be deleted. Please try again.",
  end: "The game couldn't be ended. Please try again.",
} as const;

function failure(reason: "not_found" | "failed", action: keyof typeof MESSAGES): GameActionState {
  return { status: "error", message: reason === "not_found" ? NOT_FOUND : MESSAGES[action] };
}

/** Duplicate button action. Checks the host first (fail closed). */
export async function duplicateGameAction(gameId: unknown): Promise<GameActionState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  // Arguments come from the client, so the type is not guaranteed.
  if (typeof gameId !== "string") return failure("not_found", "duplicate");

  const result = await duplicateGame(await createClient(), gameId);
  if (!result.ok) return failure(result.reason, "duplicate");
  revalidatePath("/games");
  return { status: "done" };
}

/** Delete button action. The confirmation step is in the browser, before this. */
export async function deleteGameAction(gameId: unknown): Promise<GameActionState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  if (typeof gameId !== "string") return failure("not_found", "delete");

  const result = await deleteGame(await createClient(), gameId, host.id);
  if (!result.ok) {
    // Already gone (deleted in another tab): drop it from the list too.
    if (result.reason === "not_found") revalidatePath("/games");
    return failure(result.reason, "delete");
  }
  revalidatePath("/games");
  return { status: "done" };
}

/**
 * End game on My Games. Only the game id comes from the client: the session and
 * its version are looked up here, where row-level security hides other hosts'
 * sessions, and ending goes through the control panel's own action.
 */
export async function endGameAction(gameId: unknown): Promise<GameActionState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  if (typeof gameId !== "string") return failure("not_found", "end");

  try {
    const supabase = await createClient();
    const active = await findActiveSession(supabase, gameId);
    const session = active && (await supabaseSessionRepo(supabase).load(active.id));
    if (active && session) {
      const result = await endSessionAction(active.id, session.version);
      if (!result.ok) {
        if (result.reason === "signed_out") return { status: "signed_out" };
        // "ended" means another tab got there first, which is what was asked.
        if (result.reason !== "ended") return failure("failed", "end");
      }
    }
  } catch (error) {
    console.error("[my-games]", error instanceof Error ? error.message : error);
    return failure("failed", "end");
  }
  // Also when nothing was running (ended elsewhere): the row is out of date.
  revalidatePath("/games");
  return { status: "done" };
}
