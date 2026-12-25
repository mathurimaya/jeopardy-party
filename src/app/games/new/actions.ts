"use server";

import { redirect } from "next/navigation";
import { CUSTOM_THEME } from "./theme-choice";
import { getSignedInHost } from "@/lib/auth/session";
import { generateThemedBoard } from "@/lib/ai/board-generator";
import { generationThrottle, THROTTLE_MESSAGE } from "@/lib/ai/generation-throttle";
import {
  createGame,
  findGameByRequestId,
  validateNewGame,
  validateNewThemedGame,
  type NewGameField,
  type NewGameValues,
} from "@/lib/games/create-game";
import { createClient } from "@/lib/supabase/server";

export type NewGameState =
  | { status: "idle" }
  | { status: "invalid"; errors: Partial<Record<NewGameField, string>>; values: NewGameValues };

/**
 * New game form action. Checks the host first (fail closed), validates the
 * form, saves the game with an auto-filled board, then opens the game page.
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
  redirect(`/games/${result.gameId}`);
}

/** Requests being generated right now (host + request id), so a double submit can't pay twice. Best effort: per server instance; the requestId lookup and the idempotent create_game cover the rest. */
const inFlight = new Set<string>();

/**
 * Themed New game action. Order matters because generation costs money:
 * host check (fail closed), validation, then a look for a game already made
 * with this requestId, and only then the AI call. The board built from the
 * generated bank is saved through create_game with the form's requestId, so
 * a repeat still creates one game. A failure creates nothing.
 */
export async function createThemedGameAction(_previous: NewGameState, formData: FormData): Promise<NewGameState> {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const validation = validateNewThemedGame(formData);
  if (!validation.ok) return { status: "invalid", errors: validation.errors, values: validation.values };
  const { input, theme } = validation;
  const values: NewGameValues = {
    name: input.name,
    date: input.scheduledDate,
    rounds: String(input.rounds),
    finalRound: input.finalRound,
    pack: input.pack,
    difficulty: input.difficulty,
    theme,
  };
  const fail = (message: string): NewGameState => ({ status: "invalid", errors: { form: message }, values });

  const supabase = await createClient();
  const existing = await findGameByRequestId(supabase, input.requestId);
  if (existing) redirect(`/games/${existing}`);

  const key = `${host.id}:${input.requestId}`;
  if (inFlight.has(key)) return fail("Your game is already being made. Give it a moment.");
  // Soft cap per host (per server instance): checked before any AI call.
  if (!generationThrottle.take(host.id)) return fail(THROTTLE_MESSAGE);
  inFlight.add(key);
  let gameId: string;
  try {
    const generated = await generateThemedBoard(theme, input.rounds, input.finalRound);
    if (!generated.ok) {
      return generated.error === "invalid_theme"
        ? { status: "invalid", errors: { theme: generated.message }, values }
        : fail(`${generated.message.replace(/[.!]$/, "")}. Nothing was created.`);
    }
    const result = await createGame(supabase, { ...input, themeText: theme }, Math.random, {
      categories: generated.categories,
      finalClues: generated.finalClues,
    });
    if (!result.ok) return fail("The game couldn't be saved. Nothing was created. Please try again.");
    gameId = result.gameId;
  } finally {
    inFlight.delete(key);
  }
  // redirect() throws, so it stays outside any try/catch.
  redirect(`/games/${gameId}`);
}

/**
 * The New game form's single action: a "Type any theme" choice goes to the AI
 * board writer, every listed theme to the starter bank. On an error the custom
 * choice and the typed theme are echoed back so the host keeps them.
 */
export async function createAnyGameAction(previous: NewGameState, formData: FormData): Promise<NewGameState> {
  if (formData.get("pack") !== CUSTOM_THEME) return createGameAction(previous, formData);
  const result = await createThemedGameAction(previous, formData);
  if (result.status !== "invalid") return result;
  return { ...result, values: { ...result.values, pack: CUSTOM_THEME } };
}
