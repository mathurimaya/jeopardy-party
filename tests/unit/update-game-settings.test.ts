import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("server-only", () => ({}));

const { updateGameSettings, LIVE_MESSAGE } = await import("@/lib/games/update-settings");

const GAME = "11111111-1111-4111-8111-111111111111";
const input = { name: "Holiday Night", date: "2026-12-24", finalRound: "false" };

type World = { game: unknown; live: unknown; existingFinal: unknown; errors: Partial<Record<string, { code?: string; message: string }>> };
let world: World;

function client() {
  return fakeClient((query: Query) => {
    const key = `${query.table}:${query.op}`;
    const error = world.errors[key];
    if (error) return { error };
    if (key === "games:select") return { data: world.game };
    if (key === "live_sessions:select") return { data: world.live };
    if (key === "game_final_rounds:select") return { data: world.existingFinal };
    if (key === "games:update") return { data: world.game ? [{ id: GAME }] : [] };
    return { data: null };
  });
}

const ops = (queries: Query[]) => queries.map((q) => `${q.table}:${q.op}`);

beforeEach(() => {
  world = { game: { id: GAME, final_round_enabled: false }, live: null, existingFinal: null, errors: {} };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("updateGameSettings", () => {
  it("saves name, date and Final Round off with one update", async () => {
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, GAME, input)).toEqual({ ok: true });
    const update = queries.find((q) => q.op === "update");
    expect(update?.calls[0]).toEqual(["update", { name: "Holiday Night", scheduled_date: "2026-12-24", final_round_enabled: false }]);
    expect(ops(queries)).not.toContain("game_final_rounds:insert");
  });

  it("trims the name", async () => {
    const { client: supabase, queries } = client();
    await updateGameSettings(supabase, GAME, { ...input, name: "  Spaced  " });
    expect(queries.find((q) => q.op === "update")?.calls[0][1]).toMatchObject({ name: "Spaced" });
  });

  it("refuses an invalid name or date without touching the database", async () => {
    for (const bad of [{ name: "   " }, { name: "x".repeat(121) }, { name: 5 }, { date: "" }, { date: "2026-02-30" }, { finalRound: "yes" }]) {
      const { client: supabase, queries } = client();
      const result = await updateGameSettings(supabase, GAME, { ...input, ...bad });
      expect(result).toMatchObject({ ok: false, reason: "invalid" });
      expect(queries).toHaveLength(0);
    }
  });

  it("accepts a name of exactly 120 characters and refuses 121", async () => {
    expect(await updateGameSettings(client().client, GAME, { ...input, name: "x".repeat(120) })).toEqual({ ok: true });
    expect(await updateGameSettings(client().client, GAME, { ...input, name: "x".repeat(121) })).toMatchObject({ field: "name" });
  });

  it("rejects a foreign or malformed game id", async () => {
    world.game = null;
    expect(await updateGameSettings(client().client, GAME, input)).toEqual({ ok: false, reason: "not_found" });
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, "not-a-uuid", input)).toEqual({ ok: false, reason: "not_found" });
    expect(await updateGameSettings(supabase, 42, input)).toEqual({ ok: false, reason: "not_found" });
    expect(queries).toHaveLength(0);
  });

  it("refuses while a session is live, and writes nothing", async () => {
    world.live = { id: "s1", join_code: "ABCD", status: "lobby" };
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, GAME, { ...input, finalRound: "true" })).toEqual({
      ok: false,
      reason: "live",
      message: LIVE_MESSAGE,
    });
    expect(ops(queries).filter((q) => q.endsWith(":update") || q.endsWith(":insert"))).toEqual([]);
  });

  it("adds a Final Round clue before turning the Final Round on, when the game has none", async () => {
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, GAME, { ...input, finalRound: "true" }, () => 0)).toEqual({ ok: true });
    const list = ops(queries);
    expect(list.indexOf("game_final_rounds:insert")).toBeGreaterThan(-1);
    expect(list.indexOf("game_final_rounds:insert")).toBeLessThan(list.indexOf("games:update"));
    const inserted = queries.find((q) => q.op === "insert")?.calls[0][1] as Record<string, string>;
    expect(inserted.game_id).toBe(GAME);
    expect(inserted.category.length).toBeGreaterThan(0);
    expect(inserted.clue_text.length).toBeGreaterThan(0);
    expect(inserted.answer.length).toBeGreaterThan(0);
  });

  it("keeps a stored Final Round clue when turning it back on", async () => {
    world.existingFinal = { id: "f1" };
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, GAME, { ...input, finalRound: "true" })).toEqual({ ok: true });
    expect(ops(queries)).not.toContain("game_final_rounds:insert");
  });

  it("does not insert when the Final Round is already on", async () => {
    world.game = { id: GAME, final_round_enabled: true };
    const { client: supabase, queries } = client();
    await updateGameSettings(supabase, GAME, { ...input, finalRound: "true" });
    expect(ops(queries)).not.toContain("game_final_rounds:select");
  });

  it("carries on when another request added the clue first, and fails on any other insert error", async () => {
    world.errors["game_final_rounds:insert"] = { code: "23505", message: "duplicate" };
    expect(await updateGameSettings(client().client, GAME, { ...input, finalRound: "true" })).toEqual({ ok: true });
    world.errors["game_final_rounds:insert"] = { code: "42501", message: "denied" };
    const { client: supabase, queries } = client();
    expect(await updateGameSettings(supabase, GAME, { ...input, finalRound: "true" })).toEqual({ ok: false, reason: "failed" });
    expect(ops(queries)).not.toContain("games:update");
  });

  it("reports a failed update", async () => {
    world.errors["games:update"] = { message: "boom" };
    expect(await updateGameSettings(client().client, GAME, input)).toEqual({ ok: false, reason: "failed" });
  });
});
