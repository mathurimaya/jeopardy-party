/**
 * The choices a board was built from, saved on the game (migration 0013).
 * They travel to create_game and replace_board inside the board JSON, so the
 * app works whether or not the migration has been applied yet.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GameDifficulty } from "@/lib/game/rules";
import type { Database } from "@/lib/types/db";

/** The stored pack of a board written from a typed theme. */
export const CUSTOM_PACK = "custom";

export type GameSettings = {
  pack: string;
  /** The typed theme for a custom board, otherwise null. */
  themeText: string | null;
  difficulty: GameDifficulty;
  mixClassic: boolean;
};

/**
 * A game's stored settings. Read on their own, so everything else keeps working
 * before migration 0013 adds the columns: any failure means "not known".
 */
export async function readGameSettings(supabase: SupabaseClient<Database>, gameId: string): Promise<GameSettings | null> {
  try {
    const { data, error } = await supabase
      .from("games")
      .select("pack, theme_text, difficulty, mix_classic")
      .eq("id", gameId)
      .maybeSingle();
    if (error) {
      console.error("[game-settings] not read", error.message);
      return null;
    }
    if (!data) return null;
    return { pack: data.pack, themeText: data.theme_text, difficulty: data.difficulty, mixClassic: data.mix_classic };
  } catch (error) {
    console.error("[game-settings] not read", error instanceof Error ? error.message : error);
    return null;
  }
}
