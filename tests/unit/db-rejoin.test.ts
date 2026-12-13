import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SessionRejoinRequestRow } from "@/lib/types/db";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const TABLE = "session_rejoin_requests";
const OLD_DEVICE = "a".repeat(64);
const NEW_DEVICE = "b".repeat(64);
const INSERT = `insert into ${TABLE} (session_id, player_id, device_token_hash) values ($1, $2, $3)`;
const RESOLVE = `update ${TABLE} set resolution = $1, resolved_at = now() where id = $2`;

let db: PGlite;

async function insertId(sql: string, params: unknown[] = []): Promise<string> {
  const result = await db.query<{ id: string }>(`${sql} returning id`, params);
  return result.rows[0].id;
}

async function actAsServiceRole() {
  await actAsOwner(db);
  await db.exec("set role service_role");
}

/** A game, session and player of `host`, plus a pending request made by the server. */
async function seed(host: string, joinCode: string) {
  await actAs(db, host);
  const gameId = await insertId("insert into games (name, scheduled_date) values ('Party', '2026-12-28')");
  const sessionId = await insertId("insert into live_sessions (game_id, join_code) values ($1, $2)", [gameId, joinCode]);
  const playerId = await insertId(
    "insert into session_players (session_id, display_name, device_token_hash) values ($1, 'Sam', $2)",
    [sessionId, OLD_DEVICE],
  );
  await actAsServiceRole();
  const requestId = await insertId(INSERT, [sessionId, playerId, NEW_DEVICE]);
  await actAsOwner(db);
  return { gameId, sessionId, playerId, requestId };
}

async function count(table: string): Promise<number> {
  const result = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return result.rows[0].n;
}

async function removePlayer(playerId: string) {
  await actAsOwner(db);
  await db.query("update session_players set removed_at = now() where id = $1", [playerId]);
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

describe("rejoin request schema", () => {
  it("enables row-level security", async () => {
    const result = await db.query<{ relrowsecurity: boolean }>(
      `select relrowsecurity from pg_class where oid = 'public.${TABLE}'::regclass`,
    );
    expect(result.rows[0].relrowsecurity).toBe(true);
  });

  it("grants only what each role needs", async () => {
    // Table-wide privileges. The host's update is limited to two columns (below).
    const expected = { anon: [], authenticated: ["SELECT"], service_role: ["SELECT", "INSERT", "UPDATE"] };
    for (const [role, privileges] of Object.entries(expected)) {
      const result = await db.query<{ privilege: string }>(
        `select p as privilege
         from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p
         where has_table_privilege($1, $2, p)`,
        [role, `public.${TABLE}`],
      );
      expect(result.rows.map((r) => r.privilege), role).toEqual(privileges);
    }
    const columns = await db.query<{ column_name: string }>(
      `select column_name::text from information_schema.columns
       where table_schema = 'public' and table_name = $1
         and has_column_privilege('authenticated', 'public.${TABLE}', column_name::text, 'UPDATE')
       order by column_name`,
      [TABLE],
    );
    expect(columns.rows.map((r) => r.column_name)).toEqual(["resolution", "resolved_at"]);
    const anonColumns = await db.query<{ any: boolean }>(
      `select has_any_column_privilege('anon', 'public.${TABLE}', 'SELECT, INSERT, UPDATE, REFERENCES') as any`,
    );
    expect(anonColumns.rows[0].any).toBe(false);
  });

  it("has exactly the columns in the row type", async () => {
    // `satisfies` makes tsc fail if the row type and this list differ; the query checks the database.
    const columns = {
      id: true, session_id: true, player_id: true, device_token_hash: true,
      requested_at: true, resolution: true, resolved_at: true, updated_at: true,
    } satisfies Record<keyof SessionRejoinRequestRow, true>;
    const result = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
      [TABLE],
    );
    expect(result.rows.map((r) => r.column_name).sort()).toEqual(Object.keys(columns).sort());
  });

  it("starts a request as pending with a request time and no resolved time", async () => {
    const { requestId } = await seed(HOST_A, "ABCD");
    const result = await db.query<{ resolution: string; requested: boolean; resolved_at: string | null }>(
      `select resolution, requested_at is not null as requested, resolved_at from ${TABLE} where id = $1`,
      [requestId],
    );
    expect(result.rows[0]).toEqual({ resolution: "pending", requested: true, resolved_at: null });
  });

  it("rejects raw tokens, unknown resolutions and a resolved time that does not match", async () => {
    const { requestId } = await seed(HOST_A, "ABCD");
    const bad: [string, RegExp][] = [
      ["device_token_hash = 'raw-device-token-0123456789'", /device_token_hash_format/],
      [`device_token_hash = '${"A".repeat(64)}'`, /device_token_hash_format/],
      ["resolution = 'expired', resolved_at = now()", /resolution_values/],
      ["resolution = 'approved'", /resolved_consistent/],
      ["resolved_at = now()", /resolved_consistent/],
    ];
    for (const [set, error] of bad) {
      await expect(db.query(`update ${TABLE} set ${set} where id = $1`, [requestId]), set).rejects.toThrow(error);
    }
  });

  it("allows only one pending request per player", async () => {
    const { sessionId, playerId } = await seed(HOST_A, "ABCD");
    await expect(db.query(INSERT, [sessionId, playerId, "c".repeat(64)])).rejects.toThrow(
      /session_rejoin_requests_one_pending_key/,
    );
  });

  it.each(["approved", "denied"])("lets a new request follow one that was %s", async (resolution) => {
    const { sessionId, playerId, requestId } = await seed(HOST_A, "ABCD");
    await db.query(RESOLVE, [resolution, requestId]);
    await db.query(INSERT, [sessionId, playerId, "c".repeat(64)]);
    expect(await count(TABLE)).toBe(2);
  });

  it("refuses a request for a player from another session", async () => {
    const a = await seed(HOST_A, "ABCD");
    const b = await seed(HOST_B, "WXYZ");
    await db.query(RESOLVE, ["denied", a.requestId]);
    await expect(db.query(INSERT, [b.sessionId, a.playerId, NEW_DEVICE])).rejects.toThrow(
      /session_rejoin_requests_player_id_session_id_fkey/,
    );
  });

  it("refuses a new request for a removed player", async () => {
    const { sessionId, playerId, requestId } = await seed(HOST_A, "ABCD");
    await db.query(RESOLVE, ["denied", requestId]);
    await removePlayer(playerId);
    await actAsServiceRole();
    await expect(db.query(INSERT, [sessionId, playerId, NEW_DEVICE])).rejects.toThrow(/removed player/);
  });

  it("lets the host deny, but not approve, a request whose player was removed", async () => {
    const { playerId, requestId } = await seed(HOST_A, "ABCD");
    await removePlayer(playerId);
    await actAs(db, HOST_A);
    await expect(db.query(RESOLVE, ["approved", requestId])).rejects.toThrow(/removed player/);
    expect((await db.query(RESOLVE, ["denied", requestId])).affectedRows).toBe(1);
  });

  it("keeps updated_at current", async () => {
    const { requestId } = await seed(HOST_A, "ABCD");
    const result = await db.query<{ recent: boolean }>(
      `update ${TABLE} set updated_at = '2000-01-01' where id = $1
       returning updated_at > now() - interval '1 minute' as recent`,
      [requestId],
    );
    expect(result.rows[0].recent).toBe(true);
  });

  it.each(["live_sessions", "games"])("removes requests when their %s row is deleted", async (table) => {
    const { gameId, sessionId } = await seed(HOST_A, "ABCD");
    await db.query(`delete from ${table} where id = $1`, [table === "games" ? gameId : sessionId]);
    expect(await count(TABLE)).toBe(0);
  });

  it("removes a request when its player row is deleted", async () => {
    const { playerId } = await seed(HOST_A, "ABCD");
    await db.query("delete from session_players where id = $1", [playerId]);
    expect(await count(TABLE)).toBe(0);
  });
});

describe("rejoin request access", () => {
  it.each(["approved", "denied"])("the owning host reads a request and marks it %s", async (resolution) => {
    const { requestId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_A);
    expect(await count(TABLE)).toBe(1);
    expect((await db.query(RESOLVE, [resolution, requestId])).affectedRows).toBe(1);
  });

  it("another host cannot read or resolve it", async () => {
    const { requestId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_B);
    expect(await count(TABLE)).toBe(0);
    expect((await db.query(RESOLVE, ["approved", requestId])).affectedRows).toBe(0);
    await actAsOwner(db);
    const result = await db.query<{ resolution: string }>(`select resolution from ${TABLE} where id = $1`, [requestId]);
    expect(result.rows[0].resolution).toBe("pending");
  });

  it("a host cannot change a request once it is resolved", async () => {
    const { requestId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_A);
    await db.query(RESOLVE, ["denied", requestId]);
    expect((await db.query(RESOLVE, ["approved", requestId])).affectedRows).toBe(0);
  });

  it("a host cannot create, delete or re-target a request", async () => {
    const { sessionId, playerId, requestId } = await seed(HOST_A, "ABCD");
    await actAs(db, HOST_A);
    const attempts: [string, unknown[]][] = [
      [INSERT, [sessionId, playerId, NEW_DEVICE]],
      [`delete from ${TABLE} where id = $1`, [requestId]],
      [`update ${TABLE} set device_token_hash = $1 where id = $2`, ["c".repeat(64), requestId]],
      [`update ${TABLE} set player_id = $1 where id = $2`, [playerId, requestId]],
      [`update ${TABLE} set session_id = $1 where id = $2`, [sessionId, requestId]],
    ];
    for (const [sql, params] of attempts) {
      await expect(db.query(sql, params), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("anon is denied everything", async () => {
    const { sessionId, playerId, requestId } = await seed(HOST_A, "ABCD");
    await actAsAnon(db);
    const attempts: [string, unknown[]][] = [
      [`select * from ${TABLE}`, []],
      [INSERT, [sessionId, playerId, NEW_DEVICE]],
      [RESOLVE, ["approved", requestId]],
      [`delete from ${TABLE}`, []],
    ];
    for (const [sql, params] of attempts) {
      await expect(db.query(sql, params), sql).rejects.toThrow(/permission denied/);
    }
  });
});
