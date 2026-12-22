import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/navigation", () => ({ redirect }));

const { createGameAction } = await import("@/app/games/new/actions");

const REQUEST_ID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";
const idle = { status: "idle" } as const;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const valid = { name: "Test Night", date: "2026-12-28", rounds: "2", finalRound: "on", requestId: REQUEST_ID };

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInHost.mockResolvedValue({ id: "host-1", email: null });
  rpc.mockResolvedValue({ data: "game-1", error: null });
});

describe("createGameAction", () => {
  it("refuses a signed-out visitor before touching the database", async () => {
    getSignedInHost.mockResolvedValue(null);
    await expect(createGameAction(idle, form(valid))).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns inline errors and saves nothing for invalid input", async () => {
    const state = await createGameAction(idle, form({ ...valid, name: " ", rounds: "3" }));
    expect(state).toMatchObject({ status: "invalid", errors: { name: expect.any(String), rounds: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates the game and redirects to its board editor", async () => {
    await expect(createGameAction(idle, form(valid))).rejects.toThrow("NEXT_REDIRECT /games/game-1/edit");
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("never passes a client-supplied owner to the database", async () => {
    await expect(createGameAction(idle, form({ ...valid, host_id: "attacker", p_host_id: "attacker" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(JSON.stringify(rpc.mock.calls[0][1])).not.toContain("attacker");
  });

  it("shows a form error and keeps the values when saving fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const state = await createGameAction(idle, form(valid));
    expect(state).toEqual({
      status: "invalid",
      errors: { form: expect.stringMatching(/Nothing was created/) },
      values: { name: "Test Night", date: "2026-12-28", rounds: "2", finalRound: true, pack: "regular", difficulty: "mixed" },
    });
    expect(redirect).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
