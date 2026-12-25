import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const CREATE = "select public.create_game($1, $2::date, $3::smallint, $4, $5::uuid, $6::jsonb) as id";
const REPLACE = "select public.replace_board($1::uuid, $2::smallint, $3::jsonb)";

let db: PGlite;
let gameId: string;

const board = (rounds: 1 | 2, seed: number) => generateBoard({ rounds, finalRound: true }, createSeededRandom(seed));

type Snapshot = { game: unknown; categories: unknown[]; clues: unknown[]; finals: unknown[] };

async function snapshot(): Promise<Snapshot> {
  await actAsOwner(db);
  const game = await db.query("select round_count, final_round_enabled from games where id = $1", [gameId]);
  const categories = await db.query("select id, round, position, title from game_categories where game_id = $1 order by round, position", [gameId]);
  const clues = await db.query(
    `select q.category_id, q.row, q.value, q.clue_text, q.answer, q.is_double_eureka
     from game_clues q join game_categories c on c.id = q.category_id where c.game_id = $1 order by c.round, c.position, q.row`,
    [gameId],
  );
  const finals = await db.query("select category, clue_text, answer from game_final_rounds where game_id = $1", [gameId]);
  return { game: game.rows[0], categories: categories.rows, clues: clues.rows, finals: finals.rows };
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

beforeEach(async () => {
  await actAsOwner(db);
  await db.exec("truncate games, game_categories, game_clues, game_final_rounds, live_sessions cascade");
  await actAs(db, HOST_A);
  const created = await db.query<{ id: string }>(CREATE, [
    "Night", "2026-12-28", 2, false, "10000000-0000-4000-8000-000000000001", JSON.stringify(generateBoard({ rounds: 2, finalRound: false }, createSeededRandom(7))),
  ]);
  gameId = created.rows[0].id;
  await actAsOwner(db);
  await db.query("insert into game_final_rounds (game_id, category, clue_text, answer) values ($1, 'Old', 'old clue', 'old answer')", [gameId]);
});

describe("replace_board", () => {
  it("swaps every category and clue and updates the round count, keeping Final Round off", async () => {
    const before = await snapshot();
    const next = board(1, 99);
    await actAs(db, HOST_A);
    await db.query(REPLACE, [gameId, 1, JSON.stringify(next)]);
    const after = await snapshot();
    expect((before.categories as unknown[]).length).toBe(12);
    expect(after.categories).toHaveLength(6);
    expect(after.clues).toHaveLength(30);
    expect(after.game).toEqual({ round_count: 1, final_round_enabled: false });
    expect(after.categories.map((c) => (c as { title: string }).title)).toEqual(next.rounds[0].categories.map((c) => c!.title));
    const old = new Set((before.categories as { id: string }[]).map((c) => c.id));
    expect((after.categories as { id: string }[]).some((c) => old.has(c.id))).toBe(false);
    expect(after.finals).toEqual([{ category: next.finalClue!.category, clue_text: next.finalClue!.clue, answer: next.finalClue!.answer }]);
    const doubles = (after.clues as { is_double_eureka: boolean }[]).filter((c) => c.is_double_eureka).length;
    expect(doubles).toBeGreaterThan(0);
  });

  it("can grow from one round back to two", async () => {
    await actAs(db, HOST_A);
    await db.query(REPLACE, [gameId, 1, JSON.stringify(board(1, 3))]);
    await db.query(REPLACE, [gameId, 2, JSON.stringify(board(2, 4))]);
    const after = await snapshot();
    expect(after.categories).toHaveLength(12);
    expect(after.clues).toHaveLength(60);
    expect(after.game).toMatchObject({ round_count: 2 });
  });

  it("refuses another host's game and changes nothing (RLS)", async () => {
    const before = await snapshot();
    await actAs(db, HOST_B);
    await expect(db.query(REPLACE, [gameId, 1, JSON.stringify(board(1, 5))])).rejects.toThrow(/not found/i);
    expect(await snapshot()).toEqual(before);
  });

  it("raises for a game that does not exist", async () => {
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, ["20000000-0000-4000-8000-000000000000", 1, JSON.stringify(board(1, 5))])).rejects.toThrow(/not found/i);
  });

  it("rolls back fully on invalid board JSON", async () => {
    const before = await snapshot();
    const good = board(1, 6);
    // A title over the 100 character limit fails part-way through the inserts.
    const categories = good.rounds[0].categories.map((c, i) => (i === 3 ? { ...c!, title: "t".repeat(101) } : c));
    const bad = { ...good, rounds: [{ ...good.rounds[0], categories }] };
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [gameId, 1, JSON.stringify(bad)])).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it("refuses a board that does not match the round count or has no Final Round clue", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [gameId, 2, JSON.stringify(board(1, 8))])).rejects.toThrow(/number of rounds/);
    await expect(db.query(REPLACE, [gameId, 3, JSON.stringify(board(1, 8))])).rejects.toThrow(/1 or 2 rounds/);
    await expect(db.query(REPLACE, [gameId, 1, JSON.stringify({ ...board(1, 8), finalClue: null })])).rejects.toThrow(/Final Round/);
    expect(await snapshot()).toEqual(before);
  });

  it("is refused while a session is live, and allowed once it has ended", async () => {
    await actAsOwner(db);
    await db.query(
      "insert into live_sessions (game_id, join_code, status) values ($1, 'ABCD', 'lobby')",
      [gameId],
    );
    const before = await snapshot();
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [gameId, 1, JSON.stringify(board(1, 9))])).rejects.toThrow(/live/i);
    expect(await snapshot()).toEqual(before);
    await actAsOwner(db);
    await db.exec("update live_sessions set status = 'ended', ended_at = now()");
    await actAs(db, HOST_A);
    await db.query(REPLACE, [gameId, 1, JSON.stringify(board(1, 9))]);
    expect((await snapshot()).categories).toHaveLength(6);
  });

  it("grants execute to authenticated only", async () => {
    await actAsAnon(db);
    await expect(db.query(REPLACE, [gameId, 1, JSON.stringify(board(1, 5))])).rejects.toThrow(/permission denied/i);
    await actAsOwner(db);
    const acl = await db.query<{ proacl: string }>("select proacl::text as proacl from pg_proc where proname = 'replace_board'");
    expect(acl.rows[0].proacl).toContain("authenticated=X");
    expect(acl.rows[0].proacl).not.toMatch(/(^|[{,])=X/);
    expect(acl.rows[0].proacl).not.toContain("anon=");
  });

  it("is security invoker with a pinned search_path", async () => {
    await actAsOwner(db);
    const fn = await db.query<{ prosecdef: boolean; proconfig: string[] }>(
      "select prosecdef, proconfig from pg_proc where proname = 'replace_board'",
    );
    expect(fn.rows[0].prosecdef).toBe(false);
    expect(fn.rows[0].proconfig).toContain('search_path=""');
  });
});

describe("replace_board settings (0013)", () => {
  const read = async () => {
    await actAsOwner(db);
    const result = await db.query("select pack, theme_text, difficulty, mix_classic from games where id = $1", [gameId]);
    return result.rows[0];
  };
  const replace = async (settings?: object) => {
    await actAs(db, HOST_A);
    await db.query(REPLACE, [gameId, 1, JSON.stringify({ ...board(1, 11), settings })]);
  };

  it("saves the new choice, and a listed theme clears the typed one", async () => {
    await replace({ pack: "custom", themeText: "Space", difficulty: "easy", mixClassic: false });
    expect(await read()).toEqual({ pack: "custom", theme_text: "Space", difficulty: "easy", mix_classic: false });
    await replace({ pack: "christmas", themeText: null, difficulty: "hard", mixClassic: true });
    expect(await read()).toEqual({ pack: "christmas", theme_text: null, difficulty: "hard", mix_classic: true });
  });

  it("keeps the stored settings when none are sent", async () => {
    await replace({ pack: "baby-shower", themeText: null, difficulty: "easy", mixClassic: false });
    await replace();
    expect(await read()).toEqual({ pack: "baby-shower", theme_text: null, difficulty: "easy", mix_classic: false });
  });
});
