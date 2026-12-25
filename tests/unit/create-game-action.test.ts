import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
const rpc = vi.fn();
const maybeSingle = vi.fn();
const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));
const generateThemedBoard = vi.fn();
vi.mock("@/lib/ai/board-generator", () => ({ generateThemedBoard }));
const take = vi.fn(() => true);
vi.mock("@/lib/ai/generation-throttle", () => ({
  generationThrottle: { take },
  THROTTLE_MESSAGE: "Please wait about ten minutes before making another.",
}));
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/navigation", () => ({ redirect }));

const { createAnyGameAction, createGameAction, createThemedGameAction } = await import("@/app/games/new/actions");

const REQUEST_ID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";
function themedBank() {
  const clues = Array.from({ length: 5 }, (_, i) => ({ clue: `Clue ${i}`, answer: `Answer ${i}` })) as never;
  return {
    ok: true,
    categories: Array.from({ length: 12 }, (_, i) => ({ title: `Cat ${i}`, difficulty: "medium", clues })),
    finalClues: [{ category: "Final", clue: "Final clue", answer: "Final answer" }],
  };
}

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
  maybeSingle.mockResolvedValue({ data: null, error: null });
  generateThemedBoard.mockResolvedValue(themedBank());
  take.mockReturnValue(true);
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

  it("creates the game and redirects to its game page", async () => {
    await expect(createGameAction(idle, form(valid))).rejects.toThrow("NEXT_REDIRECT /games/game-1");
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

describe("createThemedGameAction", () => {
  const themed = { ...valid, theme: "Harry Potter night" };

  it("makes no AI call and no database call when signed out", async () => {
    getSignedInHost.mockResolvedValue(null);
    await expect(createThemedGameAction(idle, form(themed))).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns the throttle message and makes no AI call when the host is over the cap", async () => {
    take.mockReturnValue(false);
    const state = await createThemedGameAction(idle, form(themed));
    expect(take).toHaveBeenCalledWith("host-1");
    expect(state).toMatchObject({ status: "invalid", errors: { form: expect.stringContaining("wait") } });
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects an empty theme without calling the AI", async () => {
    const state = await createThemedGameAction(idle, form({ ...themed, theme: "   " }));
    expect(state).toMatchObject({ status: "invalid", errors: { theme: expect.any(String) } });
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a too-long theme and bad fields without calling the AI", async () => {
    const state = await createThemedGameAction(idle, form({ ...themed, theme: "x".repeat(201), name: " " }));
    expect(state).toMatchObject({ status: "invalid", errors: { theme: expect.any(String), name: expect.any(String) } });
    expect(generateThemedBoard).not.toHaveBeenCalled();
  });

  it("generates from the theme, saves through create_game with the requestId and redirects", async () => {
    await expect(createThemedGameAction(idle, form(themed))).rejects.toThrow("NEXT_REDIRECT /games/game-1");
    expect(generateThemedBoard).toHaveBeenCalledTimes(1);
    expect(generateThemedBoard).toHaveBeenCalledWith("Harry Potter night", 2, true);
    expect(rpc).toHaveBeenCalledTimes(1);
    const args = rpc.mock.calls[0][1];
    expect(args.p_request_id).toBe(REQUEST_ID);
    expect(args.p_board.rounds).toHaveLength(2);
    expect(JSON.stringify(args.p_board)).toContain("Cat ");
    expect(args.p_board.settings).toEqual({
      pack: "custom",
      themeText: "Harry Potter night",
      difficulty: "mixed",
      mixClassic: false,
    });
  });

  it("returns a friendly message and creates nothing when the AI fails", async () => {
    generateThemedBoard.mockResolvedValue({ ok: false, error: "timeout", message: "The AI took too long to answer" });
    const state = await createThemedGameAction(idle, form(themed));
    expect(state).toMatchObject({
      status: "invalid",
      errors: { form: "The AI took too long to answer. Nothing was created." },
      values: { name: "Test Night", theme: "Harry Potter night" },
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("shows a form error when saving fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const state = await createThemedGameAction(idle, form(themed));
    expect(state).toMatchObject({ status: "invalid", errors: { form: expect.stringMatching(/Nothing was created/) } });
    spy.mockRestore();
  });

  it("opens the existing game without generating again when the requestId was already used", async () => {
    maybeSingle.mockResolvedValue({ data: { id: "game-9" }, error: null });
    await expect(createThemedGameAction(idle, form(themed))).rejects.toThrow("NEXT_REDIRECT /games/game-9");
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("generates at most once when the same form is submitted twice at the same time", async () => {
    let release: (value: unknown) => void = () => {};
    generateThemedBoard.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const first = createThemedGameAction(idle, form(themed)).catch((e: Error) => e.message);
    await vi.waitFor(() => expect(generateThemedBoard).toHaveBeenCalledTimes(1));
    const second = await createThemedGameAction(idle, form(themed));
    expect(second).toMatchObject({ status: "invalid", errors: { form: expect.any(String) } });
    release(themedBank());
    expect(await first).toBe("NEXT_REDIRECT /games/game-1");
    expect(generateThemedBoard).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("never passes a client-supplied owner, pack or difficulty to the database", async () => {
    await expect(
      createThemedGameAction(idle, form({ ...themed, host_id: "attacker", pack: "christmas", difficulty: "hard" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(JSON.stringify(rpc.mock.calls[0][1])).not.toContain("attacker");
  });
});

describe("createAnyGameAction (the New game form's action)", () => {
  it("sends a listed theme to the starter bank, never the AI", async () => {
    await expect(createAnyGameAction(idle, form({ ...valid, pack: "regular", difficulty: "mixed" }))).rejects.toThrow(
      "NEXT_REDIRECT /games/game-1",
    );
    expect(generateThemedBoard).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("sends 'Type any theme' to the AI board writer", async () => {
    await expect(createAnyGameAction(idle, form({ ...valid, pack: "custom", theme: "Harry Potter night" }))).rejects.toThrow(
      "NEXT_REDIRECT /games/game-1",
    );
    expect(generateThemedBoard).toHaveBeenCalledWith("Harry Potter night", 2, true);
  });

  it("keeps the custom choice and the typed theme when the AI fails", async () => {
    generateThemedBoard.mockResolvedValue({ ok: false, error: "failed", message: "The AI couldn't write a board right now." });
    const state = await createAnyGameAction(idle, form({ ...valid, pack: "custom", theme: "Pirates" }));
    expect(state).toMatchObject({ status: "invalid", errors: { form: expect.any(String) }, values: { pack: "custom", theme: "Pirates" } });
    expect(rpc).not.toHaveBeenCalled();
  });
});
