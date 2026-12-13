import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { LiveSessionRow, SessionFinalEntryRow, SessionPlayerRow } from "@/lib/types/db";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const TABLES = ["live_sessions", "session_players", "session_final_entries"] as const;
const DEVICE = "a".repeat(64);

let db: PGlite;

async function insertId(sql: string, params: unknown[] = []): Promise<string> {
  const result = await db.query<{ id: string }>(`${sql} returning id`, params);
  return result.rows[0].id;
}

/** As `host`: a game, a live session, one player and that player's final entry. */
async function seed(host: string, joinCode: string) {
  await actAs(db, host);
  const gameId = await insertId("insert into games (name, scheduled_date) values ('Party', '2026-12-28')");
  const sessionId = await insertId(
    `insert into live_sessions (game_id, join_code, state) values ($1, $2, '{"answer":"secret"}')`,
    [gameId, joinCode],
  );
  const playerId = await insertId(
    "insert into session_players (session_id, display_name, device_token_hash) values ($1, 'Sam', $2)",
    [sessionId, DEVICE],
  );
  const entryId = await insertId(
    "insert into session_final_entries (session_id, player_id, wager) values ($1, $2, 100)",
    [sessionId, playerId],
  );
  return { gameId, sessionId, playerId, entryId };
}

async function count(table: string): Promise<number> {
  const result = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return result.rows[0].n;
}

async function actAsServiceRole() {
  await actAsOwner(db);
  await db.exec("set role service_role");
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
  await db.exec("truncate games cascade");
});

describe("live session schema", () => {
  it("enables row-level security on all three tables", async () => {
    const result = await db.query<{ relname: string }>(
      `select relname from pg_class
       where relnamespace = 'public'::regnamespace and relrowsecurity and relname = any($1)`,
      [[...TABLES]],
    );
    expect(result.rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
  });

  it("grants anon nothing, and hosts and the server only select, insert and update", async () => {
    const expected = { anon: [], authenticated: ["SELECT", "INSERT", "UPDATE"], service_role: ["SELECT", "INSERT", "UPDATE"] };
    for (const table of TABLES) {
      for (const [role, privileges] of Object.entries(expected)) {
        const result = await db.query<{ privilege: string }>(
          `select p as privilege
           from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p
           where has_table_privilege($1, $2, p)`,
          [role, `public.${table}`],
        );
        expect(result.rows.map((r) => r.privilege), `${role} on ${table}`).toEqual(privileges);
      }
    }
  });

  it("has exactly the columns in the row types", async () => {
    // `satisfies` makes tsc fail if a row type and this list differ; the query checks the database.
    const columns = {
      live_sessions: {
        id: true, game_id: true, join_code: true, status: true, state: true, version: true,
        started_at: true, ended_at: true, created_at: true, updated_at: true,
      } satisfies Record<keyof LiveSessionRow, true>,
      session_players: {
        id: true, session_id: true, display_name: true, score: true, device_token_hash: true,
        joined_at: true, removed_at: true, updated_at: true,
      } satisfies Record<keyof SessionPlayerRow, true>,
      session_final_entries: {
        id: true, session_id: true, player_id: true, wager: true, answer: true, submitted_at: true,
        result: true, created_at: true, updated_at: true,
      } satisfies Record<keyof SessionFinalEntryRow, true>,
    };
    for (const table of TABLES) {
      const result = await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
        [table],
      );
      expect(result.rows.map((r) => r.column_name).sort(), table).toEqual(Object.keys(columns[table]).sort());
    }
  });

  it("rejects a duplicate active join code, even from another host, and frees it once ended", async () => {
    const a = await seed(HOST_A, "ABCD");
    await expect(seed(HOST_B, "ABCD")).rejects.toThrow(/live_sessions_active_join_code_key/);
    await actAs(db, HOST_A);
    await db.query("update live_sessions set status = 'ended', ended_at = now() where id = $1", [a.sessionId]);
    await expect(seed(HOST_B, "ABCD")).resolves.toBeDefined();
  });

  it("rejects bad join codes, statuses, versions, states, names, tokens, wagers, answers and results", async () => {
    const { gameId, sessionId, playerId, entryId } = await seed(HOST_A, "ABCD");
    const bad: [string, string, RegExp][] = [
      ["insert into live_sessions (game_id, join_code) values ($1, 'abcd')", gameId, /join_code_format/],
      ["update live_sessions set status = 'paused' where id = $1", sessionId, /status_values/],
      ["update live_sessions set status = 'ended' where id = $1", sessionId, /ended_consistent/],
      ["update live_sessions set ended_at = now() where id = $1", sessionId, /ended_consistent/],
      ["insert into live_sessions (game_id, join_code, version) values ($1, 'WXYZ', -1)", gameId, /version_not_negative/],
      ["update live_sessions set state = '[]' where id = $1", sessionId, /state_object/],
      ["update session_players set display_name = '   ' where id = $1", playerId, /display_name_length/],
      ["update session_players set display_name = repeat('x', 41) where id = $1", playerId, /display_name_length/],
      ["update session_players set device_token_hash = 'short' where id = $1", playerId, /device_token_hash_length/],
      ["update session_final_entries set answer = repeat('x', 201) where id = $1", entryId, /answer_length/],
      ["update session_final_entries set wager = -1 where id = $1", entryId, /wager_not_negative/],
      ["update session_final_entries set result = 'maybe' where id = $1", entryId, /result_values/],
    ];
    for (const [sql, id, error] of bad) {
      await expect(db.query(sql, [id]), sql).rejects.toThrow(error);
    }
  });

  it("lets version go up but never down", async () => {
    const { sessionId } = await seed(HOST_A, "ABCD");
    const up = await db.query("update live_sessions set version = 1 where id = $1 and version = 0", [sessionId]);
    expect(up.affectedRows).toBe(1);
    await expect(db.query("update live_sessions set version = 0 where id = $1", [sessionId])).rejects.toThrow(
      /cannot go down/,
    );
  });

  it("keeps updated_at current on all three tables", async () => {
    const ids = await seed(HOST_A, "ABCD");
    const rows = [
      ["live_sessions", ids.sessionId],
      ["session_players", ids.playerId],
      ["session_final_entries", ids.entryId],
    ] as const;
    for (const [table, id] of rows) {
      // The trigger overwrites any value sent with an update.
      const result = await db.query<{ recent: boolean }>(
        `update ${table} set updated_at = '2000-01-01' where id = $1
         returning updated_at > now() - interval '1 minute' as recent`,
        [id],
      );
      expect(result.rows[0].recent, table).toBe(true);
    }
  });

  it("keeps negative scores", async () => {
    const { playerId } = await seed(HOST_A, "ABCD");
    await db.query("update session_players set score = -600 where id = $1", [playerId]);
    const result = await db.query<{ score: number }>("select score from session_players where id = $1", [playerId]);
    expect(result.rows[0].score).toBe(-600);
  });

  it("allows one active player per device and one final entry per player", async () => {
    const { sessionId, playerId } = await seed(HOST_A, "ABCD");
    const rejoin = () =>
      db.query("insert into session_players (session_id, display_name, device_token_hash) values ($1, 'Sam', $2)", [
        sessionId,
        DEVICE,
      ]);
    await expect(rejoin()).rejects.toThrow(/session_players_active_device_key/);
    await expect(
      db.query("insert into session_final_entries (session_id, player_id) values ($1, $2)", [sessionId, playerId]),
    ).rejects.toThrow(/one_per_player/);
    await db.query("update session_players set removed_at = now() where id = $1", [playerId]);
    await expect(rejoin()).resolves.toBeDefined();
  });

  it("refuses a final entry for a player from another session", async () => {
    const a = await seed(HOST_A, "ABCD");
    const b = await seed(HOST_B, "WXYZ");
    await expect(
      db.query("insert into session_final_entries (session_id, player_id) values ($1, $2)", [b.sessionId, a.playerId]),
    ).rejects.toThrow(/session_final_entries_player_id_session_id_fkey/);
  });

  it("deleting a game removes its sessions, players and final entries", async () => {
    const { gameId } = await seed(HOST_A, "ABCD");
    await db.query("delete from games where id = $1", [gameId]);
    await actAsOwner(db);
    for (const table of TABLES) expect(await count(table), table).toBe(0);
  });
});

describe("live session access", () => {
  it("a host inserts, reads and updates their own rows", async () => {
    const { sessionId, playerId, entryId } = await seed(HOST_A, "ABCD");
    for (const table of TABLES) expect(await count(table), table).toBe(1);
    const updates = [
      ["update live_sessions set status = 'in_progress', started_at = now() where id = $1", sessionId],
      ["update session_players set score = 200 where id = $1", playerId],
      ["update session_final_entries set result = 'correct' where id = $1", entryId],
    ] as const;
    for (const [sql, id] of updates) expect((await db.query(sql, [id])).affectedRows, sql).toBe(1);
  });

  it("another host cannot read or update them", async () => {
    const { sessionId, playerId, entryId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_B);
    for (const table of TABLES) expect(await count(table), table).toBe(0);
    const attempts = [
      ["update live_sessions set state = '{}' where id = $1", sessionId],
      ["update session_players set score = 9999 where id = $1", playerId],
      ["update session_final_entries set result = 'correct' where id = $1", entryId],
    ] as const;
    for (const [sql, id] of attempts) expect((await db.query(sql, [id])).affectedRows, sql).toBe(0);
  });

  it("another host cannot add rows to them", async () => {
    const { gameId, sessionId, playerId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_B);
    const attempts: [string, unknown[]][] = [
      ["insert into live_sessions (game_id, join_code) values ($1, 'WXYZ')", [gameId]],
      ["insert into session_players (session_id, display_name) values ($1, 'Intruder')", [sessionId]],
      ["insert into session_final_entries (session_id, player_id) values ($1, $2)", [sessionId, playerId]],
    ];
    for (const [sql, params] of attempts) {
      await expect(db.query(sql, params), sql).rejects.toThrow(/row-level security/);
    }
  });

  it("a host cannot move their own rows under another host", async () => {
    const b = await seed(HOST_B, "WXYZ");
    const a = await seed(HOST_A, "ABCD");
    const moves = [
      ["update live_sessions set game_id = $1 where id = $2", b.gameId, a.sessionId],
      ["update session_players set session_id = $1 where id = $2", b.sessionId, a.playerId],
      ["update session_final_entries set session_id = $1 where id = $2", b.sessionId, a.entryId],
    ] as const;
    for (const [sql, target, id] of moves) {
      await expect(db.query(sql, [target, id]), sql).rejects.toThrow(/row-level security/);
    }
  });

  it("hosts cannot delete rows", async () => {
    await seed(HOST_A, "ABCD");
    for (const table of TABLES) {
      await expect(db.query(`delete from ${table}`), table).rejects.toThrow(/permission denied/);
    }
  });

  it("signed-out visitors are refused on every table", async () => {
    await seed(HOST_A, "ABCD");
    await actAsAnon(db);
    for (const table of TABLES) {
      await expect(db.query(`select * from ${table}`), table).rejects.toThrow(/permission denied/);
    }
  });

  it("the server role can read and update but not delete", async () => {
    const { playerId } = await seed(HOST_A, "ABCD");
    await actAsServiceRole();
    for (const table of TABLES) expect(await count(table), table).toBe(1);
    const updated = await db.query("update session_players set score = 100 where id = $1", [playerId]);
    expect(updated.affectedRows).toBe(1);
    await expect(db.query("delete from session_players where id = $1", [playerId])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("one active session per game (launch reuses it)", () => {
  const launchAgain = (gameId: string) =>
    db.query("insert into live_sessions (game_id, join_code) values ($1, 'QRST')", [gameId]);

  it("refuses a second session that has not ended", async () => {
    const { gameId } = await seed(HOST_A, "ABCD");
    await expect(launchAgain(gameId)).rejects.toThrow(/live_sessions_one_active_per_game_key/);
  });

  it("allows a new session once the old one has ended", async () => {
    const { gameId, sessionId } = await seed(HOST_A, "ABCD");
    await db.query("update live_sessions set status = 'ended', ended_at = now() where id = $1", [sessionId]);
    await expect(launchAgain(gameId)).resolves.toBeDefined();
  });
});
