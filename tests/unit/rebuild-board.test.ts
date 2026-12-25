import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";
import { createSeededRandom } from "@/lib/game/generate-board";
import { getStarterBank } from "@/lib/starter-bank/packs";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
let supabaseForAction: unknown;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => supabaseForAction }));
// The AI writer is always mocked: tests never call the real API.
const generateThemedBoard = vi.fn();
vi.mock("@/lib/ai/board-generator", () => ({ generateThemedBoard }));
const take = vi.fn(() => true);
const THROTTLE_MESSAGE = "Please wait about ten minutes before making another.";
vi.mock("@/lib/ai/generation-throttle", () => ({ generationThrottle: { take }, THROTTLE_MESSAGE }));

const { rebuildBoard } = await import("@/lib/games/rebuild-board");
const { rebuildBoardAction } = await import("@/app/games/[gameId]/edit/actions");

const GAME = "11111111-1111-4111-8111-111111111111";
const choices = { rounds: "1", pack: "regular", difficulty: "mixed" };

function themedBank() {
  const clues = Array.from({ length: 5 }, (_, i) => ({ clue: `Clue ${i}`, answer: `Answer ${i}` }));
  return {
    ok: true,
    categories: Array.from({ length: 6 }, (_, i) => ({ title: `Themed ${i}`, difficulty: "medium", clues })),
    finalClues: [{ category: "Final", clue: "Final clue", answer: "Final answer" }],
  };
}

type World = { game: unknown; live: unknown; rpcError: { code?: string; message: string } | null };
let world: World;
let rpcCalls: { fn: string; args: Record<string, unknown> }[];

function client() {
  const { client: base, queries } = fakeClient((query: Query) => {
    const key = `${query.table}:${query.op}`;
    if (key === "games:select") return { data: world.game };
    if (key === "live_sessions:select") return { data: world.live };
    return { data: null };
  });
  const supabase = Object.assign(base, {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return { data: null, error: world.rpcError };
    },
  }) as unknown as SupabaseClient<Database>;
  return { supabase, queries };
}

beforeEach(() => {
  world = { game: { id: GAME }, live: null, rpcError: null };
  rpcCalls = [];
  vi.clearAllMocks();
  take.mockReturnValue(true);
  generateThemedBoard.mockResolvedValue(themedBank());
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("rebuildBoard", () => {
  it("generates a board with a Final Round clue and replaces it through replace_board", async () => {
    const { supabase } = client();
    expect(await rebuildBoard(supabase, GAME, choices, createSeededRandom(1))).toEqual({ ok: true });
    expect(rpcCalls).toHaveLength(1);
    const { fn, args } = rpcCalls[0];
    expect(fn).toBe("replace_board");
    expect(args).toMatchObject({ p_game_id: GAME, p_round_count: 1 });
    const board = args.p_board as { rounds: unknown[]; finalClue: unknown };
    expect(board.rounds).toHaveLength(1);
    expect(board.finalClue).toBeTruthy();
    expect(args.p_board).toMatchObject({
      settings: { pack: choices.pack, themeText: null, difficulty: choices.difficulty, mixClassic: false },
    });
  });

  it("still rebuilds an old Baby shower game from its hidden bank", async () => {
    const { supabase } = client();
    expect(await rebuildBoard(supabase, GAME, { ...choices, pack: "baby-shower" }, createSeededRandom(1))).toEqual({ ok: true });
    const board = rpcCalls[0].args.p_board as { rounds: { categories: { title: string }[] }[] };
    const titles = new Set(getStarterBank("baby-shower").categories.map((c) => c.title));
    for (const category of board.rounds[0].categories) expect(titles.has(category.title)).toBe(true);
  });

  it("builds the categories from the new difficulty", async () => {
    const { supabase } = client();
    await rebuildBoard(supabase, GAME, { rounds: "1", pack: "regular", difficulty: "hard" }, createSeededRandom(1));
    const board = rpcCalls[0].args.p_board as { rounds: { categories: { title: string }[] }[] };
    const bank = getStarterBank("regular").categories;
    const levels = board.rounds[0].categories.map((c) => bank.find((b) => b.title === c.title)?.difficulty);
    const hard = Math.min(6, bank.filter((b) => b.difficulty === "hard").length);
    expect(hard).toBeGreaterThan(0);
    expect(levels.filter((level) => level === "hard")).toHaveLength(hard);
  });

  it("deletes the game's stored clue pictures after a successful rebuild, and not after a failed one", async () => {
    const removed: string[][] = [];
    const storage = {
      from: () => ({
        list: async () => ({ data: removed.length ? [] : [{ id: "o1", name: "a.png" }], error: null }),
        remove: async (paths: string[]) => (removed.push(paths), { data: [], error: null }),
      }),
    };
    const { supabase } = client();
    expect(await rebuildBoard(Object.assign(supabase, { storage }), GAME, choices, createSeededRandom(1))).toEqual({ ok: true });
    expect(removed).toEqual([[`${GAME}/a.png`]]);

    removed.length = 0;
    world.rpcError = { message: "boom" };
    expect(await rebuildBoard(Object.assign(client().supabase, { storage }), GAME, choices)).toMatchObject({ ok: false });
    expect(removed).toEqual([]);
  });

  it.each([
    [{ pack: "nope" }, "pack"],
    [{ difficulty: "impossible" }, "difficulty"],
    [{ rounds: "3" }, "rounds"],
    [{ rounds: null }, "rounds"],
    [{ pack: undefined }, "pack"],
  ])("rejects unknown choices %j without touching the database", async (bad, field) => {
    const { supabase, queries } = client();
    expect(await rebuildBoard(supabase, GAME, { ...choices, ...bad })).toMatchObject({ ok: false, reason: "invalid", field });
    expect(queries).toHaveLength(0);
    expect(rpcCalls).toHaveLength(0);
  });

  it("refuses while a session is live, without calling replace_board", async () => {
    world.live = { id: "s1", join_code: "ABCD", status: "lobby" };
    const { supabase } = client();
    expect(await rebuildBoard(supabase, GAME, choices)).toMatchObject({ ok: false, reason: "live" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("reports another host's or a malformed game as not found", async () => {
    world.game = null;
    expect(await rebuildBoard(client().supabase, GAME, choices)).toEqual({ ok: false, reason: "not_found" });
    expect(await rebuildBoard(client().supabase, "nope", choices)).toEqual({ ok: false, reason: "not_found" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("maps the function's live and not-found errors, and fails closed on others", async () => {
    world.rpcError = { code: "55006", message: "live" };
    expect(await rebuildBoard(client().supabase, GAME, choices)).toMatchObject({ ok: false, reason: "live" });
    world.rpcError = { code: "P0002", message: "gone" };
    expect(await rebuildBoard(client().supabase, GAME, choices)).toEqual({ ok: false, reason: "not_found" });
    world.rpcError = { code: "XX000", message: "boom" };
    expect(await rebuildBoard(client().supabase, GAME, choices)).toEqual({ ok: false, reason: "failed" });
  });
});

describe("rebuildBoardAction", () => {
  const idle = { status: "idle" } as const;
  const form = () => {
    const data = new FormData();
    data.set("gameId", GAME);
    for (const [k, v] of Object.entries(choices)) data.set(k, v);
    return data;
  };

  beforeEach(() => {
    getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
    supabaseForAction = client().supabase;
  });

  it("refuses a signed-out visitor before touching the game", async () => {
    getSignedInHost.mockResolvedValue(null);
    expect(await rebuildBoardAction(idle, form())).toEqual({ status: "signed_out" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("saves, ignores a forged host field, and refreshes the game pages and My Games", async () => {
    const data = form();
    data.set("host_id", "someone-else");
    expect(await rebuildBoardAction(idle, data)).toEqual({ status: "saved" });
    expect(JSON.stringify(rpcCalls[0].args)).not.toContain("someone-else");
    expect(revalidatePath).toHaveBeenCalledWith("/games/[gameId]", "page");
    expect(revalidatePath).toHaveBeenCalledWith("/games");
  });

  it("rejects unknown pack or difficulty", async () => {
    const data = form();
    data.set("pack", "bogus");
    expect(await rebuildBoardAction(idle, data)).toMatchObject({ status: "error", reason: "invalid", field: "pack" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("refuses while a session is live", async () => {
    world.live = { id: "s1", join_code: "ABCD", status: "in_progress" };
    supabaseForAction = client().supabase;
    expect(await rebuildBoardAction(idle, form())).toMatchObject({ status: "error", reason: "live" });
    expect(rpcCalls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalledWith("/games");
  });
});

describe("rebuildBoard with a typed theme", () => {
  const custom = { rounds: "1", pack: "custom", difficulty: "hard", theme: "  Pirates  ", hostId: "host-1" };

  it("writes the board with AI and stores the theme", async () => {
    expect(await rebuildBoard(client().supabase, GAME, custom, createSeededRandom(1))).toEqual({ ok: true });
    expect(generateThemedBoard).toHaveBeenCalledWith("Pirates", 1, true);
    expect(take).toHaveBeenCalledWith("host-1");
    expect(rpcCalls[0].args.p_board).toMatchObject({
      settings: { pack: "custom", themeText: "Pirates", difficulty: "mixed", mixClassic: false },
    });
    expect(JSON.stringify(rpcCalls[0].args.p_board)).toContain("Themed 0");
  });

  it("keeps the old board and its pictures when generation fails", async () => {
    generateThemedBoard.mockResolvedValue({ ok: false, error: "timeout", message: "That took too long." });
    const from = vi.fn();
    const supabase = Object.assign(client().supabase, { storage: { from } });
    expect(await rebuildBoard(supabase, GAME, custom)).toEqual({
      ok: false,
      reason: "ai",
      message: "That took too long. Your board hasn't changed.",
    });
    expect(rpcCalls).toHaveLength(0);
    expect(from).not.toHaveBeenCalled();
  });

  it("refuses with the throttle's friendly message, without an AI call", async () => {
    take.mockReturnValue(false);
    expect(await rebuildBoard(client().supabase, GAME, custom)).toEqual({ ok: false, reason: "ai", message: THROTTLE_MESSAGE });
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(rpcCalls).toHaveLength(0);
  });

  it.each(["", "   ", "x".repeat(201), undefined])("refuses the theme %j before anything is spent", async (theme) => {
    const { supabase, queries } = client();
    expect(await rebuildBoard(supabase, GAME, { ...custom, theme })).toMatchObject({ ok: false, reason: "invalid", field: "theme" });
    expect(queries).toHaveLength(0);
    expect(take).not.toHaveBeenCalled();
    expect(generateThemedBoard).not.toHaveBeenCalled();
  });

  it("does not spend a generation on a live or unknown game, or without a host", async () => {
    world.live = { id: "s1", join_code: "ABCD", status: "lobby" };
    expect(await rebuildBoard(client().supabase, GAME, custom)).toMatchObject({ ok: false, reason: "live" });
    world = { game: null, live: null, rpcError: null };
    expect(await rebuildBoard(client().supabase, GAME, custom)).toEqual({ ok: false, reason: "not_found" });
    world.game = { id: GAME };
    expect(await rebuildBoard(client().supabase, GAME, { ...custom, hostId: undefined })).toEqual({ ok: false, reason: "failed" });
    expect(take).not.toHaveBeenCalled();
    expect(generateThemedBoard).not.toHaveBeenCalled();
  });

  it("generates once for a double submit, and again once the first has finished", async () => {
    let finish!: (value: unknown) => void;
    generateThemedBoard.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const first = rebuildBoard(client().supabase, GAME, custom);
    await vi.waitFor(() => expect(generateThemedBoard).toHaveBeenCalled());
    expect(await rebuildBoard(client().supabase, GAME, custom)).toMatchObject({ ok: false, reason: "ai" });
    expect(generateThemedBoard).toHaveBeenCalledTimes(1);
    expect(take).toHaveBeenCalledTimes(1);
    finish(themedBank());
    expect(await first).toEqual({ ok: true });
    expect(await rebuildBoard(client().supabase, GAME, custom)).toEqual({ ok: true });
  });

  it("shows the reason through the action, keyed by the signed-in host", async () => {
    getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
    supabaseForAction = client().supabase;
    take.mockReturnValue(false);
    const data = new FormData();
    for (const [k, v] of Object.entries({ gameId: GAME, rounds: "1", pack: "custom", difficulty: "mixed", theme: "Pirates", hostId: "someone-else" })) {
      data.set(k, v);
    }
    expect(await rebuildBoardAction({ status: "idle" }, data)).toEqual({ status: "error", reason: "ai", message: THROTTLE_MESSAGE });
    expect(take).toHaveBeenCalledWith("host-1");
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
