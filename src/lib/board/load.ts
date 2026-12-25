/**
 * The host's board for one game, laid out as the fixed grid: 6 categories
 * (position 0-5) of 5 clues (row 0-4) per round. A slot with no row in the
 * database is null, so the page can show an empty cell.
 *
 * The board includes answers. It is for the signed-in owner's pages only, and
 * must never feed a TV display or any public route.
 */
import { readBoardRows, isGameId, type BoardRows, type FinalRoundView, type GameListItem } from "@/lib/games/queries";
import type { RoundNumber } from "@/lib/game/rules";
import { CLUE_MEDIA_BUCKET, CLUE_VIDEO_BUCKET } from "@/lib/board/media";
import { readGameSettings, type GameSettings } from "@/lib/games/settings";
import { createClient } from "@/lib/supabase/server";
import type { GameCategoryRow, GameClueRow } from "@/lib/types/db";

export const CATEGORY_POSITIONS = [0, 1, 2, 3, 4, 5] as const;
export const CLUE_ROWS = [0, 1, 2, 3, 4] as const;

export type BoardClue = Pick<GameClueRow, "id" | "row" | "value" | "clue_text" | "answer" | "is_double_eureka"> & {
  /** The clue has a picture. The storage path itself never reaches the page. */
  has_image?: boolean;
  /** A short-lived signed link to the picture for the host's preview. Null when it could not be signed. */
  image_url?: string | null;
  /** The clue has a video. The storage path itself never reaches the page. */
  has_video?: boolean;
  /** A short-lived signed link to the video for the host's preview. Null when it could not be signed. */
  video_url?: string | null;
};
export type BoardCategory = Pick<GameCategoryRow, "id" | "position" | "title"> & {
  /** Indexed by row. */
  clues: (BoardClue | null)[];
};
export type BoardRound = {
  round: RoundNumber;
  /** Indexed by position. */
  categories: (BoardCategory | null)[];
};
export type Board = {
  game: GameListItem;
  rounds: BoardRound[];
  /** Null when the Final Round is off, or on but not written yet. */
  finalRound: FinalRoundView | null;
  /** The theme and difficulty the board was built from. Null when they can't be read. */
  settings?: GameSettings | null;
};

/**
 * Places each category by round and position, and each clue by row. The order
 * the rows arrive in doesn't matter. Only rounds up to `roundCount` are kept.
 */
export function groupBoard(
  roundCount: number,
  categories: BoardRows["categories"],
  clues: BoardRows["clues"],
): BoardRound[] {
  return ([1, 2] as const)
    .filter((round) => round <= roundCount)
    .map((round) => ({
      round,
      categories: CATEGORY_POSITIONS.map((position) => {
        const category = categories.find((c) => c.round === round && c.position === position);
        if (!category) return null;
        const own = clues.filter((clue) => clue.category_id === category.id);
        return {
          id: category.id,
          position,
          title: category.title,
          clues: CLUE_ROWS.map((row) => {
            const clue = own.find((c) => c.row === row);
            if (!clue) return null;
            const { id, value, clue_text, answer, is_double_eureka } = clue;
            return { id, row, value, clue_text, answer, is_double_eureka, ...(clue.image_path ? { has_image: true } : {}),
              ...(clue.video_path ? { has_video: true } : {}),
            };
          }),
        };
      }),
    }));
}

/**
 * The signed-in host's board, read through row-level security. Null for an
 * unknown id, another host's game, an id that is not a UUID, or a failed read
 * of the game row itself. Throws if the rest of the board can't be read.
 */
export async function loadBoard(gameId: string): Promise<Board | null> {
  if (!isGameId(gameId)) return null;
  const supabase = await createClient();
  const rows = await readBoardRows(supabase, gameId);
  if (!rows) return null;
  const { game, categories, clues, finalRound } = rows;
  const rounds = groupBoard(game.round_count, categories, clues);
  const [linked, settings] = await Promise.all([
    withPreviewLinks(rounds, clues, supabase),
    readGameSettings(supabase, gameId),
  ]);
  return { game, rounds: linked, finalRound, settings };
}

/** How long a preview link works. The page asks again after every picture change. */
const PREVIEW_LINK_SECONDS = 60 * 60;

/**
 * Adds a signed link to each clue that has a picture (the bucket is private).
 * One batched request. If signing fails the board still loads, just without
 * previews, and the badge still shows.
 */
async function withPreviewLinks(
  rounds: BoardRound[],
  clues: BoardRows["clues"],
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<BoardRound[]> {
  const images = new Map<string, string>();
  const videos = new Map<string, string>();
  for (const clue of clues) {
    if (clue.image_path) images.set(clue.id, clue.image_path);
    if (clue.video_path) videos.set(clue.id, clue.video_path);
  }
  if (images.size === 0 && videos.size === 0) return rounds;

  const [imageUrls, videoUrls] = await Promise.all([
    signLinks(supabase, CLUE_MEDIA_BUCKET, images),
    signLinks(supabase, CLUE_VIDEO_BUCKET, videos),
  ]);
  return rounds.map((round) => ({
    ...round,
    categories: round.categories.map((category) =>
      category
        ? {
            ...category,
            clues: category.clues.map((clue) => {
              if (!clue) return clue;
              const image = images.get(clue.id);
              const video = videos.get(clue.id);
              return {
                ...clue,
                ...(image ? { image_url: imageUrls.get(image) ?? null } : {}),
                ...(video ? { video_url: videoUrls.get(video) ?? null } : {}),
              };
            }),
          }
        : category,
    ),
  }));
}

/** One batched request for a bucket's links, keyed by path. A failure gives an empty map. */
async function signLinks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bucket: string,
  pathById: Map<string, string>,
): Promise<Map<string, string>> {
  const urlByPath = new Map<string, string>();
  if (pathById.size === 0) return urlByPath;
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrls([...new Set(pathById.values())], PREVIEW_LINK_SECONDS);
    if (error) throw error;
    for (const entry of data ?? []) if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
  } catch (error) {
    console.error("[clue-media]", error instanceof Error ? error.message : (error as { message?: string }).message);
  }
  return urlByPath;
}
