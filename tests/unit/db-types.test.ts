import { createClient } from "@supabase/supabase-js";
import { describe, expectTypeOf, it } from "vitest";
import type {
  Database,
  GameCategoryRow,
  GameClueInsert,
  GameClueRow,
  GameFinalRoundRow,
  GameInsert,
  GameRow,
  SessionRejoinRequestInsert,
  SessionRejoinRequestRow,
} from "@/lib/types/db";

// These checks run in `npm run typecheck` (tsc): a mismatch fails the build.
const timestamps = { created_at: "2026-12-12T00:00:00Z", updated_at: "2026-12-12T00:00:00Z" };

const game = {
  id: "g1",
  host_id: "h1",
  name: "Christmas Party 2026",
  scheduled_date: "2026-12-28",
  round_count: 2,
  final_round_enabled: true,
  create_request_id: null,
  pack: "christmas",
  theme_text: null,
  difficulty: "mixed",
  mix_classic: false,
  ...timestamps,
} satisfies GameRow;

const category = { id: "c1", game_id: "g1", round: 1, position: 0, title: "Holiday Movies", ...timestamps } satisfies GameCategoryRow;

const clue = {
  id: "q1",
  category_id: "c1",
  row: 4,
  value: 1000,
  clue_text: "A clue",
  answer: "An answer",
  is_double_eureka: true,
  image_path: null,
  video_path: null,
  ...timestamps,
} satisfies GameClueRow;

const finalRound = { id: "f1", game_id: "g1", category: "Winter", clue_text: "Clue", answer: "Answer", ...timestamps } satisfies GameFinalRoundRow;

const newGame = { name: "New game", scheduled_date: "2026-12-31" } satisfies GameInsert;
const newClue = { category_id: "c1", row: 0, value: 200 } satisfies GameClueInsert;

const rejoin = {
  id: "r1",
  session_id: "s1",
  player_id: "p1",
  device_token_hash: "a".repeat(64),
  requested_at: "2026-12-12T00:00:00Z",
  resolution: "pending",
  resolved_at: null,
  updated_at: "2026-12-12T00:00:00Z",
} satisfies SessionRejoinRequestRow;
const newRejoin = { session_id: "s1", player_id: "p1", device_token_hash: "a".repeat(64) } satisfies SessionRejoinRequestInsert;

// @ts-expect-error resolution is pending, approved or denied
const badRejoin: SessionRejoinRequestRow = { ...rejoin, resolution: "expired" };

// @ts-expect-error round_count is limited to 1 or 2
const badGame: GameRow = { ...game, round_count: 3 };
// @ts-expect-error clue rows are 0-4
const badClue: GameClueRow = { ...clue, row: 5 };
// @ts-expect-error a new game needs a date
const missingDate: GameInsert = { name: "No date" };

describe("database types", () => {
  it("accept valid sample rows", () => {
    expectTypeOf(game).toExtend<GameRow>();
    expectTypeOf(category).toExtend<GameCategoryRow>();
    expectTypeOf(clue).toExtend<GameClueRow>();
    expectTypeOf(finalRound).toExtend<GameFinalRoundRow>();
    expectTypeOf(newGame).toExtend<GameInsert>();
    expectTypeOf(newClue).toExtend<GameClueInsert>();
    expectTypeOf(rejoin).toExtend<SessionRejoinRequestRow>();
    expectTypeOf(newRejoin).toExtend<SessionRejoinRequestInsert>();
    void [badGame, badClue, missingDate, badRejoin];
  });

  it("type Supabase queries by table", () => {
    // No network call: building a query only checks its types.
    const supabase = createClient<Database>("https://example.supabase.co", "sb_publishable_test");
    const query = supabase.from("game_clues").select("*").eq("is_double_eureka", true);
    expectTypeOf(query).resolves.toHaveProperty("data").toEqualTypeOf<GameClueRow[] | null>();
  });
});
