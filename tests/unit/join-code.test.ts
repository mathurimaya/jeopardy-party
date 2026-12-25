import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
let client: unknown;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));

const { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH, generateJoinCode, buildJoinUrl, qrSvg, joinInfo } = await import(
  "@/lib/game/join-code"
);
const { launchGame } = await import("@/lib/game/launch-game");
const { launchGameAction } = await import("@/app/games/[gameId]/actions");

const GAME_ID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

type Row = Record<string, unknown>;
type DbError = { code: string; message: string };

const taken = (index: string): DbError => ({
  code: "23505",
  message: `duplicate key value violates unique constraint "${index}"`,
});

/**
 * Just enough of the Supabase query builder for the launch. Like row-level
 * security, a game the host does not own is simply not in the tables.
 */
function fakeDb(tables: Record<string, Row[]>, insertErrors: (DbError | (() => DbError))[] = []) {
  const inserted: Row[] = [];
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    let error: DbError | null = null;
    const query = {
      select: () => query,
      order: () => query,
      limit: () => query,
      eq: (column: string, value: unknown) => ((rows = rows.filter((r) => r[column] === value)), query),
      is: (column: string, value: unknown) => ((rows = rows.filter((r) => r[column] === value)), query),
      in: (column: string, values: unknown[]) => ((rows = rows.filter((r) => values.includes(r[column]))), query),
      insert: (row: Row) => {
        const next = insertErrors.shift();
        if (next) {
          error = typeof next === "function" ? next() : next;
          rows = [];
        } else {
          const stored = { id: `session-${inserted.length + 1}`, ended_at: null, ...row };
          inserted.push(stored);
          (tables[table] ??= []).push(stored);
          rows = [stored];
        }
        return query;
      },
      maybeSingle: async () => ({ data: rows[0] ?? null, error }),
      single: async () => ({ data: rows[0] ?? null, error }),
      then: (resolve: (result: { data: Row[]; error: DbError | null }) => unknown) => resolve({ data: rows, error }),
    };
    return query;
  };
  return { from, inserted, tables };
}

function board(roundCount: 1 | 2, finalRound: boolean): Record<string, Row[]> {
  const categories: Row[] = [];
  const clues: Row[] = [];
  for (let round = 1; round <= roundCount; round++) {
    for (let position = 1; position <= 6; position++) {
      const id = `category-${round}-${position}`;
      categories.push({ id, game_id: GAME_ID, round, position, title: `Topic ${position}` });
      for (let row = 1; row <= 5; row++) {
        clues.push({
          id: `clue-${round}-${position}-${row}`,
          category_id: id,
          row,
          value: row * 200 * round,
          clue_text: "Clue",
          answer: "SECRET-ANSWER",
          is_double_eureka: false,
        });
      }
    }
  }
  return {
    games: [{ id: GAME_ID, round_count: roundCount, final_round_enabled: finalRound }],
    game_categories: categories,
    game_clues: clues,
    game_final_rounds: finalRound ? [{ id: "final-1", game_id: GAME_ID }] : [],
    live_sessions: [],
  };
}

const launch = (db: ReturnType<typeof fakeDb>, gameId = GAME_ID, makeCode?: () => string) =>
  launchGame(db as never, gameId, makeCode);

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("join codes", () => {
  it("use only the unambiguous alphabet, at a fixed short length", () => {
    expect(JOIN_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    const format = new RegExp(`^[${JOIN_CODE_ALPHABET}]{${JOIN_CODE_LENGTH}}$`);
    const codes = Array.from({ length: 500 }, generateJoinCode);
    for (const code of codes) expect(code).toMatch(format);
    expect(new Set(codes).size).toBeGreaterThan(490);
  });

  it("builds the join URL from the site URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://eureka.example/");
    expect(buildJoinUrl("ABCDE")).toBe("https://eureka.example/join?code=ABCDE");
  });

  it("draws an SVG QR code that depends on the whole URL", () => {
    const svg = qrSvg("https://eureka.example/join?code=ABCDE");
    expect(svg).toMatch(/^<svg[\s\S]*<\/svg>$/);
    expect(svg).not.toBe(qrSvg("https://eureka.example/join?code=ABCDF"));
  });
});

describe("joinInfo", () => {
  it("links to buildJoinUrl and draws the QR of that same link", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://eureka.example/");
    const url = buildJoinUrl("ABCDE");
    expect(joinInfo("ABCDE")).toEqual({ url, code: "ABCDE", qr: qrSvg(url) });
  });
});

describe("launchGame", () => {
  it("creates a lobby session holding the engine's initial state", async () => {
    const db = fakeDb(board(2, true));
    await expect(launch(db)).resolves.toEqual({ ok: true, sessionId: "session-1", reused: false });
    expect(db.inserted[0]).toMatchObject({ game_id: GAME_ID, state: { gameId: GAME_ID, phase: "lobby" } });
  });

  it.each([true, false])("tells the engine whether there is a Final Round clue (%s)", async (on) => {
    const db = fakeDb(board(1, on));
    await launch(db);
    expect(db.inserted[0]).toMatchObject({ state: { hasFinalClue: on } });
  });

  it("reuses the active session when launched twice", async () => {
    const db = fakeDb(board(2, true));
    await launch(db);
    await expect(launch(db)).resolves.toEqual({ ok: true, sessionId: "session-1", reused: true });
    expect(db.inserted).toHaveLength(1);
  });

  it("starts a new session once the old one has ended", async () => {
    const db = fakeDb(board(1, false));
    await launch(db);
    db.inserted[0].ended_at = "2026-12-12T20:00:00Z";
    await expect(launch(db)).resolves.toMatchObject({ sessionId: "session-2", reused: false });
  });

  it("retries with a new code when the code is taken", async () => {
    const db = fakeDb(board(2, true), [taken("live_sessions_active_join_code_key")]);
    const codes = ["AAAAA", "BBBBB"];
    await expect(launch(db, GAME_ID, () => codes.shift()!)).resolves.toMatchObject({ ok: true });
    expect(db.inserted.map((row) => row.join_code)).toEqual(["BBBBB"]);
  });

  it("gives up after a bounded number of taken codes", async () => {
    const db = fakeDb(board(1, false), Array(20).fill(taken("live_sessions_active_join_code_key")));
    const makeCode = vi.fn(() => "AAAAA");
    await expect(launch(db, GAME_ID, makeCode)).resolves.toEqual({ ok: false, reason: "no_join_code" });
    expect(makeCode).toHaveBeenCalledTimes(5);
  });

  it("uses the other session when two launches arrive together", async () => {
    const tables = board(1, false);
    const db = fakeDb(tables, [
      () => {
        tables.live_sessions.push({ id: "session-other", game_id: GAME_ID, ended_at: null });
        return taken("live_sessions_one_active_per_game_key");
      },
    ]);
    await expect(launch(db)).resolves.toEqual({ ok: true, sessionId: "session-other", reused: true });
  });

  it("throws on any other database error", async () => {
    const db = fakeDb(board(1, false), [{ code: "42501", message: "row-level security" }]);
    await expect(launch(db)).rejects.toThrow("row-level security");
  });

  it("launches a one-round game with the Final Round off", async () => {
    const db = fakeDb(board(1, false));
    await expect(launch(db)).resolves.toMatchObject({ ok: true });
    expect(db.inserted[0]).toMatchObject({ state: { roundCount: 1, finalRoundEnabled: false } });
  });

  it("refuses when the Final Round is on but its row is missing", async () => {
    const db = fakeDb({ ...board(2, true), game_final_rounds: [] });
    await expect(launch(db)).resolves.toEqual({ ok: false, reason: "no_final_round" });
    expect(db.inserted).toHaveLength(0);
  });

  it("launches with no Final Round to play when its clue is blank", async () => {
    const blank = [{ id: "final-1", game_id: GAME_ID, clue_text: "  " }];
    const db = fakeDb({ ...board(2, true), game_final_rounds: blank });
    await expect(launch(db)).resolves.toMatchObject({ ok: true });
    expect((db.inserted[0].state as { hasFinalClue: boolean }).hasFinalClue).toBe(false);
  });

  it("refuses an incomplete board", async () => {
    const tables = board(1, false);
    tables.game_clues.pop();
    await expect(launch(fakeDb(tables))).resolves.toEqual({ ok: false, reason: "invalid_board" });
  });

  it("does not launch a game the host cannot see", async () => {
    const db = fakeDb({ ...board(1, false), games: [] });
    await expect(launch(db)).resolves.toEqual({ ok: false, reason: "not_found" });
    expect(db.inserted).toHaveLength(0);
  });

  it("rejects an id that is not a UUID without querying", async () => {
    const from = vi.fn();
    await expect(launchGame({ from } as never, "1 or 1=1")).resolves.toEqual({ ok: false, reason: "not_found" });
    expect(from).not.toHaveBeenCalled();
  });
});

describe("launchGameAction", () => {
  it("returns the session id and none of the game state", async () => {
    client = fakeDb(board(2, true));
    const state = await launchGameAction(GAME_ID);
    expect(state).toEqual({ status: "launched", sessionId: "session-1" });
  });

  it("refuses a signed-out visitor before touching the database", async () => {
    getSignedInHost.mockResolvedValue(null);
    const from = vi.fn();
    client = { from };
    await expect(launchGameAction(GAME_ID)).resolves.toEqual({ status: "signed_out" });
    expect(from).not.toHaveBeenCalled();
  });

  it("fails for someone else's game", async () => {
    client = fakeDb({ ...board(1, false), games: [] });
    await expect(launchGameAction(GAME_ID)).resolves.toMatchObject({ status: "error" });
  });

  it("rejects a non-string argument", async () => {
    await expect(launchGameAction({ id: GAME_ID })).resolves.toMatchObject({ status: "error" });
  });

  it("hides database error details from the browser", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    client = fakeDb(board(1, false), [{ code: "XX000", message: "internal detail" }]);
    const state = await launchGameAction(GAME_ID);
    expect(state.status).toBe("error");
    expect(JSON.stringify(state)).not.toContain("internal detail");
    spy.mockRestore();
  });
});
