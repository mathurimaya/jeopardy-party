import { beforeEach, describe, expect, it, vi } from "vitest";
import { groupBoard, loadBoard } from "@/lib/board/load";
import { createClient } from "@/lib/supabase/server";
import { fakeClient, type Query } from "./fake-supabase";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const GAME_ID = "5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

const category = (id: string, round: 1 | 2, position: 0 | 1 | 5, title = id) => ({ id, round, position, title });
const clue = (category_id: string, row: 0 | 1 | 4) => ({
  id: `${category_id}-${row}`,
  category_id,
  row,
  value: (row + 1) * 200,
  clue_text: `${category_id} clue ${row}`,
  answer: `${category_id} answer ${row}`,
  is_double_eureka: false,
});

const categories = [category("r2", 2, 0), category("last", 1, 5), category("first", 1, 0), category("second", 1, 1)];
const clues = [clue("first", 4), clue("r2", 0), clue("first", 0), clue("second", 1), clue("first", 1)];

describe("groupBoard", () => {
  it("orders categories by position and clues by row within each round, however the rows arrive", () => {
    const rounds = groupBoard(2, categories, clues);
    expect(rounds.map((r) => r.round)).toEqual([1, 2]);
    expect(rounds[0].categories.map((c) => c?.title ?? null)).toEqual(["first", "second", null, null, null, "last"]);
    expect(rounds[0].categories[0]?.clues.map((c) => c?.id ?? null)).toEqual([
      "first-0",
      "first-1",
      null,
      null,
      "first-4",
    ]);
    expect(rounds[1].categories.map((c) => c?.title ?? null)).toEqual(["r2", null, null, null, null, null]);
  });

  it("keeps each clue's fields and drops the category id", () => {
    const [round] = groupBoard(1, categories, clues);
    expect(round.categories[1]?.clues[1]).toEqual({
      id: "second-1",
      row: 1,
      value: 400,
      clue_text: "second clue 1",
      answer: "second answer 1",
      is_double_eureka: false,
    });
  });

  it("yields only Round 1 for a 1-round game", () => {
    expect(groupBoard(1, categories, clues).map((r) => r.round)).toEqual([1]);
  });

  it("gives empty slots for missing categories and clues", () => {
    const [round] = groupBoard(1, [category("bare", 1, 0)], []);
    expect(round.categories).toHaveLength(6);
    expect(round.categories[0]?.clues).toEqual([null, null, null, null, null]);
    expect(round.categories.slice(1)).toEqual([null, null, null, null, null]);
  });
});

describe("loadBoard", () => {
  const game = { id: GAME_ID, name: "Test Night", scheduled_date: "2026-12-28", round_count: 1, final_round_enabled: true };
  const final = { category: "Final", clue_text: "FQ", answer: "FA" };

  function use(tables: Record<string, { data?: unknown; error?: unknown }>) {
    const fake = fakeClient((query: Query) => tables[query.table] ?? {});
    vi.mocked(createClient).mockResolvedValue(fake.client);
    return fake;
  }

  beforeEach(() => {
    vi.mocked(createClient).mockReset();
  });

  it("returns the grouped rounds and the Final Round", async () => {
    use({
      games: { data: game },
      game_categories: { data: categories },
      game_clues: { data: clues },
      game_final_rounds: { data: final },
    });
    const board = await loadBoard(GAME_ID);
    expect(board?.game).toEqual(game);
    expect(board?.rounds).toEqual(groupBoard(1, categories, clues));
    expect(board?.finalRound).toEqual(final);
  });

  it("omits the Final Round, without reading it, when it is turned off", async () => {
    const { queries } = use({
      games: { data: { ...game, final_round_enabled: false } },
      game_categories: { data: [] },
      game_final_rounds: { data: final },
    });
    expect((await loadBoard(GAME_ID))?.finalRound).toBeNull();
    expect(queries.map((q) => q.table)).not.toContain("game_final_rounds");
  });

  it("returns the stored theme and difficulty", async () => {
    use({
      games: { data: { ...game, pack: "christmas", theme_text: null, difficulty: "hard", mix_classic: false } },
      game_categories: { data: [] },
    });
    expect((await loadBoard(GAME_ID))?.settings).toEqual({ pack: "christmas", themeText: null, difficulty: "hard", mixClassic: false });
  });

  it("still loads the board when the settings columns can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = fakeClient((query: Query) => {
      if (query.table !== "games") return { data: [] };
      return JSON.stringify(query).includes("difficulty") ? { error: { message: "column does not exist" } } : { data: game };
    });
    vi.mocked(createClient).mockResolvedValue(fake.client);
    const board = await loadBoard(GAME_ID);
    expect(board?.game).toEqual(game);
    expect(board?.settings).toBeNull();
  });

  it("returns null and reads no board for a game the host can't see", async () => {
    const { queries } = use({ games: { data: null } });
    expect(await loadBoard(GAME_ID)).toBeNull();
    expect(queries.map((q) => q.table)).toEqual(["games"]);
  });

  it("returns null without connecting for an id that is not a UUID", async () => {
    expect(await loadBoard("not-a-game")).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("throws when the board can't be read", async () => {
    use({ games: { data: game }, game_categories: { error: { message: "boom" } } });
    await expect(loadBoard(GAME_ID)).rejects.toThrow("boom");
  });

  describe("pictures", () => {
    const withPictures = [
      { ...clue("first", 0), image_path: `${GAME_ID}/one.png` },
      { ...clue("first", 1), image_path: null },
      { ...clue("second", 1), image_path: `${GAME_ID}/two.jpg` },
    ];
    const tables = {
      games: { data: game },
      game_categories: { data: categories },
      game_clues: { data: withPictures },
      game_final_rounds: { data: final },
    };

    function useStorage(createSignedUrls: ReturnType<typeof vi.fn>) {
      const fake = fakeClient((query: Query) => (tables as Record<string, { data?: unknown }>)[query.table] ?? {});
      const client = Object.assign(fake.client, { storage: { from: vi.fn(() => ({ createSignedUrls })) } });
      vi.mocked(createClient).mockResolvedValue(client as never);
      return client;
    }

    it("flags clues with a picture, signs them in one request, and never exposes the path", async () => {
      const sign = vi.fn(async (paths: string[]) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}`, error: null })),
        error: null,
      }));
      const client = useStorage(sign);
      const board = await loadBoard(GAME_ID);
      const row = board?.rounds[0].categories[0]?.clues;
      expect(row?.[0]).toMatchObject({ has_image: true, image_url: `https://signed.test/${GAME_ID}/one.png` });
      expect(row?.[1]).not.toHaveProperty("has_image");
      expect(board?.rounds[0].categories[1]?.clues[1]).toMatchObject({ has_image: true });
      expect(sign).toHaveBeenCalledTimes(1);
      expect(sign.mock.calls[0][0]).toEqual([`${GAME_ID}/one.png`, `${GAME_ID}/two.jpg`]);
      expect(client.storage.from).toHaveBeenCalledWith("clue-media");
      expect(JSON.stringify(board)).not.toContain("image_path");
    });

    it("still loads the board, with no preview link, when signing fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      useStorage(vi.fn(async () => ({ data: null, error: { message: "nope" } })));
      const board = await loadBoard(GAME_ID);
      expect(board?.rounds[0].categories[0]?.clues[0]).toMatchObject({ has_image: true, image_url: null });
    });

    it("does not touch storage when no clue has a picture", async () => {
      const sign = vi.fn();
      const client = useStorage(sign);
      (tables as { game_clues: { data: unknown } }).game_clues = { data: clues };
      await loadBoard(GAME_ID);
      expect(client.storage.from).not.toHaveBeenCalled();
    });
  });
});
