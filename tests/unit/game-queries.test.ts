import { describe, expect, it } from "vitest";
import { describeFormat, formatLongDate, formatShortDate, formatValue } from "@/lib/games/format";
import { assembleBoard, getGameWithBoard, isGameId, listGames } from "@/lib/games/queries";

const GAME_ID = "5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

type Result = { data: unknown; error: { message: string } | null };

/**
 * A stand-in for the Supabase client: each table returns a canned result,
 * and every call (table, method, arguments) is recorded.
 */
function fakeClient(results: Record<string, Result>) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const result = results[table] ?? { data: null, error: null };
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "is"]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.maybeSingle = () => {
      calls.push({ table, method: "maybeSingle", args: [] });
      return Promise.resolve(result);
    };
    builder.then = (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject);
    return builder;
  };
  return { client: { from } as never, calls };
}

const game = { id: GAME_ID, name: "Test Night", scheduled_date: "2026-12-28", round_count: 2, final_round_enabled: true };

describe("formatShortDate / formatLongDate", () => {
  it.each([
    ["2026-12-28", "Dec 28, 2026"],
    ["2027-01-01", "Jan 1, 2027"],
    ["2026-12-31", "Dec 31, 2026"],
  ])("shows %s as %s, the stored date with no time zone shift", (iso, expected) => {
    expect(formatShortDate(iso)).toBe(expected);
  });

  it("writes the long form with the weekday", () => {
    expect(formatLongDate("2026-12-28")).toBe("Monday, December 28, 2026");
  });
});

describe("describeFormat / formatValue", () => {
  it("names rounds and the Final Round", () => {
    expect(describeFormat(2, true)).toBe("2 rounds + Final Round");
    expect(describeFormat(1, false)).toBe("1 round");
  });

  it("formats clue values as dollars", () => {
    expect(formatValue(200)).toBe("$200");
    expect(formatValue(2000)).toBe("$2,000");
    expect(formatValue(0)).toBe("$0");
    expect(formatValue(-400)).toBe("-$400");
    expect(formatValue(-12000)).toBe("-$12,000");
  });
});

describe("isGameId", () => {
  it("accepts only UUIDs", () => {
    expect(isGameId(GAME_ID)).toBe(true);
    expect(isGameId("not-a-game")).toBe(false);
    expect(isGameId(`${GAME_ID}' or 1=1`)).toBe(false);
    expect(isGameId(`../${GAME_ID}`)).toBe(false);
  });
});

describe("assembleBoard", () => {
  const categories = [
    { id: "c2", round: 1 as const, position: 1 as const, title: "Second" },
    { id: "c1", round: 1 as const, position: 0 as const, title: "First" },
    { id: "c3", round: 2 as const, position: 0 as const, title: "Round two" },
  ];
  const clue = (category_id: string, row: 0 | 1, value: number, dd = false) => ({
    category_id,
    row,
    value,
    clue_text: `${category_id} clue ${row}`,
    answer: `${category_id} answer ${row}`,
    is_double_eureka: dd,
  });
  const clues = [clue("c1", 1, 400), clue("c1", 0, 200, true), clue("c2", 0, 200), clue("c3", 0, 400)];

  it("orders rounds, categories left to right and clues easiest first, keeping Double Eureka! marks", () => {
    const rounds = assembleBoard(2, categories, clues);
    expect(rounds.map((r) => r.round)).toEqual([1, 2]);
    expect(rounds[0].categories.map((c) => c.title)).toEqual(["First", "Second"]);
    expect(rounds[0].categories[0].clues.map((c) => [c.row, c.value, c.is_double_eureka])).toEqual([
      [0, 200, true],
      [1, 400, false],
    ]);
    expect(rounds[1].categories.map((c) => c.title)).toEqual(["Round two"]);
  });

  it("keeps only round 1 for a 1-round game", () => {
    expect(assembleBoard(1, categories, clues).map((r) => r.round)).toEqual([1]);
  });
});

describe("listGames", () => {
  it("returns the games soonest first, through RLS (no host filter needed)", async () => {
    const { client, calls } = fakeClient({ games: { data: [game], error: null } });
    expect(await listGames(client)).toEqual([{ ...game, live: false }]);
    expect(calls.filter((c) => c.method === "order").map((c) => c.args)).toEqual([
      ["scheduled_date", { ascending: true }],
      ["created_at", { ascending: true }],
    ]);
  });

  it("returns an empty list for a host with no games, without querying sessions", async () => {
    const { client, calls } = fakeClient({ games: { data: [], error: null } });
    expect(await listGames(client)).toEqual([]);
    expect(calls.some((c) => c.table === "live_sessions")).toBe(false);
  });

  it("marks a game live when it has a session that has not ended, and only that game", async () => {
    const other = { ...game, id: "6d2f3e4a-5b6c-4d7e-8f90-a1b2c3d4e5f6", name: "Quiet Night" };
    const { client, calls } = fakeClient({
      games: { data: [game, other], error: null },
      live_sessions: { data: [{ game_id: GAME_ID }], error: null },
    });
    const list = await listGames(client);
    expect(list.map((g) => [g.id, g.live])).toEqual([
      [GAME_ID, true],
      [other.id, false],
    ]);
    const sessionCalls = calls.filter((c) => c.table === "live_sessions");
    expect(sessionCalls).toContainEqual({ table: "live_sessions", method: "is", args: ["ended_at", null] });
  });

  it("asks for one sessions query for the whole list and never reads the state column", async () => {
    const { client, calls } = fakeClient({
      games: { data: [game, { ...game, id: "6d2f3e4a-5b6c-4d7e-8f90-a1b2c3d4e5f6" }], error: null },
      live_sessions: { data: [], error: null },
    });
    await listGames(client);
    const selects = calls.filter((c) => c.table === "live_sessions" && c.method === "select");
    expect(selects).toEqual([{ table: "live_sessions", method: "select", args: ["game_id"] }]);
  });

  it("throws when the sessions query fails", async () => {
    const { client } = fakeClient({
      games: { data: [game], error: null },
      live_sessions: { data: null, error: { message: "nope" } },
    });
    await expect(listGames(client)).rejects.toThrow("nope");
  });

  it("throws when the query fails, so the page can show an error", async () => {
    const { client } = fakeClient({ games: { data: null, error: { message: "boom" } } });
    await expect(listGames(client)).rejects.toThrow("boom");
  });
});

describe("getGameWithBoard", () => {
  it("returns null without querying for an id that is not a UUID", async () => {
    const { client, calls } = fakeClient({});
    expect(await getGameWithBoard(client, "../secret")).toBeNull();
    expect(calls).toEqual([]);
  });

  it("returns null when the game is not found (another host's game, under RLS)", async () => {
    const { client, calls } = fakeClient({ games: { data: null, error: null } });
    expect(await getGameWithBoard(client, GAME_ID)).toBeNull();
    expect(calls.some((c) => c.table !== "games")).toBe(false);
  });

  it("loads the board and the Final Round", async () => {
    const { client } = fakeClient({
      games: { data: game, error: null },
      game_categories: { data: [{ id: "c1", round: 1, position: 0, title: "First" }], error: null },
      game_clues: {
        data: [{ category_id: "c1", row: 0, value: 200, clue_text: "Q", answer: "A", is_double_eureka: true }],
        error: null,
      },
      game_final_rounds: { data: { category: "Final", clue_text: "FQ", answer: "FA" }, error: null },
    });
    const result = await getGameWithBoard(client, GAME_ID);
    expect(result?.game).toEqual(game);
    expect(result?.rounds[0].categories[0].clues[0]).toMatchObject({ value: 200, answer: "A", is_double_eureka: true });
    expect(result?.finalRound).toEqual({ category: "Final", clue_text: "FQ", answer: "FA" });
  });

  it("skips the Final Round for a 1-round game with it turned off", async () => {
    const { client, calls } = fakeClient({
      games: { data: { ...game, round_count: 1, final_round_enabled: false }, error: null },
      game_categories: { data: [], error: null },
    });
    const result = await getGameWithBoard(client, GAME_ID);
    expect(result?.finalRound).toBeNull();
    expect(result?.rounds.map((r) => r.round)).toEqual([1]);
    expect(calls.some((c) => c.table === "game_final_rounds")).toBe(false);
  });
});
