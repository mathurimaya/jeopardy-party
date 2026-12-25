/**
 * Rebuilding a game's board from Settings (Rounds, Theme, Difficulty): validates the
 * Rounds, Clues and Difficulty choices, generates a fresh board and swaps it in
 * through the database's replace_board function (one transaction, so a failure
 * never leaves a half-empty board). Pass the request-scoped server client,
 * never the service-role client: row-level security decides whose game an id
 * can reach.
 *
 * The Final Round setting is kept as it is. A Final Round clue is always
 * generated and stored, so turning the Final Round on later still finds one.
 * It is refused while a session is live, so players never see the board change.
 *
 * A typed theme (the "custom" pack) is written by AI instead, under the same
 * per-host throttle as New game. The old board is only replaced once
 * generation has succeeded.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateThemedBoard } from "@/lib/ai/board-generator";
import { generationThrottle, THROTTLE_MESSAGE } from "@/lib/ai/generation-throttle";
import { validateText, type EditResult } from "@/lib/board/edits";
import { removeGameImages } from "@/lib/board/media";
import { findActiveSession } from "@/lib/game/launch-game";
import { generateBoard, type RandomSource } from "@/lib/game/generate-board";
import { isGameDifficulty } from "@/lib/game/rules";
import { getStarterBank, isCluePack } from "@/lib/starter-bank/packs";
import type { Database } from "@/lib/types/db";
import { GAME_THEME_MAX_LENGTH } from "./limits";
import { isGameId } from "./queries";
import { CUSTOM_PACK, type GameSettings } from "./settings";

export type RebuildResult =
  | EditResult
  /** A session is running, so the board can't change under its players. */
  | { ok: false; reason: "live"; message: string }
  /** A typed theme's board wasn't written (throttled, or the AI failed). The old board is unchanged. */
  | { ok: false; reason: "ai"; message: string };

/** Postgres codes replace_board raises: not found (P0002) and object in use (55006). */
const NOT_FOUND = "P0002";
const LIVE = "55006";

export const REBUILD_LIVE_MESSAGE = "This game is live right now, so its board can't be changed.";
export const REBUILD_WRITING_MESSAGE = "Your board is already being written. Give it a moment.";

/** Games whose board is being written right now (host + game), so a double submit can't pay twice. Best effort: per server instance. */
const inFlight = new Set<string>();

export async function rebuildBoard(
  supabase: SupabaseClient<Database>,
  gameId: unknown,
  /** `theme` is read for a typed theme only. `hostId` is the signed-in host, never a form value. */
  input: { rounds: unknown; pack: unknown; difficulty: unknown; theme?: unknown; hostId?: string },
  random: RandomSource = Math.random,
): Promise<RebuildResult> {
  const invalid = (field: string, message: string): RebuildResult => ({ ok: false, reason: "invalid", field, message });
  if (input.rounds !== "1" && input.rounds !== "2") return invalid("rounds", "Choose 1 or 2 rounds.");
  const { pack, hostId } = input;
  if (pack !== CUSTOM_PACK && !isCluePack(pack)) return invalid("pack", "Choose which clues to use.");
  if (!isGameDifficulty(input.difficulty)) return invalid("difficulty", "Choose how hard the categories should be.");
  let theme = "";
  if (pack === CUSTOM_PACK) {
    const rawTheme = typeof input.theme === "string" ? input.theme : "";
    const checked = validateText(rawTheme, GAME_THEME_MAX_LENGTH, "theme", "The theme");
    if (!checked.ok) return invalid("theme", checked.message);
    if (!checked.value) return invalid("theme", "Enter a theme, like 'Harry Potter night'.");
    theme = checked.value;
  }
  if (typeof gameId !== "string" || !isGameId(gameId)) return { ok: false, reason: "not_found" };
  const rounds = input.rounds === "1" ? 1 : 2;

  let writingKey: string | null = null;
  try {
    // Row-level security: another host's game comes back empty.
    const { data: game, error: readError } = await supabase
      .from("games")
      .select("id")
      .eq("id", gameId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!game) return { ok: false, reason: "not_found" };

    if (await findActiveSession(supabase, gameId)) return { ok: false, reason: "live", message: REBUILD_LIVE_MESSAGE };

    let bank;
    // The AI writer takes no difficulty, so a typed theme is stored as mixed, as on New game.
    let difficulty = input.difficulty;
    if (pack === CUSTOM_PACK) {
      // Fail closed: without a host there is nothing to throttle.
      if (!hostId) return { ok: false, reason: "failed" };
      const key = `${hostId}:${gameId.toLowerCase()}`;
      if (inFlight.has(key)) return { ok: false, reason: "ai", message: REBUILD_WRITING_MESSAGE };
      // Soft cap per host: checked before any AI call.
      if (!generationThrottle.take(hostId)) return { ok: false, reason: "ai", message: THROTTLE_MESSAGE };
      inFlight.add(key);
      writingKey = key;
      const generated = await generateThemedBoard(theme, rounds, true);
      if (!generated.ok) {
        if (generated.error === "invalid_theme") return invalid("theme", generated.message);
        const message = `${generated.message.replace(/[.!]$/, "")}. Your board hasn't changed.`;
        return { ok: false, reason: "ai", message };
      }
      bank = { categories: generated.categories, finalClues: generated.finalClues };
      difficulty = "mixed";
    } else {
      bank = getStarterBank(pack);
    }

    const board = generateBoard({ rounds, finalRound: true, difficulty }, random, bank);
    const { error } = await supabase.rpc("replace_board", {
      p_game_id: gameId,
      p_round_count: rounds,
      p_board: {
        ...board,
        settings: {
          pack,
          themeText: theme || null,
          difficulty,
          mixClassic: false,
        } satisfies GameSettings,
      },
    });
    if (error) {
      // The function re-checks both, in case something changed since the reads above.
      if (error.code === LIVE) return { ok: false, reason: "live", message: REBUILD_LIVE_MESSAGE };
      if (error.code === NOT_FOUND) return { ok: false, reason: "not_found" };
      throw new Error(error.message);
    }
    // The old clues are gone, so every picture stored for this game is now orphaned.
    await removeGameImages(supabase, gameId);
    return { ok: true };
  } catch (error) {
    console.error("[rebuild-board]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  } finally {
    if (writingKey) inFlight.delete(writingKey);
  }
}
