import { beforeEach, describe, expect, it, vi } from "vitest";
import { joinGame } from "@/app/join/[code]/actions";
import { createInitialState, reduceGame, type GameEvent, type GameState } from "@/lib/game/engine";
import { normalizeJoinCode } from "@/lib/game/join-code";
import { joinSession, lookupJoinableSession } from "@/lib/game/join-game";
import {
  clientKey,
  createJoinThrottle,
  MAX_WRONG_CODES,
  WRONG_CODE_WINDOW_MS,
} from "@/lib/game/join-throttle";
import { hashDeviceToken } from "@/lib/game/player-events";
import { playerCookieName, playerCookieOptions, resolveSessionPlayer } from "@/lib/game/player-session";
import type { SessionRepo, StoredSession } from "@/lib/game/store";
import { isHostRoute } from "@/lib/auth/redirect";
import { actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));
const cookieSet = vi.fn();
const cookieStore = vi.hoisted(() => ({
  get: (() => undefined) as (name: string) => { value: string } | undefined,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => cookieStore.get(name), set: cookieSet }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
const admin = vi.hoisted(() => ({ client: undefined as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin.client }));
vi.mock("@/lib/game/public-view", () => ({ publishSession: vi.fn() }));

const SESSION = "00000000-0000-4000-8000-000000000001";
const PLAYER = "00000000-0000-4000-8000-000000000002";
const TOKEN = "a-device-token-of-some-length";
const CODE = "ABC23";

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => {
    const result = reduceGame(current, event);
    if (!result.ok) throw new Error(result.error.message);
    return result.state;
  }, state);
}

function lobby(): GameState {
  const categories = ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
    id: `cat-${position}`, game_id: "game-1", round: 1 as const, position, title: "Category",
    created_at: "", updated_at: "",
  }));
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`, category_id: category.id, row, value: 100, clue_text: "clue",
      answer: "secret answer", is_double_eureka: false, image_path: null, video_path: null, created_at: "", updated_at: "",
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: false },
    categories,
    clues,
    finalRound: null,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

function memoryRepo(state: GameState) {
  const session: StoredSession = {
    id: SESSION, gameId: "game-1", status: "lobby", state, version: 0, startedAt: null,
  };
  const repo = {
    session,
    load: async () => ({ ...repo.session }),
    save: async (...[, expected, patch]: Parameters<SessionRepo["save"]>) => {
      if (repo.session.version !== expected) return false;
      repo.session = { ...repo.session, ...patch };
      return true;
    },
  };
  return repo;
}

/** A database holding one session with the given state and, optionally, one known device. */
function database(state: GameState | null, known?: { id: string; display_name: string }) {
  return fakeClient((query: Query) => {
    if (query.table === "live_sessions") {
      return { data: state ? { id: SESSION, game_id: "game-1", state } : null };
    }
    if (query.table === "games") return { data: { name: "Party" } };
    if (query.op === "insert") return { data: { id: PLAYER } };
    if (query.op === "select") return { data: known ?? null };
    return {};
  });
}

function setup(state: GameState | null = lobby(), known?: { id: string; display_name: string }) {
  const { client, queries } = database(state, known);
  const repo = memoryRepo(state ?? lobby());
  const publish = vi.fn(async () => {});
  const deps = {
    admin: client,
    repo,
    publish,
    throttle: createJoinThrottle(),
    readCookie: () => (known ? TOKEN : undefined),
  };
  return { client, queries, repo, publish, deps };
}

const inserts = (queries: Query[]) => queries.filter((q) => q.op === "insert");
const inserted = (queries: Query[]) =>
  inserts(queries)[0].calls[0][1] as { display_name: string; device_token_hash: string };
const input = (name: unknown, code: unknown = CODE) => ({ code, name, client: "c1" });

beforeEach(() => cookieSet.mockClear());

describe("normalizeJoinCode", () => {
  it("trims and ignores case", () => {
    expect(normalizeJoinCode("  abc23 ")).toBe(CODE);
  });

  it.each([undefined, 12345, "", "ABC2", "ABC234", "ABC10", "AB-23"])("refuses %s", (raw) => {
    expect(normalizeJoinCode(raw)).toBeNull();
  });
});

describe("joinSession", () => {
  it("inserts one player at $0 with only the token hash", async () => {
    const { deps, queries, repo, publish } = setup();
    const result = await joinSession(input("  Sam ", " abc23 "), deps);
    if (!result.ok || !result.token) throw new Error("expected a new player");

    expect(result).toMatchObject({ sessionId: SESSION, code: CODE });
    expect(inserts(queries)).toHaveLength(1);
    expect(inserted(queries)).toEqual({
      session_id: SESSION,
      display_name: "Sam",
      device_token_hash: hashDeviceToken(result.token),
    });
    expect(JSON.stringify(queries)).not.toContain(result.token);
    expect(repo.session.state.players).toEqual([{ id: PLAYER, name: "Sam", score: 0, removed: false }]);
    expect(publish).toHaveBeenCalledWith(SESSION);
  });

  it("joins mid-game", async () => {
    const state = play(
      lobby(),
      { type: "player_joined", playerId: "00000000-0000-4000-8000-0000000000aa", name: "Ada" },
      { type: "show_how_to_play" },
      { type: "begin_round" },
    );
    const { deps, repo } = setup(state);
    expect((await joinSession(input("Sam"), deps)).ok).toBe(true);
    expect(repo.session.state.phase).toBe("board");
  });

  it("reports an unknown code and a finished game", async () => {
    expect(await joinSession(input("Sam"), setup(null).deps)).toEqual({ ok: false, reason: "not_found" });
    const over: GameState = { ...lobby(), phase: "game_over" };
    const { deps, queries } = setup(over);
    expect(await joinSession(input("Sam"), deps)).toEqual({ ok: false, reason: "finished" });
    expect(inserts(queries)).toHaveLength(0);
  });

  it("asks the host about a name in use, ignoring case, without adding a player", async () => {
    const state = play(lobby(), { type: "player_joined", playerId: "p1", name: "Sam" });
    const { deps, queries, publish } = setup(state);
    const result = await joinSession(input(" sAM "), deps);
    expect(result).toMatchObject({ ok: true, token: expect.any(String) });
    expect(inserts(queries).map((q) => q.table)).toEqual(["session_rejoin_requests"]);
    expect(publish).not.toHaveBeenCalled();
  });

  it("returns taken when the same name wins the race, and removes its own row", async () => {
    const { deps, queries, repo } = setup();
    // Someone else joins between the lookup and the save.
    repo.session = {
      ...repo.session,
      state: play(lobby(), { type: "player_joined", playerId: "p1", name: "Sam" }),
    };
    expect(await joinSession(input("Sam"), deps)).toEqual({ ok: false, reason: "taken" });
    expect(queries.filter((q) => q.table === "session_players" && q.op === "update")).toHaveLength(1);
    expect(repo.session.state.players).toHaveLength(1);
  });

  it("frees the name of a removed player", () => {
    const state = play(
      lobby(),
      { type: "player_joined", playerId: "p1", name: "Sam" },
      { type: "player_removed", playerId: "p1" },
      { type: "player_joined", playerId: "p2", name: "Sam" },
    );
    expect(state.players.filter((p) => !p.removed)).toHaveLength(1);
  });

  it.each([
    ["   ", "invalid_name"],
    [null, "invalid_name"],
    ["x".repeat(41), "name_too_long"],
  ])("checks the name on the server: %s", async (name, reason) => {
    const { deps, queries } = setup();
    expect(await joinSession(input(name), deps)).toEqual({ ok: false, reason });
    expect(inserts(queries)).toHaveLength(0);
  });

  it("asks to try again when the game keeps changing under the join", async () => {
    const { deps, queries, repo } = setup();
    repo.save = async () => false;
    expect(await joinSession(input("Sam"), deps)).toEqual({ ok: false, reason: "busy" });
    expect(queries.filter((q) => q.table === "session_players" && q.op === "update")).toHaveLength(1);
  });

  it.each([
    ["the session ends", { status: "ended" as const }],
    ["the game is over", { state: { ...lobby(), phase: "game_over" as const } }],
  ])("reports finished when %s between the lookup and the save", async (_when, change) => {
    const { deps, repo, publish } = setup();
    repo.session = { ...repo.session, ...change };
    expect(await joinSession(input("Sam"), deps)).toEqual({ ok: false, reason: "finished" });
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not add a second player for a device that already joined", async () => {
    const { deps, queries } = setup(lobby(), { id: PLAYER, display_name: "Sam" });
    expect(await joinSession(input("Other"), deps)).toEqual({
      ok: true, sessionId: SESSION, code: CODE, token: null,
    });
    expect(inserts(queries)).toHaveLength(0);
  });
});

describe("join code throttle", () => {
  it("refuses every code after too many wrong ones, until the window ends", async () => {
    let time = 1000;
    const throttle = createJoinThrottle(() => time);
    const wrong = database(null).client;
    for (let i = 0; i < MAX_WRONG_CODES; i++) {
      expect(await lookupJoinableSession(CODE, "c1", { admin: wrong, throttle })).toEqual({
        ok: false, reason: "not_found",
      });
    }
    const right = database(lobby());
    expect(await lookupJoinableSession(CODE, "c1", { admin: right.client, throttle })).toEqual({
      ok: false, reason: "throttled",
    });
    expect(right.queries).toHaveLength(0);
    expect((await lookupJoinableSession(CODE, "c2", { admin: right.client, throttle })).ok).toBe(true);

    time += WRONG_CODE_WINDOW_MS;
    expect((await lookupJoinableSession(CODE, "c1", { admin: right.client, throttle })).ok).toBe(true);
  });

  it("does not count right codes", async () => {
    const throttle = createJoinThrottle();
    const admin = database(lobby()).client;
    for (let i = 0; i < MAX_WRONG_CODES * 2; i++) {
      expect((await lookupJoinableSession(CODE, "c1", { admin, throttle })).ok).toBe(true);
    }
  });

  it("counts attempts that are still running", () => {
    const throttle = createJoinThrottle();
    for (let i = 0; i < MAX_WRONG_CODES; i++) expect(throttle.take("c1")).toBe(true);
    expect(throttle.take("c1")).toBe(false);
  });

  it("keys on the first forwarded address", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientKey(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});

describe("resolveSessionPlayer", () => {
  it("looks up the cookie's hash among this session's players who were not removed", async () => {
    const { client, queries } = setup(lobby(), { id: PLAYER, display_name: "Sam" });
    const readCookie = vi.fn(() => TOKEN);
    expect(await resolveSessionPlayer(SESSION, { admin: client, readCookie })).toEqual({
      sessionId: SESSION, playerId: PLAYER, name: "Sam", token: TOKEN,
    });
    expect(readCookie).toHaveBeenCalledWith(playerCookieName(SESSION));
    expect(queries[0].calls).toEqual(
      expect.arrayContaining([
        ["eq", "session_id", SESSION],
        ["eq", "device_token_hash", hashDeviceToken(TOKEN)],
        ["is", "removed_at", null],
      ]),
    );
  });

  it("is null without a usable cookie or a matching player", async () => {
    const { client, queries } = setup();
    for (const token of [undefined, "short", "x".repeat(201)]) {
      expect(await resolveSessionPlayer(SESSION, { admin: client, readCookie: () => token })).toBeNull();
    }
    expect(queries).toHaveLength(0);
    expect(await resolveSessionPlayer(SESSION, { admin: client, readCookie: () => TOKEN })).toBeNull();
    expect(await resolveSessionPlayer("nope", { admin: client, readCookie: () => TOKEN })).toBeNull();
  });
});

describe("joinGame action", () => {
  const form = (name: string) => {
    const data = new FormData();
    data.set("code", CODE);
    data.set("name", name);
    return data;
  };

  it("sets a locked-down cookie for this session and shows the waiting room", async () => {
    // The action uses the real session store, so this fake answers its reads and writes too.
    const state = lobby();
    admin.client = fakeClient((query) => {
      if (query.table === "live_sessions") {
        if (query.op === "update") return { data: [{ id: SESSION }] };
        return { data: { id: SESSION, game_id: "game-1", status: "lobby", state, version: 0 } };
      }
      return query.op === "insert" ? { data: { id: PLAYER } } : { data: null };
    }).client;

    await expect(joinGame({ error: null }, form("Sam"))).rejects.toThrow(`redirect:/join/${CODE}`);
    const [name, token, options] = cookieSet.mock.calls[0];
    expect(name).toBe(playerCookieName(SESSION));
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(options).toEqual(playerCookieOptions());
  });

  it("sets no new cookie for a phone that already joined", async () => {
    admin.client = database(lobby(), { id: PLAYER, display_name: "Sam" }).client;
    const stored = vi.spyOn(cookieStore, "get").mockReturnValue({ value: TOKEN });
    await expect(joinGame({ error: null }, form("Sam"))).rejects.toThrow(`redirect:/join/${CODE}`);
    expect(cookieSet).not.toHaveBeenCalled();
    stored.mockRestore();
  });

  it("returns the error and sets no cookie", async () => {
    admin.client = database(null).client;
    expect(await joinGame({ error: null }, form("Sam"))).toEqual({ error: "not_found" });
    expect(cookieSet).not.toHaveBeenCalled();
  });
});

describe("/join is public", () => {
  it.each(["/join", "/join/ABC23"])("%s is not a host route", (path) => {
    expect(isHostRoute(path)).toBe(false);
  });
});

describe("against the real schema", () => {
  it("stores the hash, never the raw token, at $0 as the server role", async () => {
    const { deps, queries } = setup();
    const result = await joinSession(input("Sam"), deps);
    if (!result.ok || !result.token) throw new Error("expected a new player");

    const db = await createTestDb();
    const host = "00000000-0000-4000-8000-00000000000a";
    await approveEmail(db, "a@example.com");
    await createUser(db, host, "a@example.com");
    await actAsOwner(db);
    const game = await db.query<{ id: string }>(
      "insert into games (host_id, name, scheduled_date) values ($1, 'Party', '2026-12-28') returning id",
      [host],
    );
    const session = await db.query<{ id: string }>(
      "insert into live_sessions (game_id, join_code) values ($1, $2) returning id",
      [game.rows[0].id, CODE],
    );
    await db.exec("set role service_role");
    const row = inserted(queries);
    await db.query(
      "insert into session_players (session_id, display_name, device_token_hash) values ($1, $2, $3)",
      [session.rows[0].id, row.display_name, row.device_token_hash],
    );
    const stored = await db.query<{ score: number; device_token_hash: string }>("select * from session_players");
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0]).toMatchObject({ score: 0, device_token_hash: hashDeviceToken(result.token) });
    expect(JSON.stringify(stored.rows[0])).not.toContain(result.token);
  }, 60_000);
});

describe("a finished game", () => {
  it("names its session, so a phone that played can still load its results", async () => {
    const over: GameState = { ...lobby(), phase: "game_over" };
    const admin = database(over).client;
    expect(await lookupJoinableSession(CODE, "c-over", { admin })).toEqual({
      ok: false,
      reason: "finished",
      finishedSessionId: SESSION,
    });
  });
});
