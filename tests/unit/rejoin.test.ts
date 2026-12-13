import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decideRejoin } from "@/components/host/pending-rejoins";
import { getSignedInHost } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { joinSession } from "@/lib/game/join-game";
import { createJoinThrottle } from "@/lib/game/join-throttle";
import { buzz, hashDeviceToken } from "@/lib/game/player-events";
import { playerCookieName, resolveSessionPlayer } from "@/lib/game/player-session";
import {
  APPROVAL_GRACE_MS,
  confirmRejoin,
  denyRejoin,
  findRejoinStatus,
  listPendingRejoins,
  requestRejoin,
} from "@/lib/game/rejoin";
import type { Database } from "@/lib/types/db";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSignedInHost: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/game/public-view", () => ({ publishSession: vi.fn() }));

const SESSION = "00000000-0000-4000-8000-000000000001";
const OTHER_SESSION = "00000000-0000-4000-8000-000000000009";
const PLAYER = "00000000-0000-4000-8000-000000000002";
const OTHER_PLAYER = "00000000-0000-4000-8000-000000000003";
const GAME = "00000000-0000-4000-8000-000000000004";
const HOST = "00000000-0000-4000-8000-00000000000a";
const CODE = "ABC23";
const OLD = "old-device-token-0001";
const NEW = "new-device-token-0002";
const THIRD = "third-device-token-003";

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

/**
 * A small in-memory database that applies eq/is filters, ordering and writes, and
 * keeps the schema's two request rules: one pending request per player, and none
 * but a denial for a removed player. It has no row-level security. Codes in
 * `insertErrors` fail the next inserts, standing in for a phone that got there first.
 */
function memoryDb(tables: Tables, insertErrors: string[]) {
  const removed = (playerId: unknown) =>
    (tables.session_players ?? []).some((row) => row.id === playerId && row.removed_at !== null);
  const refused = { data: null, error: { code: "23514", message: "removed player" } };
  let sequence = 0;
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let op: "select" | "insert" | "update" = "select";
    let values: Row = {};
    let newestFirst: string | null = null;
    let single = false;
    let returning = false;
    const run = () => {
      const rows = (tables[table] ??= []);
      if (op === "insert") {
        const injected = insertErrors.shift();
        if (injected) return { data: null, error: { code: injected, message: "injected" } };
        if (table === "session_rejoin_requests" && removed(values.player_id)) return refused;
        if (
          table === "session_rejoin_requests" &&
          rows.some((row) => row.player_id === values.player_id && row.resolution === "pending")
        ) {
          return { data: null, error: { code: "23505", message: "duplicate" } };
        }
        sequence += 1;
        const inserted = {
          id: `00000000-0000-4000-8000-1000000000${String(sequence).padStart(2, "0")}`,
          resolution: "pending",
          resolved_at: null,
          requested_at: sequence,
          ...values,
        };
        rows.push(inserted);
        return { data: single ? { ...inserted } : null, error: null };
      }
      const found = rows.filter((row) => filters.every(([column, value]) => row[column] === value));
      if (op === "update") {
        const blocked =
          table === "session_rejoin_requests" &&
          values.resolution !== "denied" &&
          found.some((row) => removed(row.player_id));
        if (blocked) return refused;
        found.forEach((row) => Object.assign(row, values));
        return { data: returning ? found.map((row) => ({ ...row })) : null, error: null };
      }
      if (newestFirst) {
        const key = newestFirst;
        found.sort((a, b) => Number(b[key]) - Number(a[key]));
      }
      const copies = found.map((row) => ({ ...row }));
      return { data: single ? (copies[0] ?? null) : copies, error: null };
    };
    const chain = {
      select: () => ((returning = true), chain),
      insert: (row: Row) => ((op = "insert"), (values = row), chain),
      update: (row: Row) => ((op = "update"), (values = row), chain),
      eq: (column: string, value: unknown) => (filters.push([column, value]), chain),
      is: (column: string, value: unknown) => (filters.push([column, value]), chain),
      order: (column: string) => ((newestFirst = column), chain),
      limit: () => chain,
      single: () => ((single = true), chain),
      maybeSingle: () => ((single = true), chain),
      then: (done: (value: unknown) => void) => done(run()),
    };
    return chain;
  };
  return { from } as unknown as SupabaseClient<Database>;
}

let tables: Tables;
let db: SupabaseClient<Database>;
let insertErrors: string[];

beforeEach(() => {
  tables = {
    games: [{ id: GAME, host_id: HOST, name: "Party" }],
    live_sessions: [
      {
        id: SESSION,
        game_id: GAME,
        join_code: CODE,
        ended_at: null,
        state: {
          phase: "board",
          players: [
            { id: PLAYER, name: "Sam", score: 400, removed: false },
            { id: OTHER_PLAYER, name: "Alex", score: 100, removed: false },
          ],
        },
      },
    ],
    session_players: [
      { id: PLAYER, session_id: SESSION, display_name: "Sam", device_token_hash: hashDeviceToken(OLD), removed_at: null },
      { id: OTHER_PLAYER, session_id: SESSION, display_name: "Alex", device_token_hash: hashDeviceToken("alex-device-token-1"), removed_at: null },
    ],
    session_rejoin_requests: [],
  };
  insertErrors = [];
  db = memoryDb(tables, insertErrors);
});

const cookie = (token?: string) => (name: string) => (name === playerCookieName(SESSION) ? token : undefined);
const join = (name: string, token?: string) =>
  joinSession(
    { code: CODE, name, client: "c1" },
    { admin: db, readCookie: cookie(token), throttle: createJoinThrottle() },
  );
const who = (token: string) => resolveSessionPlayer(SESSION, { admin: db, readCookie: cookie(token) });
const status = (token: string) => findRejoinStatus(SESSION, { admin: db, readCookie: cookie(token) });
const requests = () => tables.session_rejoin_requests;
const pending = () => requests().filter((row) => row.resolution === "pending");
const ask = (token: string, playerId = PLAYER) =>
  requestRejoin(db, { sessionId: SESSION, playerId, token });
const asHost = (id: string | null = HOST) => ({
  supabase: db,
  getHost: async () => (id ? { id, email: null } : null),
});

describe("rejoin on the same phone", () => {
  it("matching cookie returns the existing player", async () => {
    expect(await who(OLD)).toMatchObject({ playerId: PLAYER, name: "Sam" });
    expect(await join("Anything", OLD)).toEqual({ ok: true, sessionId: SESSION, code: CODE, token: null });
    expect(tables.session_players).toHaveLength(2);
  });

  it("never matches a cookie from another game's session", async () => {
    const otherCookie = (name: string) => (name === playerCookieName(OTHER_SESSION) ? OLD : undefined);
    expect(await resolveSessionPlayer(SESSION, { admin: db, readCookie: otherCookie })).toBeNull();
    // Even the right token does not match in a session where it was never bound.
    expect(
      await resolveSessionPlayer(OTHER_SESSION, { admin: db, readCookie: otherCookie }),
    ).toBeNull();
    expect(await findRejoinStatus(SESSION, { admin: db, readCookie: otherCookie })).toBeNull();
  });
});

describe("rejoin from a new phone", () => {
  it("a name match creates one pending request and no player", async () => {
    const result = await join("  sAM ");
    if (!result.ok || !result.token) throw new Error("expected a request");
    expect(requests()).toHaveLength(1);
    expect(requests()[0]).toMatchObject({
      session_id: SESSION,
      player_id: PLAYER,
      device_token_hash: hashDeviceToken(result.token),
      resolution: "pending",
    });
    expect(tables.session_players).toHaveLength(2);
    expect(await status(result.token)).toBe("pending");
    expect(await who(result.token)).toBeNull();
    expect(await who(OLD)).not.toBeNull();

    // Submitting again changes nothing.
    expect(await join("Sam", result.token)).toMatchObject({ ok: true, token: result.token });
    expect(requests()).toHaveLength(1);
  });

  it("cannot buzz while pending", async () => {
    await ask(NEW);
    expect(await buzz({ sessionId: SESSION, playerId: PLAYER, token: NEW }, { admin: db })).toEqual({
      ok: false,
      reason: "unknown_player",
    });
  });

  it("a newer request for the same player replaces the older one", async () => {
    await ask(NEW);
    await ask(THIRD);
    expect(pending()).toHaveLength(1);
    expect(pending()[0].device_token_hash).toBe(hashDeviceToken(THIRD));
    expect(await status(NEW)).toBe("denied");
    expect(await status(THIRD)).toBe("pending");
  });

  it("asking for another player withdraws the first request", async () => {
    await ask(NEW);
    await join("Alex", NEW);
    expect(pending()).toHaveLength(1);
    expect(pending()[0].player_id).toBe(OTHER_PLAYER);
  });

  it("tries again when another phone gets there first", async () => {
    insertErrors.push("23505");
    expect(await ask(NEW)).toBe(true);
    expect(pending()).toHaveLength(1);
  });

  it("asks to try again when it keeps losing that race", async () => {
    insertErrors.push("23505", "23505");
    expect(await join("Sam")).toEqual({ ok: false, reason: "busy" });
    expect(requests()).toHaveLength(0);
  });

  it("records nothing for a player removed just before the request", async () => {
    tables.session_players[0].removed_at = "2026-12-13T00:00:00Z";
    expect(await ask(NEW)).toBe(false);
    expect(requests()).toHaveLength(0);
  });

  it("joining under a new name withdraws the request", async () => {
    await ask(NEW);
    const repo = {
      load: async () => null,
      save: async () => false,
    };
    await joinSession(
      { code: CODE, name: "Robin", client: "c1" },
      { admin: db, repo, readCookie: cookie(NEW), throttle: createJoinThrottle() },
    );
    expect(pending()).toHaveLength(0);
  });
});

describe("confirmRejoin", () => {
  it("rebinds the hash and invalidates the old device", async () => {
    await ask(NEW);
    expect(await confirmRejoin(requests()[0].id, asHost())).toEqual({ ok: true });
    expect(requests()[0]).toMatchObject({ resolution: "approved" });
    expect(await who(NEW)).toMatchObject({ playerId: PLAYER, name: "Sam" });
    expect(await who(OLD)).toBeNull();
    expect(await buzz({ sessionId: SESSION, playerId: PLAYER, token: OLD }, { admin: db })).toEqual({
      ok: false,
      reason: "unknown_player",
    });
    expect(tables.live_sessions[0].state).toMatchObject({ players: [{ score: 400 }, { score: 100 }] });
  });

  it("acts once", async () => {
    await ask(NEW);
    await confirmRejoin(requests()[0].id, asHost());
    expect(await confirmRejoin(requests()[0].id, asHost())).toEqual({ ok: false, reason: "resolved" });
    expect(await denyRejoin(requests()[0].id, asHost())).toEqual({ ok: false, reason: "resolved" });
  });

  it("refuses a player the host removed", async () => {
    await ask(NEW);
    tables.session_players[0].removed_at = "2026-12-13T00:00:00Z";
    expect(await status(NEW)).toBe("denied");
    expect(await confirmRejoin(requests()[0].id, asHost())).toEqual({ ok: false, reason: "removed" });
    expect(tables.session_players[0].device_token_hash).toBe(hashDeviceToken(OLD));
    expect(requests()[0].resolution).toBe("denied");
    expect(await who(NEW)).toBeNull();
  });

  it("keeps the phone waiting only briefly if the approval never bound it", async () => {
    await ask(NEW);
    Object.assign(requests()[0], { resolution: "approved", resolved_at: new Date().toISOString() });
    expect(await status(NEW)).toBe("pending");
    requests()[0].resolved_at = new Date(Date.now() - APPROVAL_GRACE_MS - 1000).toISOString();
    expect(await status(NEW)).toBeNull();
  });
});

describe("denyRejoin", () => {
  it("resolves the request as denied and leaves the player alone", async () => {
    await ask(NEW);
    expect(await denyRejoin(requests()[0].id, asHost())).toEqual({ ok: true });
    expect(requests()[0]).toMatchObject({ resolution: "denied" });
    expect(requests()[0].resolved_at).toBeTruthy();
    expect(await status(NEW)).toBe("denied");
    expect(await who(OLD)).not.toBeNull();
  });
});

describe.each([
  ["confirmRejoin", confirmRejoin],
  ["denyRejoin", denyRejoin],
])("%s authorization", (_name, decide) => {
  it.each([
    ["a signed-out caller", null, "signed_out"],
    ["a host who does not own the game", "00000000-0000-4000-8000-00000000000b", "not_found"],
  ])("rejects %s", async (_who, host, reason) => {
    await ask(NEW);
    expect(await decide(requests()[0].id, asHost(host))).toEqual({ ok: false, reason });
    expect(requests()[0].resolution).toBe("pending");
    expect(tables.session_players[0].device_token_hash).toBe(hashDeviceToken(OLD));
  });

  it("rejects an unknown id and an ended session", async () => {
    await ask(NEW);
    expect(await decide("nope", asHost())).toEqual({ ok: false, reason: "not_found" });
    tables.live_sessions[0].ended_at = "2026-12-13T00:00:00Z";
    expect(await decide(requests()[0].id, asHost())).toEqual({ ok: false, reason: "ended" });
  });
});

describe("confirming from the control panel", () => {
  it("moves the player to the new phone and clears the request", async () => {
    await ask(NEW);
    vi.mocked(getSignedInHost).mockResolvedValue({ id: HOST, email: null });
    vi.mocked(createClient).mockResolvedValue(db as Awaited<ReturnType<typeof createClient>>);

    const listed = await listPendingRejoins(SESSION);
    if (!listed.ok) throw new Error(listed.reason);
    expect(listed.requests).toEqual([{ id: requests()[0].id, name: "Sam" }]);
    expect(await decideRejoin(listed.requests[0].id, true)).toBe("done");

    expect(await who(NEW)).toMatchObject({ playerId: PLAYER });
    expect(await who(OLD)).toBeNull();
    expect(await listPendingRejoins(SESSION)).toEqual({ ok: true, requests: [] });
  });
});
