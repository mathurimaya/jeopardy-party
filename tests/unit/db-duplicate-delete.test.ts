import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { deleteGame } from "@/lib/games/delete-game";
import { copyGameName, duplicateGame } from "@/lib/games/duplicate-game";
import { GAME_NAME_MAX_LENGTH } from "@/lib/games/limits";
import { getGameWithBoard } from "@/lib/games/queries";
import type { Database } from "@/lib/types/db";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const TABLES = ["games", "game_categories", "game_clues", "game_final_rounds"] as const;

let db: PGlite;
let requests = 0;

/**
 * Just enough of the Supabase client for these functions, running real SQL
 * against the test database as whoever actAs() last chose, so RLS applies.
 */
function client(): SupabaseClient<Database> {
  const from = (table: string) => {
    const where: string[] = [];
    const values: unknown[] = [];
    let columns = "*";
    let deleting = false;
    let single = false;
    const run = async () => {
      const filter = where.length ? ` where ${where.join(" and ")}` : "";
      const sql = deleting
        ? `delete from ${table}${filter} returning ${columns}`
        : `select ${columns} from ${table}${filter}`;
      try {
        const { rows } = await db.query<Record<string, unknown>>(sql, values);
        // PostgREST sends dates as YYYY-MM-DD text.
        for (const row of rows) {
          if (row.scheduled_date instanceof Date) row.scheduled_date = row.scheduled_date.toISOString().slice(0, 10);
        }
        return { data: single ? (rows[0] ?? null) : rows, error: null };
      } catch (error) {
        return { data: null, error: { message: (error as Error).message } };
      }
    };
    const query = {
      select(list: string) {
        columns = list;
        return query;
      },
      delete() {
        deleting = true;
        return query;
      },
      eq(column: string, value: unknown) {
        values.push(value);
        where.push(`${column} = $${values.length}`);
        return query;
      },
      in(column: string, list: unknown[]) {
        values.push(list);
        where.push(`${column} = any($${values.length})`);
        return query;
      },
      maybeSingle() {
        single = true;
        return run();
      },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => run().then(resolve, reject),
    };
    return query;
  };
  const rpc = async (_name: "create_game", args: Record<string, unknown>) => {
    try {
      const { rows } = await db.query<{ id: string }>(
        "select public.create_game($1, $2::date, $3::smallint, $4, $5::uuid, $6::jsonb) as id",
        [
          args.p_name,
          args.p_scheduled_date,
          args.p_round_count,
          args.p_final_round_enabled,
          args.p_request_id,
          JSON.stringify(args.p_board),
        ],
      );
      return { data: rows[0].id, error: null };
    } catch (error) {
      return { data: null, error: { message: (error as Error).message } };
    }
  };
  return { from, rpc } as unknown as SupabaseClient<Database>;
}

async function seedGame(rounds: 1 | 2, finalRound: boolean, name = "Test Night"): Promise<string> {
  requests += 1;
  const result = await client().rpc("create_game", {
    p_name: name,
    p_scheduled_date: "2026-12-28",
    p_round_count: rounds,
    p_final_round_enabled: finalRound,
    p_request_id: `10000000-0000-4000-8000-${String(requests).padStart(12, "0")}`,
    p_board: generateBoard({ rounds, finalRound }, createSeededRandom(requests)),
  });
  return result.data as string;
}

async function count(table: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return rows[0].n;
}

async function duplicate(id: string): Promise<string> {
  const result = await duplicateGame(client(), id);
  if (!result.ok) throw new Error(`duplicate failed: ${result.reason}`);
  return result.gameId;
}

/** Every row id on a game's board. */
async function rowIds(gameId: string): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `select id from game_categories where game_id = $1
     union all select q.id from game_clues q join game_categories c on c.id = q.category_id where c.game_id = $1
     union all select id from game_final_rounds where game_id = $1`,
    [gameId],
  );
  return rows.map((row) => row.id);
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
  await db.exec(`truncate ${TABLES.join(", ")} cascade`);
  await actAs(db, HOST_A);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("copyGameName", () => {
  it("appends (copy), including to a copy", () => {
    expect(copyGameName("Test Night")).toBe("Test Night (copy)");
    expect(copyGameName("Test Night (copy)")).toBe("Test Night (copy) (copy)");
  });

  it("shortens a long name to fit the limit", () => {
    const name = copyGameName("x".repeat(GAME_NAME_MAX_LENGTH));
    expect(name).toHaveLength(GAME_NAME_MAX_LENGTH);
    expect(name.endsWith("x (copy)")).toBe(true);
  });

  it("never splits an emoji when shortening", () => {
    // The emoji is two code units and only one would fit.
    const base = "x".repeat(GAME_NAME_MAX_LENGTH - " (copy)".length - 1);
    expect(copyGameName(`${base}🎉tail`)).toBe(`${base} (copy)`);
  });
});

describe("duplicateGame", () => {
  it.each([
    [2, true],
    [1, false],
  ] as const)("copies a %i-round game (Final Round %s) with identical content and new ids", async (rounds, final) => {
    const sourceId = await seedGame(rounds, final);
    const copyId = await duplicate(sourceId);
    expect(copyId).not.toBe(sourceId);

    const source = await getGameWithBoard(client(), sourceId);
    const copy = await getGameWithBoard(client(), copyId);
    expect(copy!.rounds).toEqual(source!.rounds);
    expect(copy!.finalRound).toEqual(source!.finalRound);
    expect(copy!.game).toEqual({ ...source!.game, id: copyId, name: "Test Night (copy)" });

    const sourceIds = await rowIds(sourceId);
    const copyIds = await rowIds(copyId);
    expect(copyIds).toHaveLength(sourceIds.length);
    expect(copyIds.filter((id) => sourceIds.includes(id))).toEqual([]);
    const owner = await db.query<{ host_id: string }>("select host_id from games where id = $1", [copyId]);
    expect(owner.rows[0].host_id).toBe(HOST_A);
  });

  it("can duplicate a copy", async () => {
    const copyId = await duplicate(await seedGame(1, false));
    await duplicate(copyId);
    expect(await count("games")).toBe(3);
    expect(await count("game_clues")).toBe(90);
  });

  it("creates nothing when the database refuses the board", async () => {
    const sourceId = await seedGame(1, true);
    // Final Round on with its clue missing: create_game refuses the board.
    await db.query("delete from game_final_rounds where game_id = $1", [sourceId]);
    expect(await duplicateGame(client(), sourceId)).toEqual({ ok: false, reason: "failed" });
    expect(await count("games")).toBe(1);
    expect(await count("game_clues")).toBe(30);
  });

  it("cannot copy another host's game, or an id that is not one", async () => {
    const sourceId = await seedGame(1, false);
    await actAs(db, HOST_B);
    expect(await duplicateGame(client(), sourceId)).toEqual({ ok: false, reason: "not_found" });
    expect(await duplicateGame(client(), "not-a-uuid")).toEqual({ ok: false, reason: "not_found" });
    await actAsOwner(db);
    expect(await count("games")).toBe(1);
  });
});

describe("deleteGame", () => {
  it("removes the game and every board row, leaving other games", async () => {
    const doomed = await seedGame(2, true);
    const kept = await seedGame(1, false);
    expect(await deleteGame(client(), doomed, HOST_A)).toEqual({ ok: true });
    await actAsOwner(db);
    expect(await count("games")).toBe(1);
    expect(await count("game_categories")).toBe(6);
    expect(await count("game_clues")).toBe(30);
    expect(await count("game_final_rounds")).toBe(0);
    expect((await rowIds(kept)).length).toBe(36);
  });

  it("cannot delete another host's game, whichever host id is claimed", async () => {
    const id = await seedGame(1, true);
    await actAs(db, HOST_B);
    expect(await deleteGame(client(), id, HOST_B)).toEqual({ ok: false, reason: "not_found" });
    // Row-level security alone stops it, even with the owner's id in the filter.
    expect(await deleteGame(client(), id, HOST_A)).toEqual({ ok: false, reason: "not_found" });
    await actAsOwner(db);
    expect(await count("games")).toBe(1);
    expect(await count("game_clues")).toBe(30);
  });

  it("reports an id that is not one without querying", async () => {
    expect(await deleteGame(client(), "not-a-uuid", HOST_A)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("duplicateGame settings (0013)", () => {
  const read = async (id: string) =>
    (await db.query("select pack, theme_text, difficulty, mix_classic from games where id = $1", [id])).rows[0];

  it("copies the source game's theme and difficulty", async () => {
    const sourceId = await seedGame(1, false);
    await db.query(
      "update games set pack = 'custom', theme_text = 'Space', difficulty = 'hard', mix_classic = true where id = $1",
      [sourceId],
    );
    const copyId = await duplicate(sourceId);
    expect(await read(copyId)).toEqual({ pack: "custom", theme_text: "Space", difficulty: "hard", mix_classic: true });
  });

  it("still copies, with the defaults, when the columns can't be read (before 0013)", async () => {
    const sourceId = await seedGame(1, false);
    await db.query("update games set pack = 'christmas' where id = $1", [sourceId]);
    const real = client();
    const before = {
      rpc: real.rpc,
      from: (table: "games") => {
        const query = real.from(table);
        const select = query.select.bind(query);
        query.select = ((columns: string) => {
          if (!columns.startsWith("pack")) return select(columns);
          // supabase-js resolves with an error for a missing column; it does not throw.
          const failed = {
            eq: () => failed,
            maybeSingle: async () => ({ data: null, error: { code: "42703", message: "column games.pack does not exist" } }),
          };
          return failed;
        }) as typeof query.select;
        return query;
      },
    } as unknown as SupabaseClient<Database>;
    const result = await duplicateGame(before, sourceId);
    if (!result.ok) throw new Error(result.reason);
    expect((await read(result.gameId)) as { pack: string }).toMatchObject({ pack: "regular" });
  });
});
