"use server";

import { redirect } from "next/navigation";
import { getSignedInHost } from "@/lib/auth/session";
import { createGame, validateNewGame, type NewGameField, type NewGameValues } from "@/lib/games/create-game";
import { createClient } from "@/lib/supabase/server";

export type NewGameState =
  | { status: "idle" }
  | { status: "invalid"; errors: Partial<Record<NewGameField, string>>; values: NewGameValues };

/**
 * New game form action. Checks the host first (fail closed), validates the
 * form, saves the game with an auto-filled board, then opens the game in the board editor.
 * The owner is never taken from the form: the database uses the session.
 */
export async function createGameAction(_previous: NewGameState, formData: FormData): Promise<NewGameState> {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const validation = validateNewGame(formData);
  if (!validation.ok) return { status: "invalid", errors: validation.errors, values: validation.values };

  const supabase = await createClient();
  const result = await createGame(supabase, validation.input);
  if (!result.ok) {
    const { name, scheduledDate, rounds, finalRound, pack, difficulty } = validation.input;
    return {
      status: "invalid",
      errors: { form: "The game couldn't be saved. Nothing was created. Please try again." },
      values: { name, date: scheduledDate, rounds: String(rounds), finalRound, pack, difficulty },
    };
  }
  // redirect() throws, so it stays outside any try/catch.
  redirect(`/games/${result.gameId}/edit`);
}
