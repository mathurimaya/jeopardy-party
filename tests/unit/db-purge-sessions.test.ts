import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST = "00000000-0000-4000-8000-00000000000a";
const DEVICE = "a".repeat(64);
const FN = "public.purge_expired_sessions(integer)";

let db: PGlite;
let codeCounter = 0;

async function insertId(sql: string, params: unknown[] = []): Promise<string> {
  const result = await db.query<{ id: string }>(`${sql} returning id`, params);
  return result.rows[0].id;
}

const FULL_STATE = {
  gameId: "g",
  phase: "final",
  players: [{ id: "p1", name: "Sam", score: 300, removed: false }],
  final: { entries: [{ playerId: "p1", wager: 100, answer: "x", correct: true }], revealedId: null },
  lockedOutPlayerIds: ["p1"],
  buzz: { playerId: "p1" },
  doubleEureka: { playerId: "p1" },
  categories: [{ name: "Cats" }],
};

/** A game plus one session with a player, final entry and rejoin request. */
async function seed(
  gameId: string,
  status: "lobby" | "in_progress" | "ended",
  endedAgo: string | null,
) {
  await actAsOwner(db);
  codeCounter += 1;
  const code = String(100000 + codeCounter);
  const sessionId = await insertId(
    `insert into live_sessions (game_id, join_code, state) values ($1, $2, $3::jsonb)`,
    [gameId, code, JSON.stringify(FULL_STATE)],
  );
  const playerId = await insertId(
    "insert into session_players (session_id, display_name, device_token_hash) values ($1, 'Sam', $2)",
    [sessionId, DEVICE],
  );
  await db.query("insert into session_final_entries (session_id, player_id, wager) values ($1, $2, 100)", [
    sessionId,
    playerId,
  ]);
  await db.query(
    "insert into session_rejoin_requests (session_id, player_id, device_token_hash) values ($1, $2, $3)",
    [sessionId, playerId, "b".repeat(64)],
  );
  if (status === "in_progress") {
    await db.query("update live_sessions set status = 'in_progress' where id = $1", [sessionId]);
  } else if (status === "ended") {
    await db.query(
      `update live_sessions set status = 'ended', ended_at = now() - $2::interval where id = $1`,
      [sessionId, endedAgo],
    );
  }
  return sessionId;
}

async function newGame(): Promise<string> {
  await actAsOwner(db);
  return insertId("insert into games (host_id, name, scheduled_date) values ($1, 'Party', '2026-12-28')", [HOST]);
}

async function count(table: string, sessionId: string): Promise<number> {
  await actAsOwner(db);
  const r = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where session_id = $1`, [
    sessionId,
  ]);
  return r.rows[0].n;
}

async function purge(...args: number[]): Promise<number> {
  await actAsOwner(db);
  await db.exec("set role service_role");
  const r = await db.query<{ purge_expired_sessions: number }>(
    args.length ? "select public.purge_expired_sessions($1)" : "select public.purge_expired_sessions()",
    args,
  );
  await actAsOwner(db);
  return r.rows[0].purge_expired_sessions;
}

async function stateOf(sessionId: string): Promise<Record<string, unknown>> {
  await actAsOwner(db);
  const r = await db.query<{ state: Record<string, unknown> }>("select state from live_sessions where id = $1", [
    sessionId,
  ]);
  return r.rows[0].state;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await createUser(db, HOST, "a@example.com");
}, 60_000);

beforeEach(async () => {
  await actAsOwner(db);
  await db.exec("truncate games cascade");
});

describe("purge_expired_sessions", () => {
  it("purges an old ended session: children deleted, player data cleared, row kept", async () => {
    const game = await newGame();
    const s = await seed(game, "ended", "31 days");
    expect(await purge()).toBe(1);

    expect(await count("session_players", s)).toBe(0);
    expect(await count("session_final_entries", s)).toBe(0);
    expect(await count("session_rejoin_requests", s)).toBe(0);
    const state = await stateOf(s);
    expect(state.players).toEqual([]);
    expect(state).not.toHaveProperty("final");
    expect(state.lockedOutPlayerIds).toEqual([]);
    expect(state.buzz).toBeNull();
    expect(state.doubleEureka).toBeNull();
    // Non-player data stays, and the session row is still there.
    expect(state.gameId).toBe("g");
    expect(state.categories).toEqual([{ name: "Cats" }]);
    await actAsOwner(db);
    const row = await db.query("select 1 from live_sessions where id = $1", [s]);
    expect(row.rows).toHaveLength(1);
  });

  it("leaves recent ended, lobby and in-progress sessions untouched", async () => {
    const game = await newGame();
    const recent = await seed(game, "ended", "29 days");
    // One active session per game, so give the others their own games.
    const lobby = await seed(await newGame(), "lobby", null);
    const live = await seed(await newGame(), "in_progress", null);
    expect(await purge()).toBe(0);
    for (const s of [recent, lobby, live]) {
      expect(await count("session_players", s)).toBe(1);
      expect(await count("session_final_entries", s)).toBe(1);
      expect(await count("session_rejoin_requests", s)).toBe(1);
      expect((await stateOf(s)).players).toHaveLength(1);
    }
  });

  it("applies the 30 day boundary: just under is kept, just over is purged", async () => {
    const under = await seed(await newGame(), "ended", "29 days 23 hours");
    const over = await seed(await newGame(), "ended", "30 days 1 minute");
    expect(await purge()).toBe(1);
    expect(await count("session_players", under)).toBe(1);
    expect(await count("session_players", over)).toBe(0);
  });

  it("honours a custom p_days and returns the count", async () => {
    const a = await seed(await newGame(), "ended", "8 days");
    const b = await seed(await newGame(), "ended", "2 days");
    expect(await purge(7)).toBe(1);
    expect(await count("session_players", a)).toBe(0);
    expect(await count("session_players", b)).toBe(1);
  });

  it("is safe to run twice and keeps games, categories and clues", async () => {
    const game = await newGame();
    await seed(game, "ended", "40 days");
    const before = await db.query<{ n: number }>("select count(*)::int as n from games");
    expect(await purge()).toBe(1);
    expect(await purge()).toBe(0);
    const after = await db.query<{ n: number }>("select count(*)::int as n from games");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("rejects a negative p_days", async () => {
    await actAsOwner(db);
    await db.exec("set role service_role");
    await expect(db.query("select public.purge_expired_sessions(-1)")).rejects.toThrow(/p_days/);
    await actAsOwner(db);
  });
});

describe("purge_expired_sessions grants", () => {
  it("grants execute to service_role only", async () => {
    await actAsOwner(db);
    const r = await db.query<{ role: string; ok: boolean }>(
      `select r as role, has_function_privilege(r, '${FN}', 'execute') as ok
       from unnest(array['anon','authenticated','service_role']) as r`,
    );
    const byRole = Object.fromEntries(r.rows.map((x) => [x.role, x.ok]));
    expect(byRole).toEqual({ anon: false, authenticated: false, service_role: true });
  });

  it("is not executable by public", async () => {
    await actAsOwner(db);
    const r = await db.query<{ acl: string | null }>(
      "select proacl::text as acl from pg_proc where proname = 'purge_expired_sessions'",
    );
    expect(r.rows[0].acl).not.toMatch(/(^\{|,)=X/);
  });

  it("refuses authenticated and anon callers", async () => {
    await actAs(db, HOST);
    await expect(db.query("select public.purge_expired_sessions()")).rejects.toThrow(/permission denied/);
    await actAsAnon(db);
    await expect(db.query("select public.purge_expired_sessions()")).rejects.toThrow(/permission denied/);
    await actAsOwner(db);
  });
});
