/**
 * Reading games for the signed-in host's pages.
 *
 * Always pass the request-scoped server client (createClient from
 * @/lib/supabase/server), never the service-role client. Row-level security
 * then returns only the signed-in host's own rows, so another host's game
 * simply isn't found: the caller shows not-found, which neither confirms nor
 * denies that the game exists.
 *
 * The board includes answers. It is for the host's own pages only, and must
 * never feed a TV display or any public route.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoundNumber } from "@/lib/game/rules";
import type {
  Database,
  GameCategoryRow,
  GameClueRow,
  GameFinalRoundRow,
  GameRow,
} from "@/lib/types/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when the value is a UUID, the only shape a game id can have. */
export function isGameId(value: string): boolean {
  return UUID.test(value);
}

export type GameListItem = Pick<GameRow, "id" | "name" | "scheduled_date" | "round_count" | "final_round_enabled">;

/** A row on My Games: the game plus whether it has a session that has not ended. */
export type GameListEntry = GameListItem & { live: boolean };

/**
 * The signed-in host's games, soonest date first, each flagged `live` when it
 * has a session with no ended_at. Two queries for the whole list (no N+1), and
 * the session query reads only game_id, never the state column (it holds
 * answers). Throws if either query fails.
 */
export async function listGames(supabase: SupabaseClient<Database>): Promise<GameListEntry[]> {
  const { data, error } = await supabase
    .from("games")
    .select("id, name, scheduled_date, round_count, final_round_enabled")
    .order("scheduled_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load games: ${error.message}`);
  const games = data ?? [];
  if (games.length === 0) return [];

  const { data: sessions, error: sessionsError } = await supabase
    .from("live_sessions")
    .select("game_id")
    .is("ended_at", null);
  if (sessionsError) throw new Error(`Could not load live sessions: ${sessionsError.message}`);
  const liveIds = new Set((sessions ?? []).map((session) => session.game_id));
  return games.map((game) => ({ ...game, live: liveIds.has(game.id) }));
}

export type BoardClueView = Pick<GameClueRow, "row" | "value" | "clue_text" | "answer" | "is_double_eureka">;
export type BoardCategoryView = { title: string; position: number; clues: BoardClueView[] };
export type BoardRoundView = { round: RoundNumber; categories: BoardCategoryView[] };
export type FinalRoundView = Pick<GameFinalRoundRow, "category" | "clue_text" | "answer">;

export type GameWithBoard = {
  game: GameListItem;
  rounds: BoardRoundView[];
  /** Null when the Final Round is off (or, unexpectedly, missing). */
  finalRound: FinalRoundView | null;
};

type CategoryInput = Pick<GameCategoryRow, "id" | "round" | "position" | "title">;
type ClueInput = Pick<GameClueRow, "category_id" | "row" | "value" | "clue_text" | "answer" | "is_double_eureka"> &
  Partial<Pick<GameClueRow, "image_path" | "video_path">>;

export type BoardRows = {
  game: GameListItem;
  categories: CategoryInput[];
  clues: (ClueInput & Pick<GameClueRow, "id">)[];
  finalRound: FinalRoundView | null;
};

/**
 * Groups category and clue rows into rounds, in board order: rounds 1 then 2,
 * categories left to right, clues easiest to hardest. Only rounds up to
 * `roundCount` are kept.
 */
export function assembleBoard(
  roundCount: number,
  categories: readonly CategoryInput[],
  clues: readonly ClueInput[],
): BoardRoundView[] {
  const cluesByCategory = new Map<string, BoardClueView[]>();
  for (const clue of clues) {
    const list = cluesByCategory.get(clue.category_id) ?? [];
    list.push({
      row: clue.row,
      value: clue.value,
      clue_text: clue.clue_text,
      answer: clue.answer,
      is_double_eureka: clue.is_double_eureka,
    });
    cluesByCategory.set(clue.category_id, list);
  }

  const rounds: BoardRoundView[] = [];
  for (const round of [1, 2] as const) {
    if (round > roundCount) break;
    const roundCategories = categories
      .filter((category) => category.round === round)
      .sort((a, b) => a.position - b.position)
      .map((category) => ({
        title: category.title,
        position: category.position,
        clues: (cluesByCategory.get(category.id) ?? []).sort((a, b) => a.row - b.row),
      }));
    rounds.push({ round, categories: roundCategories });
  }
  return rounds;
}

/**
 * One game's rows, unordered, if it belongs to the signed-in host, otherwise
 * null. An id that is not a UUID is null without querying.
 */
export async function readBoardRows(supabase: SupabaseClient<Database>, gameId: string): Promise<BoardRows | null> {
  if (!isGameId(gameId)) return null;

  const { data: game, error } = await supabase
    .from("games")
    .select("id, name, scheduled_date, round_count, final_round_enabled")
    .eq("id", gameId)
    .maybeSingle();
  if (error || !game) return null;

  const { data: categories, error: categoriesError } = await supabase
    .from("game_categories")
    .select("id, round, position, title")
    .eq("game_id", gameId);
  if (categoriesError) throw new Error(`Could not load the board: ${categoriesError.message}`);

  const categoryIds = (categories ?? []).map((category) => category.id);
  let clues: BoardRows["clues"] = [];
  if (categoryIds.length > 0) {
    const { data, error: cluesError } = await supabase
      .from("game_clues")
      .select("id, category_id, row, value, clue_text, answer, is_double_eureka, image_path, video_path")
      .in("category_id", categoryIds);
    if (cluesError) throw new Error(`Could not load the board: ${cluesError.message}`);
    clues = data ?? [];
  }

  let finalRound: FinalRoundView | null = null;
  if (game.final_round_enabled) {
    const { data, error: finalError } = await supabase
      .from("game_final_rounds")
      .select("category, clue_text, answer")
      .eq("game_id", gameId)
      .maybeSingle();
    if (finalError) throw new Error(`Could not load the Final Round: ${finalError.message}`);
    finalRound = data ?? null;
  }

  return { game, categories: categories ?? [], clues, finalRound };
}

/** The game and its board for the preview page; null as for readBoardRows. */
export async function getGameWithBoard(
  supabase: SupabaseClient<Database>,
  gameId: string,
): Promise<GameWithBoard | null> {
  const rows = await readBoardRows(supabase, gameId);
  if (!rows) return null;
  const { game, categories, clues, finalRound } = rows;
  return { game, rounds: assembleBoard(game.round_count, categories, clues), finalRound };
}
