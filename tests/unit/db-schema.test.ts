import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const TABLES = ["games", "game_categories", "game_clues", "game_final_rounds"] as const;

let db: PGlite;

/** As HOST_A: one game with one category, one clue and a final round. */
async function seedHostAGame() {
  await actAs(db, HOST_A);
  const game = await db.query<{ id: string }>(
    "insert into games (name, scheduled_date, round_count) values ('Christmas Party', '2026-12-28', 2) returning id",
  );
  const gameId = game.rows[0].id;
  const category = await db.query<{ id: string }>(
    "insert into game_categories (game_id, round, position, title) values ($1, 1, 0, 'Holiday Movies') returning id",
    [gameId],
  );
  const categoryId = category.rows[0].id;
  const clue = await db.query<{ id: string }>(
    "insert into game_clues (category_id, row, value, clue_text, answer) values ($1, 0, 200, 'A clue', 'An answer') returning id",
    [categoryId],
  );
  await db.query(
    "insert into game_final_rounds (game_id, category, clue_text, answer) values ($1, 'Winter', 'Final clue', 'Final answer')",
    [gameId],
  );
  return { gameId, categoryId, clueId: clue.rows[0].id };
}

async function count(table: string): Promise<number> {
  const result = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return result.rows[0].n;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

beforeEach(async () => {
  // Fresh, empty tables for every test (as the owner, so RLS doesn't apply).
  await actAsOwner(db);
  await db.exec(`truncate ${TABLES.join(", ")} cascade`);
});

describe("schema", () => {
  it("creates all four tables with row-level security enabled", async () => {
    const result = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'
         and relname = any($1) order by relname`,
      [[...TABLES]],
    );
    expect(result.rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    for (const row of result.rows) expect(row.relrowsecurity, row.relname).toBe(true);
  });

  it("has row-level security on every table in public (including future ones)", async () => {
    const result = await db.query<{ relname: string }>(
      `select relname from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`,
    );
    expect(result.rows.map((r) => r.relname)).toEqual([]);
  });

  it("gives signed-out visitors no access to any table", async () => {
    for (const table of TABLES) {
      const result = await db.query<{ ok: boolean }>(
        "select has_table_privilege('anon', $1, 'select') or has_table_privilege('anon', $1, 'insert') as ok",
        [`public.${table}`],
      );
      expect(result.rows[0].ok, table).toBe(false);
    }
  });

  it("gives signed-in hosts only select, insert, update and delete", async () => {
    for (const table of TABLES) {
      const result = await db.query<{ privilege: string; granted: boolean }>(
        `select p as privilege, has_table_privilege('authenticated', $1, p) as granted
         from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p`,
        [`public.${table}`],
      );
      const granted = result.rows.filter((r) => r.granted).map((r) => r.privilege);
      expect(granted, table).toEqual(["SELECT", "INSERT", "UPDATE", "DELETE"]);
    }
  });

  it("rejects out-of-range round_count, round, position and row", async () => {
    await actAs(db, HOST_A);
    await expect(
      db.query("insert into games (name, scheduled_date, round_count) values ('X', '2026-12-28', 3)"),
    ).rejects.toThrow(/games_round_count_range/);

    const { gameId, categoryId } = await seedHostAGame();
    await expect(
      db.query("insert into game_categories (game_id, round, position) values ($1, 3, 1)", [gameId]),
    ).rejects.toThrow(/game_categories_round_range/);
    await expect(
      db.query("insert into game_categories (game_id, round, position) values ($1, 1, 6)", [gameId]),
    ).rejects.toThrow(/game_categories_position_range/);
    await expect(
      db.query("insert into game_clues (category_id, row, value) values ($1, 5, 200)", [categoryId]),
    ).rejects.toThrow(/game_clues_row_range/);
  });

  it("allows only one final round per game", async () => {
    const { gameId } = await seedHostAGame();
    await expect(
      db.query("insert into game_final_rounds (game_id) values ($1)", [gameId]),
    ).rejects.toThrow(/duplicate key/);
  });

  it("deleting a game removes its categories, clues and final round", async () => {
    const { gameId } = await seedHostAGame();
    await db.query("delete from games where id = $1", [gameId]);
    await actAsOwner(db);
    for (const table of TABLES) expect(await count(table), table).toBe(0);
  });

  it("keeps updated_at current on update", async () => {
    const { gameId } = await seedHostAGame();
    await actAsOwner(db);
    await db.query("update games set updated_at = '2000-01-01' where id = $1", [gameId]);
    await actAs(db, HOST_A);
    await db.query("update games set name = 'Renamed' where id = $1", [gameId]);
    const result = await db.query<{ recent: boolean }>(
      "select updated_at > now() - interval '1 minute' as recent from games where id = $1",
      [gameId],
    );
    expect(result.rows[0].recent).toBe(true);
  });
});

describe("row-level security between hosts", () => {
  it("a host sees and edits their own game, categories, clues and final round", async () => {
    const { gameId, clueId } = await seedHostAGame();
    for (const table of TABLES) expect(await count(table), table).toBe(1);
    const updated = await db.query("update game_clues set answer = 'New' where id = $1", [clueId]);
    expect(updated.affectedRows).toBe(1);
    const host = await db.query<{ host_id: string }>("select host_id from games where id = $1", [gameId]);
    expect(host.rows[0].host_id).toBe(HOST_A);
  });

  it("host B cannot see host A's rows in any table", async () => {
    await seedHostAGame();
    await actAs(db, HOST_B);
    for (const table of TABLES) expect(await count(table), table).toBe(0);
  });

  it("host B cannot update or delete host A's rows", async () => {
    const { gameId, categoryId, clueId } = await seedHostAGame();
    await actAs(db, HOST_B);
    const attempts = [
      ["update games set name = 'Hacked' where id = $1", gameId],
      ["update game_categories set title = 'Hacked' where id = $1", categoryId],
      ["update game_clues set answer = 'Hacked' where id = $1", clueId],
      ["update game_final_rounds set answer = 'Hacked' where game_id = $1", gameId],
      ["delete from game_clues where id = $1", clueId],
      ["delete from game_categories where id = $1", categoryId],
      ["delete from game_final_rounds where game_id = $1", gameId],
      ["delete from games where id = $1", gameId],
    ] as const;
    for (const [sql, id] of attempts) {
      const result = await db.query(sql, [id]);
      expect(result.affectedRows, sql).toBe(0);
    }
    await actAs(db, HOST_A);
    for (const table of TABLES) expect(await count(table), table).toBe(1);
    const clue = await db.query<{ answer: string }>("select answer from game_clues where id = $1", [clueId]);
    expect(clue.rows[0].answer).toBe("An answer");
  });

  it("host B cannot add rows to host A's game", async () => {
    const { gameId, categoryId } = await seedHostAGame();
    await actAs(db, HOST_B);
    const denied = /row-level security/;
    await expect(
      db.query("insert into game_categories (game_id, round, position) values ($1, 1, 1)", [gameId]),
    ).rejects.toThrow(denied);
    await expect(
      db.query("insert into game_clues (category_id, row, value) values ($1, 1, 400)", [categoryId]),
    ).rejects.toThrow(denied);
    await actAsOwner(db);
    await db.query("delete from game_final_rounds where game_id = $1", [gameId]);
    await actAs(db, HOST_B);
    await expect(
      db.query("insert into game_final_rounds (game_id) values ($1)", [gameId]),
    ).rejects.toThrow(denied);
  });

  it("a host cannot create a game for someone else or hand one over", async () => {
    const { gameId } = await seedHostAGame();
    await expect(
      db.query("insert into games (host_id, name, scheduled_date) values ($1, 'X', '2026-12-28')", [HOST_B]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.query("update games set host_id = $1 where id = $2", [HOST_B, gameId]),
    ).rejects.toThrow(/row-level security/);
  });

  it("a host cannot move their category into another host's game", async () => {
    const { categoryId } = await seedHostAGame();
    await actAs(db, HOST_B);
    const other = await db.query<{ id: string }>(
      "insert into games (name, scheduled_date) values ('B game', '2026-12-30') returning id",
    );
    await actAs(db, HOST_A);
    await expect(
      db.query("update game_categories set game_id = $1 where id = $2", [other.rows[0].id, categoryId]),
    ).rejects.toThrow(/row-level security/);
  });

  it("signed-out visitors are refused on every table", async () => {
    await seedHostAGame();
    await actAsAnon(db);
    for (const table of TABLES) {
      await expect(db.query(`select * from ${table}`), table).rejects.toThrow(/permission denied/);
    }
  });
});
