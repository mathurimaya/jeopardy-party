import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";
import { createSeededRandom } from "@/lib/game/generate-board";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
let supabaseForAction: unknown;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => supabaseForAction }));

const { rebuildBoard } = await import("@/lib/games/rebuild-board");
const { rebuildBoardAction } = await import("@/app/games/[gameId]/edit/actions");

const GAME = "11111111-1111-4111-8111-111111111111";
const choices = { rounds: "1", pack: "regular", difficulty: "mixed" };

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
