import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialState, reduceGame, type GameEvent, type GameState } from "@/lib/game/engine";
import { POST as simulate } from "@/app/api/dev/simulate/route";
import { endSession, runHostEvent } from "@/lib/game/host-events";
import { publishSession } from "@/lib/game/public-view";
import {
  buzz,
  hashDeviceToken,
  submitDoubleEurekaWager,
  submitFinalAnswer,
  submitFinalWager,
} from "@/lib/game/player-events";
import {
  applyEvent,
  claimBuzz,
  supabaseSessionRepo,
  type SessionRepo,
  type StoredSession,
} from "@/lib/game/store";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";
import { fakeClient } from "./fake-supabase";

vi.mock("server-only", () => ({}));
// Only the session-cookie client needs it; nothing here calls it.
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const SESSION = "00000000-0000-4000-8000-000000000001";
const PLAYER = "00000000-0000-4000-8000-000000000002";
const RIVAL = "00000000-0000-4000-8000-000000000003";
const TOKEN = "a-device-token-of-some-length";
const STAMP = "2026-12-12T00:00:00Z";

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => {
    const result = reduceGame(current, event);
    if (!result.ok) throw new Error(result.error.message);
    return result.state;
  }, state);
}

function lobby(): GameState {
  const categories = ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
    id: `cat-${position}`,
    game_id: "game-1",
    round: 1 as const,
    position,
    title: "Category",
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`,
      category_id: category.id,
      row,
      value: 100,
      clue_text: "clue",
      answer: "answer",
      is_double_eureka: false,
      image_path: null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: true },
    categories,
    clues,
    finalRound: { id: "final-1" },
  });
  if (!result.ok) throw new Error(result.error.message);
  return play(
    result.state,
    { type: "player_joined", playerId: PLAYER, name: "Ada" },
    { type: "player_joined", playerId: RIVAL, name: "Bo" },
  );
}

const buzzersOpen = () =>
  play(
    lobby(),
    { type: "show_how_to_play" },
    { type: "begin_round" },
    { type: "select_clue", clueId: "cat-0-0" },
    { type: "open_buzzers" },
  );

function memoryRepo(state: GameState, status: StoredSession["status"] = "in_progress") {
  const session: StoredSession = {
    id: SESSION,
    gameId: "game-1",
    status,
    state,
    version: 5,
    startedAt: null,
  };
  const repo = {
    session,
    saves: 0,
    load: async () => ({ ...repo.session }),
    save: async (...[, expected, patch, phase]: Parameters<SessionRepo["save"]>) => {
      if (repo.session.version !== expected) return false;
      if (phase && repo.session.state.phase !== phase) return false;
      repo.saves++;
      repo.session = { ...repo.session, ...patch };
      return true;
    },
  };
  return repo;
}

const playerClient = (writes: { data?: unknown; error?: unknown } = {}) =>
  fakeClient((query) =>
    query.table === "session_players" && query.op === "select"
      ? { data: { device_token_hash: hashDeviceToken(TOKEN) } }
      : writes,
  );

const credentials = { sessionId: SESSION, playerId: PLAYER, token: TOKEN };

describe("applyEvent", () => {
  it("writes the next version and marks the session started", async () => {
    const repo = memoryRepo(lobby(), "lobby");
    const result = await applyEvent(repo, SESSION, { type: "show_how_to_play" });
    expect(result).toMatchObject({ ok: true, version: 6 });
    expect(repo.session).toMatchObject({ status: "in_progress", version: 6 });
    expect(repo.session.startedAt).not.toBeNull();
  });

  it("reloads and retries after a version conflict", async () => {
    const repo = memoryRepo(lobby(), "lobby");
    const save = repo.save;
    let interfered = false;
    repo.save = async (...args) => {
      if (!interfered) {
        interfered = true;
        repo.session = { ...repo.session, version: 9 };
      }
      return save(...args);
    };
    const result = await applyEvent(repo, SESSION, { type: "show_how_to_play" });
    expect(result).toMatchObject({ ok: true, version: 10 });
  });

  it("gives up cleanly when every write is stale", async () => {
    const repo = memoryRepo(lobby(), "lobby");
    repo.save = async () => false;
    expect(await applyEvent(repo, SESSION, { type: "show_how_to_play" })).toEqual({
      ok: false,
      reason: "conflict",
    });
  });

  it("does nothing on an ended session", async () => {
    const repo = memoryRepo(lobby(), "ended");
    expect(await applyEvent(repo, SESSION, { type: "show_how_to_play" })).toEqual({
      ok: false,
      reason: "ended",
    });
    expect(repo.saves).toBe(0);
  });
});

describe("claimBuzz", () => {
  it("rejects a buzz that arrives just after buzzers close", async () => {
    const repo = memoryRepo(buzzersOpen());
    await applyEvent(repo, SESSION, { type: "close_buzzers" });
    const result = await claimBuzz(repo, SESSION, PLAYER);
    expect(result).toMatchObject({ ok: false, reason: "rejected", code: "buzzers_closed" });
    expect(repo.saves).toBe(1);
  });

  it("ignores repeat buzzes without writing", async () => {
    const repo = memoryRepo(buzzersOpen());
    await claimBuzz(repo, SESSION, PLAYER);
    await claimBuzz(repo, SESSION, PLAYER);
    await claimBuzz(repo, SESSION, PLAYER);
    expect(repo.saves).toBe(1);
  });
});

describe("supabaseSessionRepo", () => {
  it("makes the write conditional on version, not ended and phase", async () => {
    const { client, queries } = fakeClient(() => ({ data: [] }));
    const state = buzzersOpen();
    const patch = { state, version: 6, status: "in_progress" as const, startedAt: null };
    const saved = await supabaseSessionRepo(client).save(SESSION, 5, patch, "buzzers_open");
    expect(saved).toBe(false);
    expect(queries[0].calls).toEqual(
      expect.arrayContaining([
        ["eq", "id", SESSION],
        ["eq", "version", 5],
        ["is", "ended_at", null],
        ["filter", "state->>phase", "eq", "buzzers_open"],
      ]),
    );
  });
});

describe("concurrent buzzes on the database", () => {
  const HOST = "00000000-0000-4000-8000-00000000000a";
  let db: PGlite;
  let sessionId: string;

  beforeAll(async () => {
    db = await createTestDb();
    await approveEmail(db, "host@example.com");
    await createUser(db, HOST, "host@example.com");
    await actAs(db, HOST);
    const game = await db.query<{ id: string }>(
      "insert into games (name, scheduled_date) values ('Party', '2026-12-28') returning id",
    );
    const session = await db.query<{ id: string }>(
      `insert into live_sessions (game_id, join_code, state, status)
       values ($1, 'ABCD', $2, 'in_progress') returning id`,
      [game.rows[0].id, JSON.stringify(buzzersOpen())],
    );
    sessionId = session.rows[0].id;
    await actAsOwner(db);
  }, 30_000);

  /** The same conditions as supabaseSessionRepo, as SQL. */
  const pgRepo = (): SessionRepo => ({
    async load(id) {
      const { rows } = await db.query<{ state: GameState; version: number }>(
        "select state, version from live_sessions where id = $1",
        [id],
      );
      return { id, gameId: "game-1", status: "in_progress", startedAt: null, ...rows[0] };
    },
    async save(id, expected, patch, phase) {
      const { rows } = await db.query(
        `update live_sessions set state = $3, version = $4
         where id = $1 and version = $2 and ended_at is null
           and ($5::text is null or state->>'phase' = $5)
         returning id`,
        [id, expected, JSON.stringify(patch.state), patch.version, phase ?? null],
      );
      return rows.length === 1;
    },
  });

  it("produces exactly one winner", async () => {
    const repo = pgRepo();
    const results = await Promise.all([
      claimBuzz(repo, sessionId, PLAYER),
      claimBuzz(repo, sessionId, RIVAL),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: "rejected", code: "already_buzzed" });
    const after = await repo.load(sessionId);
    expect(after?.version).toBe(1);
    expect(after?.state.buzz?.playerId).toBe(results[0].ok ? PLAYER : RIVAL);
  });
});

describe("host events", () => {
  const publish = vi.fn(async () => {});
  const { client } = fakeClient(() => ({}));
  beforeEach(() => publish.mockClear());

  const wrong = { type: "judge", correct: false };

  it("refuses Start when every player has been removed, without saving", async () => {
    const repo = memoryRepo(
      play(lobby(), { type: "player_removed", playerId: PLAYER }, { type: "player_removed", playerId: RIVAL }),
      "lobby",
    );
    const event = { type: "show_how_to_play" };
    expect(await runHostEvent(client, SESSION, event, 5, { repo, publish })).toMatchObject({
      ok: false,
      reason: "rejected",
      code: "no_eligible_players",
    });
    expect(repo.saves).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it("takes Back to the lobby once, keeping the players", async () => {
    const repo = memoryRepo(play(lobby(), { type: "show_how_to_play" }), "in_progress");
    const players = repo.session.state.players;
    const event = { type: "back_to_lobby" };
    expect(await runHostEvent(client, SESSION, event, 5, { repo, publish })).toEqual({ ok: true, version: 6 });
    expect(repo.session.state).toMatchObject({ phase: "lobby", players });
    expect(repo.session.status).toBe("lobby");
    expect(await runHostEvent(client, SESSION, event, 5, { repo, publish })).toEqual({ ok: false, reason: "stale" });
    expect(publish).toHaveBeenCalledExactlyOnceWith(SESSION);
  });

  it("broadcasts after a change", async () => {
    const repo = memoryRepo(play(buzzersOpen(), { type: "buzz", playerId: PLAYER, at: 1 }));
    expect(await runHostEvent(client, SESSION, wrong, 5, { repo, publish })).toEqual({
      ok: true,
      version: 6,
    });
    expect(publish).toHaveBeenCalledExactlyOnceWith(SESSION);
  });

  it("still broadcasts when marking a removed player fails", async () => {
    const repo = memoryRepo(buzzersOpen());
    const failing = fakeClient(() => ({ error: { message: "down" } })).client;
    const event = { type: "player_removed", playerId: PLAYER };
    await expect(runHostEvent(failing, SESSION, event, 5, { repo, publish })).rejects.toThrow("down");
    expect(publish).toHaveBeenCalledExactlyOnceWith(SESSION);
  });

  it("acts once when a judge button is double-clicked", async () => {
    const repo = memoryRepo(play(buzzersOpen(), { type: "buzz", playerId: PLAYER, at: 1 }));
    await runHostEvent(client, SESSION, wrong, 5, { repo, publish });
    await claimBuzz(repo, SESSION, RIVAL);
    const second = await runHostEvent(client, SESSION, wrong, 5, { repo, publish });
    expect(second).toEqual({ ok: false, reason: "stale" });
    expect(repo.session.state.players.find((p) => p.id === RIVAL)?.score).toBe(0);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a player buzz", { type: "buzz", playerId: PLAYER, at: 1 }],
    ["a join", { type: "player_joined", playerId: "x", name: "x" }],
    ["nothing", null],
  ])("refuses %s", async (_label, event) => {
    const repo = memoryRepo(buzzersOpen());
    expect(await runHostEvent(client, SESSION, event, 5, { repo, publish })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(repo.saves).toBe(0);
  });
});

describe("player events", () => {
  const publish = vi.fn(async () => {});
  beforeEach(() => publish.mockClear());
  afterEach(() => vi.restoreAllMocks());

  // The rival has money, so the Final Round starts even when the player is broke.
  const final = (score: number, ...events: GameEvent[]) =>
    play(
      lobby(),
      { type: "show_how_to_play" },
      { type: "begin_round" },
      { type: "adjust_score", playerId: PLAYER, mode: "set", amount: score },
      { type: "adjust_score", playerId: RIVAL, mode: "set", amount: 100 },
      { type: "advance_round", force: true },
      ...events,
    );
  const wagering = (score: number) => final(score, { type: "open_final_wagers" });
  const answering = (score: number, deadline = Date.now() + 60_000) =>
    final(
      score,
      { type: "open_final_wagers" },
      { type: "lock_final_wagers" },
      { type: "show_final_clue", deadline },
    );

  it("accepts a verified buzz and broadcasts", async () => {
    const repo = memoryRepo(buzzersOpen());
    const { client, queries } = playerClient();
    expect(await buzz(credentials, { admin: client, repo, publish })).toEqual({ ok: true });
    expect(publish).toHaveBeenCalledOnce();
    expect(queries[0].calls).toEqual(
      expect.arrayContaining([
        ["eq", "id", PLAYER],
        ["eq", "session_id", SESSION],
        ["is", "removed_at", null],
      ]),
    );
  });

  it.each([
    ["a wrong token", { token: "some-other-token-entirely" }],
    ["a short token", { token: "short" }],
    ["a bad player id", { playerId: "p1" }],
    ["a bad session id", { sessionId: "1 or 1=1" }],
    ["no token", { token: undefined }],
  ])("refuses %s without writing", async (_label, change) => {
    const repo = memoryRepo(buzzersOpen());
    const { client } = playerClient();
    const result = await buzz({ ...credentials, ...change }, { admin: client, repo, publish });
    expect(result).toEqual({ ok: false, reason: "unknown_player" });
    expect(repo.saves).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it("refuses a player who is not in the session", async () => {
    const repo = memoryRepo(buzzersOpen());
    const { client } = fakeClient(() => ({ data: null }));
    const result = await buzz(credentials, { admin: client, repo, publish });
    expect(result).toEqual({ ok: false, reason: "unknown_player" });
  });

  it("takes a Final Round wager within the score", async () => {
    const repo = memoryRepo(wagering(300));
    const { client, queries } = playerClient();
    const deps = { admin: client, repo, publish };
    for (const wager of [-1, 301, 1.5, "100"]) {
      expect(await submitFinalWager(credentials, wager, deps)).toEqual({
        ok: false,
        reason: "invalid_wager",
      });
    }
    expect(await submitFinalWager(credentials, 300, deps)).toEqual({ ok: true });
    expect(queries.filter((q) => q.op === "insert")).toHaveLength(1);
  });

  it("still takes a wager of 0 after the host lowers a finalist below zero", async () => {
    const repo = memoryRepo(
      final(300, { type: "adjust_score", playerId: PLAYER, mode: "set", amount: -50 }, { type: "open_final_wagers" }),
    );
    const { client } = playerClient();
    const deps = { admin: client, repo, publish };
    expect(await submitFinalWager(credentials, 1, deps)).toMatchObject({ reason: "invalid_wager" });
    expect(await submitFinalWager(credentials, 0, deps)).toEqual({ ok: true });
  });

  it("refuses a second wager", async () => {
    const repo = memoryRepo(wagering(300));
    const { client } = playerClient({ error: { code: "23505", message: "duplicate" } });
    expect(await submitFinalWager(credentials, 1, { admin: client, repo, publish })).toEqual({
      ok: false,
      reason: "already_submitted",
    });
  });

  it("refuses Final Round events in the wrong phase or with no money", async () => {
    const { client } = playerClient();
    const early = { admin: client, repo: memoryRepo(buzzersOpen()), publish };
    expect(await submitFinalAnswer(credentials, "x", early)).toMatchObject({ reason: "wrong_phase" });
    const broke = { admin: client, repo: memoryRepo(wagering(0)), publish };
    expect(await submitFinalWager(credentials, 0, broke)).toMatchObject({ reason: "not_eligible" });
    // The category is showing, but wagers are not open yet.
    const shown = { admin: client, repo: memoryRepo(final(300)), publish };
    expect(await submitFinalWager(credentials, 1, shown)).toMatchObject({ reason: "wrong_phase" });
  });

  it("refuses a Final Round answer after the deadline", async () => {
    const { client, queries } = playerClient();
    const late = { admin: client, repo: memoryRepo(answering(300, Date.now() - 1)), publish };
    expect(await submitFinalAnswer(credentials, "Nile", late)).toEqual({
      ok: false,
      reason: "deadline_passed",
    });
    expect(queries.filter((q) => q.op === "update")).toHaveLength(0);
  });

  it("saves an answer once, after a wager", async () => {
    const repo = memoryRepo(answering(300));
    const saved = playerClient({ data: [{ id: "entry" }] });
    const deps = { admin: saved.client, repo, publish };
    expect(await submitFinalAnswer(credentials, "x".repeat(201), deps)).toMatchObject({
      reason: "invalid_answer",
    });
    expect(await submitFinalAnswer(credentials, " Nile ", deps)).toEqual({ ok: true });
    const none = playerClient({ data: [] });
    expect(await submitFinalAnswer(credentials, "Nile", { ...deps, admin: none.client })).toMatchObject({
      ok: false,
    });
    expect(publish).toHaveBeenCalledOnce();
  });
});

describe("publishSession", () => {
  it("broadcasts the answer-free view on the session's channel", async () => {
    const row = { id: SESSION, game_id: "g", status: "in_progress", state: buzzersOpen(), version: 5 };
    const { client } = fakeClient(() => ({ data: row }));
    const httpSend = vi.fn<(event: string, payload: unknown) => Promise<{ success: boolean }>>(async () => ({
      success: true,
    }));
    const channel = vi.fn(() => ({ httpSend }));
    const removeChannel = vi.fn(async () => "ok");
    Object.assign(client, { channel, removeChannel });

    await publishSession(SESSION, client);

    expect(channel).toHaveBeenCalledWith(`session:${SESSION}`);
    expect(httpSend).toHaveBeenCalledWith("view", expect.objectContaining({ version: 5 }));
    expect(JSON.stringify(httpSend.mock.calls[0][1])).not.toContain("answer");
    expect(removeChannel).toHaveBeenCalledOnce();
  });
});

describe("dev simulation route", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("answers 404 in production before reading anything", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new Request("http://localhost/api/dev/simulate", { method: "POST" });
    const read = vi.spyOn(request, "json");
    expect((await simulate(request)).status).toBe(404);
    expect(read).not.toHaveBeenCalled();
  });
});

describe("a Double Eureka! clue", () => {
  const TOP = 100;
  const eurekaBoard = (): GameState => {
    const state = play(lobby(), { type: "show_how_to_play" }, { type: "begin_round" });
    return {
      ...state,
      clues: state.clues.map((c) => (c.id === "cat-0-0" ? { ...c, isDoubleEureka: true } : c)),
    };
  };

  function setup(state: GameState = eurekaBoard()) {
    const repo = memoryRepo(state);
    const publish = vi.fn(async () => {});
    const { client } = playerClient();
    const host = (event: GameEvent) =>
      runHostEvent(client, SESSION, event, repo.session.version, { repo, publish });
    const wager = (amount: unknown, playerId = PLAYER) =>
      submitDoubleEurekaWager({ ...credentials, playerId }, amount, { admin: client, repo, publish });
    const score = (id = PLAYER) => repo.session.state.players.find((p) => p.id === id)?.score;
    return { repo, publish, host, wager, score };
  }

  it("runs select, name the picker, wager and judge", async () => {
    const { repo, publish, host, wager, score } = setup();
    expect(await host({ type: "select_clue", clueId: "cat-0-0" })).toMatchObject({ ok: true });
    expect(await wager(50)).toEqual({ ok: false, reason: "rejected", code: "no_picker" });
    expect(await host({ type: "choose_picker", playerId: PLAYER })).toMatchObject({ ok: true });
    expect(await wager(50, RIVAL)).toEqual({ ok: false, reason: "rejected", code: "not_picker" });
    publish.mockClear();
    expect(await wager(70)).toEqual({ ok: true });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(repo.session.state.phase).toBe("double_eureka_clue");
    // Locked in: it cannot be changed.
    expect(await wager(0)).toEqual({ ok: false, reason: "wrong_phase" });
    expect(await host({ type: "judge", correct: true })).toMatchObject({ ok: true });
    expect(score()).toBe(70);
    expect(score(RIVAL)).toBe(0);
    expect(repo.session.state).toMatchObject({ phase: "board", doubleEureka: null });
  });

  it("refuses a wager over the cap, noting it once for Control", async () => {
    const { repo, publish, host, wager, score } = setup();
    await host({ type: "select_clue", clueId: "cat-0-0" });
    await host({ type: "choose_picker", playerId: PLAYER });
    publish.mockClear();
    for (const amount of [TOP + 1, -1, "50", 1.5]) {
      expect(await wager(amount)).toEqual({ ok: false, reason: "invalid_wager" });
    }
    expect(publish).toHaveBeenCalledTimes(1);
    expect(repo.session.state).toMatchObject({
      phase: "double_eureka_wager",
      doubleEureka: { playerId: PLAYER, wager: null, rejected: true },
    });
    expect(score()).toBe(0);
    expect(await wager(TOP)).toEqual({ ok: true });
    expect(repo.session.state.doubleEureka).toEqual({ playerId: PLAYER, wager: TOP });
  });

  it("lets a player with a negative score wager up to the top value, and lose it", async () => {
    const start = play(eurekaBoard(), {
      type: "adjust_score",
      playerId: PLAYER,
      mode: "set",
      amount: -600,
    });
    const { host, wager, score } = setup(start);
    await host({ type: "select_clue", clueId: "cat-0-0" });
    await host({ type: "choose_picker", playerId: PLAYER });
    expect(await wager(TOP)).toEqual({ ok: true });
    await host({ type: "judge", correct: false });
    expect(score()).toBe(-600 - TOP);
  });

  it("asks for a new picker when the picker is removed while waiting", async () => {
    const { repo, host } = setup();
    await host({ type: "select_clue", clueId: "cat-0-0" });
    await host({ type: "choose_picker", playerId: PLAYER });
    await applyEvent(repo, SESSION, { type: "player_removed", playerId: PLAYER });
    expect(repo.session.state).toMatchObject({
      phase: "double_eureka_wager",
      doubleEureka: { playerId: null, wager: null },
    });
  });

  it("does not let the host enter the wager", async () => {
    const { host } = setup();
    await host({ type: "select_clue", clueId: "cat-0-0" });
    await host({ type: "choose_picker", playerId: PLAYER });
    expect(await host({ type: "wager_double_eureka", playerId: PLAYER, wager: 5 })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await host({ type: "reject_double_eureka_wager", playerId: PLAYER })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("join QR events", () => {
  const publish = vi.fn(async () => {});
  const { client } = fakeClient(() => ({}));
  const board = () => play(lobby(), { type: "show_how_to_play" }, { type: "begin_round" });

  it("lets the host show and hide it", async () => {
    const repo = memoryRepo(board());
    const deps = { repo, publish };
    expect(await runHostEvent(client, SESSION, { type: "show_join_qr" }, 5, deps)).toEqual({ ok: true, version: 6 });
    expect(repo.session.state.showJoinQr).toBe(true);
    expect(await runHostEvent(client, SESSION, { type: "hide_join_qr" }, 6, deps)).toEqual({ ok: true, version: 7 });
    expect(repo.session.state.showJoinQr).toBe(false);
  });

  it("takes it down when the session is ended", async () => {
    const repo = memoryRepo(play(board(), { type: "show_join_qr" }));
    expect(await endSession(client, SESSION, 5, { repo, publish })).toEqual({ ok: true, version: 6 });
    expect(repo.session.state.showJoinQr).toBe(false);
  });
});
