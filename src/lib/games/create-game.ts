/**
 * Creating a game: input validation for the New game form, and saving the
 * game with its auto-filled board through the database's create_game
 * function (one transaction, so a failure never leaves a half-built game).
 *
 * Validation is pure and has no imports from the server, so it can be unit
 * tested directly. The host is never part of the input: the database takes
 * the owner from the signed-in session (auth.uid()).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateBoard, type RandomSource } from "@/lib/game/generate-board";
import {
  DEFAULT_GAME_DIFFICULTY,
  isGameDifficulty,
  type GameDifficulty,
  type RoundNumber,
} from "@/lib/game/rules";
import { DEFAULT_CLUE_PACK, getStarterBank, isCluePack, type CluePack } from "@/lib/starter-bank/packs";
import type { Database } from "@/lib/types/db";
import { GAME_NAME_MAX_LENGTH } from "./limits";

export { GAME_NAME_MAX_LENGTH };

/** A validated New game form. */
export type NewGameInput = {
  name: string;
  /** ISO date, e.g. "2026-12-28". */
  scheduledDate: string;
  rounds: RoundNumber;
  finalRound: boolean;
  /** Which starter clues fill the board: regular, Christmas, or both. */
  pack: CluePack;
  /** How hard the categories should be; "mixed" means any. */
  difficulty: GameDifficulty;
  /** One-time id from the form, so a double submit creates one game. */
  requestId: string;
};

export type NewGameField = "name" | "date" | "rounds" | "pack" | "difficulty" | "form";

/** What the host typed, echoed back so the form keeps it after an error. */
export type NewGameValues = { name: string; date: string; rounds: string; finalRound: boolean; pack: string; difficulty: string };

export type NewGameValidation =
  | { ok: true; input: NewGameInput }
  | { ok: false; errors: Partial<Record<NewGameField, string>>; values: NewGameValues };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Checks the New game form. Any host or owner field in the form is ignored:
 * only name, date, rounds, finalRound, pack, difficulty and requestId are read.
 * A missing pack means the regular clues; a missing difficulty means mixed.
 */
export function validateNewGame(formData: FormData): NewGameValidation {
  const rawName = text(formData.get("name"));
  const date = text(formData.get("date")).trim();
  const rounds = text(formData.get("rounds")).trim();
  const finalRound = formData.get("finalRound") === "on";
  const rawPack = text(formData.get("pack")).trim();
  const pack = rawPack === "" ? DEFAULT_CLUE_PACK : rawPack;
  const rawDifficulty = text(formData.get("difficulty")).trim();
  const difficulty = rawDifficulty === "" ? DEFAULT_GAME_DIFFICULTY : rawDifficulty;
  const requestId = text(formData.get("requestId")).trim();
  const name = rawName.trim();

  const errors: Partial<Record<NewGameField, string>> = {};
  if (name.length === 0) errors.name = "Enter a name for the game.";
  else if (name.length > GAME_NAME_MAX_LENGTH) errors.name = `Keep the name to ${GAME_NAME_MAX_LENGTH} characters or fewer.`;
  if (date.length === 0) errors.date = "Choose a date for the game.";
  else if (!isIsoDate(date)) errors.date = "Enter a real date.";
  if (rounds !== "1" && rounds !== "2") errors.rounds = "Choose 1 or 2 rounds.";
  if (!isCluePack(pack)) errors.pack = "Choose which clues to use.";
  if (!isGameDifficulty(difficulty)) errors.difficulty = "Choose how hard the categories should be.";
  if (!UUID.test(requestId)) errors.form = "This form has expired. Reload the page and try again.";

  if (Object.keys(errors).length > 0 || !isCluePack(pack) || !isGameDifficulty(difficulty)) {
    return {
      ok: false,
      errors,
      values: { name: rawName.slice(0, GAME_NAME_MAX_LENGTH * 2), date, rounds, finalRound, pack: pack.slice(0, 20), difficulty: difficulty.slice(0, 20) },
    };
  }
  return {
    ok: true,
    input: { name, scheduledDate: date, rounds: rounds === "1" ? 1 : 2, finalRound, pack, difficulty, requestId: requestId.toLowerCase() },
  };
}

export type CreateGameResult = { ok: true; gameId: string } | { ok: false };

/**
 * Generates the board and saves the game with it in one database call.
 * Pass the request-scoped server client (createClient from
 * @/lib/supabase/server), never the service-role client: row-level security
 * must apply so the game is owned by, and only by, the signed-in host.
 */
export async function createGame(
  supabase: SupabaseClient<Database>,
  input: NewGameInput,
  random: RandomSource = Math.random,
): Promise<CreateGameResult> {
  try {
    const board = generateBoard(
      { rounds: input.rounds, finalRound: input.finalRound, difficulty: input.difficulty },
      random,
      getStarterBank(input.pack),
    );
    const { data, error } = await supabase.rpc("create_game", {
      p_name: input.name,
      p_scheduled_date: input.scheduledDate,
      p_round_count: input.rounds,
      p_final_round_enabled: input.finalRound,
      p_request_id: input.requestId,
      p_board: board,
    });
    if (error || typeof data !== "string") {
      console.error("[create-game]", error?.message ?? "no game id returned");
      return { ok: false };
    }
    return { ok: true, gameId: data };
  } catch (error) {
    console.error("[create-game]", error instanceof Error ? error.message : error);
    return { ok: false };
  }
}
