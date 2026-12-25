import { describe, expect, it, vi } from "vitest";
import { createGame, GAME_NAME_MAX_LENGTH, isIsoDate, validateNewGame, type NewGameInput } from "@/lib/games/create-game";
import { createSeededRandom } from "@/lib/game/generate-board";
import { isPastDate } from "@/lib/games/get-game";
import { getStarterBank } from "@/lib/starter-bank/packs";
import { CHRISTMAS_CATEGORIES } from "@/lib/starter-bank/christmas";

const REQUEST_ID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

function form(fields: Record<string, string | undefined>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) data.set(key, value);
  return data;
}

const valid = { name: "Test Night", date: "2026-12-28", rounds: "2", finalRound: "on", requestId: REQUEST_ID };

describe("validateNewGame", () => {
  it("accepts a complete form", () => {
    expect(validateNewGame(form(valid))).toEqual({
      ok: true,
      input: { name: "Test Night", scheduledDate: "2026-12-28", rounds: 2, finalRound: true, pack: "regular", difficulty: "mixed", requestId: REQUEST_ID },
    });
  });

  it.each(["regular", "christmas", "baby-shower", "mixed"])("accepts the %s clue pack", (pack) => {
    expect(validateNewGame(form({ ...valid, pack }))).toMatchObject({ ok: true, input: { pack } });
  });

  it("defaults the difficulty to mixed", () => {
    expect(validateNewGame(form(valid))).toMatchObject({ ok: true, input: { difficulty: "mixed" } });
  });

  it.each(["mixed", "easy", "medium", "hard"])("accepts the %s difficulty", (difficulty) => {
    expect(validateNewGame(form({ ...valid, difficulty }))).toMatchObject({ ok: true, input: { difficulty } });
  });

  it.each(["extreme", "Easy", "toString", "__proto__", "constructor"])("rejects an unknown difficulty (%s)", (difficulty) => {
    const result = validateNewGame(form({ ...valid, difficulty }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.difficulty).toBe("Choose how hard the categories should be.");
      expect(result.values.difficulty).toBe(difficulty);
    }
  });

  it.each(["holiday", "Christmas", "toString"])("rejects an unknown clue pack (%s)", (pack) => {
    const result = validateNewGame(form({ ...valid, pack }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.pack).toBe("Choose which clues to use.");
  });

  it("reads an unticked Final Round as off and 1 round as 1", () => {
    const result = validateNewGame(form({ ...valid, rounds: "1", finalRound: undefined }));
    expect(result).toMatchObject({ ok: true, input: { rounds: 1, finalRound: false } });
  });

  it.each([
    ["empty", ""],
    ["blank", "   "],
    ["missing", undefined],
  ])("rejects an %s name", (_label, name) => {
    const result = validateNewGame(form({ ...valid, name }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toBe("Enter a name for the game.");
  });

  it("trims the name", () => {
    expect(validateNewGame(form({ ...valid, name: "  Christmas Party 2026  " }))).toMatchObject({
      ok: true,
      input: { name: "Christmas Party 2026" },
    });
  });

  it("caps the name length at the database limit", () => {
    expect(validateNewGame(form({ ...valid, name: "x".repeat(GAME_NAME_MAX_LENGTH) })).ok).toBe(true);
    const tooLong = validateNewGame(form({ ...valid, name: "x".repeat(GAME_NAME_MAX_LENGTH + 1) }));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.errors.name).toMatch(/120 characters/);
  });

  it("does not echo back an oversized name in full", () => {
    const result = validateNewGame(form({ ...valid, name: "x".repeat(10_000) }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.values.name.length).toBeLessThanOrEqual(GAME_NAME_MAX_LENGTH * 2);
  });

  it.each([
    ["missing", undefined, "Choose a date for the game."],
    ["empty", "", "Choose a date for the game."],
    ["malformed", "28/12/2026", "Enter a real date."],
    ["impossible", "2026-02-30", "Enter a real date."],
  ])("rejects a %s date", (_label, date, message) => {
    const result = validateNewGame(form({ ...valid, date }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.date).toBe(message);
  });

  it("allows a date in the past (for testing)", () => {
    expect(validateNewGame(form({ ...valid, date: "2020-01-01" })).ok).toBe(true);
  });

  it.each(["0", "3", "", "1.5", "two", " 2x", undefined])("rejects rounds of %j", (rounds) => {
    const result = validateNewGame(form({ ...valid, rounds }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.rounds).toBe("Choose 1 or 2 rounds.");
  });

  it("rejects a missing or malformed request id", () => {
    for (const requestId of [undefined, "", "not-a-uuid"]) {
      const result = validateNewGame(form({ ...valid, requestId }));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.form).toMatch(/Reload the page/);
    }
  });

  it("reports every invalid field at once and echoes what was typed", () => {
    const result = validateNewGame(form({ name: "", date: "", rounds: "3", requestId: REQUEST_ID }));
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "Enter a name for the game.",
        date: "Choose a date for the game.",
        rounds: "Choose 1 or 2 rounds.",
      },
      values: { name: "", date: "", rounds: "3", finalRound: false, pack: "regular", difficulty: "mixed" },
    });
  });

  it("ignores any owner sent with the form", () => {
    const result = validateNewGame(form({ ...valid, host_id: "someone-else", hostId: "someone-else" }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(Object.keys(result.input).sort()).toEqual(["difficulty", "finalRound", "name", "pack", "requestId", "rounds", "scheduledDate"]);
  });
});

describe("isIsoDate", () => {
  it("accepts real dates, including leap days", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
  });
});

describe("createGame", () => {
  const input: NewGameInput = {
    name: "Test Night",
    scheduledDate: "2026-12-28",
    rounds: 2,
    finalRound: true,
    pack: "regular",
    difficulty: "mixed",
    requestId: REQUEST_ID,
  };

  it("fills the board from the chosen pack", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "game-2", error: null });
    await createGame({ rpc } as never, { ...input, pack: "christmas" }, createSeededRandom(5));
    const titles = new Set(CHRISTMAS_CATEGORIES.map((c) => c.title));
    const board = rpc.mock.calls[0][1].p_board as { rounds: { categories: { title: string }[] }[] };
    const used = board.rounds.flatMap((r) => r.categories.map((c) => c.title));
    expect(used).toHaveLength(12);
    expect(used.every((title) => titles.has(title))).toBe(true);
  });

  it.each(["regular", "christmas", "baby-shower", "mixed"] as const)("creates a game with the %s theme", async (pack) => {
    const rpc = vi.fn().mockResolvedValue({ data: "game-t", error: null });
    const result = await createGame({ rpc } as never, { ...input, pack }, createSeededRandom(3));
    expect(result).toEqual({ ok: true, gameId: "game-t" });
    const board = rpc.mock.calls[0][1].p_board as { rounds: { categories: { title: string }[] }[] };
    const titles = new Set(getStarterBank(pack).categories.map((c) => c.title));
    expect(board.rounds.flatMap((r) => r.categories).every((c) => titles.has(c.title))).toBe(true);
  });

  it("passes the chosen difficulty to the board: an Easy game uses every easy category first", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "game-3", error: null });
    await createGame({ rpc } as never, { ...input, difficulty: "easy" }, createSeededRandom(7));
    const board = rpc.mock.calls[0][1].p_board as { rounds: { categories: { title: string }[] }[] };
    const used = board.rounds.flatMap((r) => r.categories.map((c) => c.title));
    expect(used).toHaveLength(12);
    // The default (regular) pack is the starter bank plus the wordplay categories.
    const easy = getStarterBank("regular")
      .categories.filter((c) => c.difficulty === "easy")
      .map((c) => c.title);
    // Easy categories fill the board first: all of them when there are 12 or fewer, else every slot.
    expect(used.filter((title) => easy.includes(title))).toHaveLength(Math.min(easy.length, 12));
  });

  it("saves the game and its generated board in one database call, with no owner argument", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "game-1", error: null });
    const result = await createGame({ rpc } as never, input, createSeededRandom(1));
    expect(result).toEqual({ ok: true, gameId: "game-1" });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("create_game");
    expect(Object.keys(args).sort()).toEqual([
      "p_board",
      "p_final_round_enabled",
      "p_name",
      "p_request_id",
      "p_round_count",
      "p_scheduled_date",
    ]);
    expect(args.p_board.rounds).toHaveLength(2);
    expect(args.p_board.finalClue).not.toBeNull();
    expect(args.p_board.settings).toEqual({
      pack: input.pack,
      themeText: null,
      difficulty: input.difficulty,
      mixClassic: false,
    });
  });

  it("sends no final clue when the Final Round is off", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "game-2", error: null });
    await createGame({ rpc } as never, { ...input, rounds: 1, finalRound: false }, createSeededRandom(2));
    const args = rpc.mock.calls[0][1];
    expect(args.p_board.rounds).toHaveLength(1);
    expect(args.p_board.finalClue).toBeNull();
  });

  it("reports failure when the database refuses", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "denied" } });
    expect(await createGame({ rpc } as never, input, createSeededRandom(3))).toEqual({ ok: false });
    const throwing = vi.fn().mockRejectedValue(new Error("network down"));
    expect(await createGame({ rpc: throwing } as never, input, createSeededRandom(3))).toEqual({ ok: false });
    spy.mockRestore();
  });
});

describe("isPastDate (the game page's past-date label)", () => {
  it("marks only dates before today as past", () => {
    expect(isPastDate("2026-12-11", "2026-12-12")).toBe(true);
    expect(isPastDate("2025-12-31", "2026-01-01")).toBe(true);
    expect(isPastDate("2026-12-12", "2026-12-12")).toBe(false);
    expect(isPastDate("2026-12-28", "2026-12-12")).toBe(false);
  });
});
