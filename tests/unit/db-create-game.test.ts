import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const TABLES = ["games", "game_categories", "game_clues", "game_final_rounds"] as const;
const CALL = "select public.create_game($1, $2::date, $3::smallint, $4, $5::uuid, $6::jsonb) as id";

let db: PGlite;
let requestCounter = 0;

function nextRequestId(): string {
  requestCounter += 1;
  return `10000000-0000-4000-8000-${String(requestCounter).padStart(12, "0")}`;
}

function board(rounds: 1 | 2, finalRound: boolean) {
  return generateBoard({ rounds, finalRound }, createSeededRandom(rounds * 10 + Number(finalRound)));
}

async function createGame(
  rounds: 1 | 2,
  finalRound: boolean,
  options: { requestId?: string; boardJson?: unknown; name?: string } = {},
): Promise<string> {
  const result = await db.query<{ id: string }>(CALL, [
    options.name ?? "Test Night",
    "2026-12-28",
    rounds,
    finalRound,
    options.requestId ?? nextRequestId(),
    JSON.stringify(options.boardJson ?? board(rounds, finalRound)),
  ]);
  return result.rows[0].id;
}

async function count(table: string): Promise<number> {
  await actAsOwner(db);
  const result = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`);
  return result.rows[0].n;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

beforeEach(async () => {
  await actAsOwner(db);
  await db.exec(`truncate ${TABLES.join(", ")} cascade`);
});

describe("create_game with a themed (generated) bank", () => {
  it("saves a board built from generated categories", async () => {
    const clue = { clue: "A clue", answer: "An answer" };
    const bank = {
      categories: Array.from({ length: 12 }, (_, i) => ({
        title: `Wizard topic ${i}`,
        difficulty: "medium" as const,
        clues: [clue, clue, clue, clue, clue] as const,
      })),
      finalClues: [{ category: "Final topic", clue: "Final clue", answer: "Final answer" }],
    };
    const themedBoard = generateBoard({ rounds: 2, finalRound: true }, createSeededRandom(5), bank);
    await actAs(db, HOST_A);
    const id = await createGame(2, true, { boardJson: themedBoard, name: "Wizard Night" });
    await actAsOwner(db);
    expect(id).toBeTruthy();
    expect(await count("game_categories where title like 'Wizard topic %'")).toBe(12);
    expect(await count("game_clues")).toBe(60);
  });
});

describe("create_game", () => {
  it("saves a 2-round game with Final Round: 12 categories, 60 clues, 3 Double Eurekas, 1 final", async () => {
    await actAs(db, HOST_A);
    const id = await createGame(2, true);
    await actAsOwner(db);
    const game = await db.query<{ host_id: string; round_count: number; final_round_enabled: boolean }>(
      "select host_id, round_count, final_round_enabled from games where id = $1",
      [id],
    );
    expect(game.rows[0]).toEqual({ host_id: HOST_A, round_count: 2, final_round_enabled: true });
    expect(await count("game_categories")).toBe(12);
    expect(await count("game_clues")).toBe(60);
    expect(await count("game_clues where is_double_eureka")).toBe(3);
    expect(await count("game_final_rounds")).toBe(1);
    const positions = await db.query<{ round: number; positions: number[] }>(
      "select round, array_agg(position order by position) as positions from game_categories group by round order by round",
    );
    expect(positions.rows).toEqual([
      { round: 1, positions: [0, 1, 2, 3, 4, 5] },
      { round: 2, positions: [0, 1, 2, 3, 4, 5] },
    ]);
  });

  it("saves a 1-round game without Final Round: 6 categories, 30 clues, no final", async () => {
    await actAs(db, HOST_A);
    await createGame(1, false);
    expect(await count("games")).toBe(1);
    expect(await count("game_categories")).toBe(6);
    expect(await count("game_clues")).toBe(30);
    expect(await count("game_final_rounds")).toBe(0);
  });

  it("stores the clues exactly as generated", async () => {
    await actAs(db, HOST_A);
    const generated = board(1, true);
    await createGame(1, true, { boardJson: generated });
    await actAsOwner(db);
    const first = generated.rounds[0].categories[0];
    const rows = await db.query<{ title: string; row: number; value: number; clue_text: string; answer: string }>(
      `select c.title, q.row, q.value, q.clue_text, q.answer from game_categories c
       join game_clues q on q.category_id = c.id where c.position = 0 order by q.row`,
    );
    expect(rows.rows).toEqual(
      first.clues.map((clue) => ({ title: first.title, row: clue.row, value: clue.value, clue_text: clue.clue, answer: clue.answer })),
    );
  });

  it("keeps nothing when any insert fails (atomic)", async () => {
    await actAs(db, HOST_A);
    const broken = structuredClone(board(2, true)) as unknown as { rounds: { categories: { clues: { clue: string }[] }[] }[] };
    // The last clue of the last category breaks the 500-character limit.
    const lastRound = broken.rounds[1];
    lastRound.categories[5].clues[4].clue = "x".repeat(501);
    await expect(createGame(2, true, { boardJson: broken })).rejects.toThrow();
    for (const table of TABLES) expect(await count(table)).toBe(0);
  });

  it("rejects a board that does not match the format, keeping nothing", async () => {
    await actAs(db, HOST_A);
    await expect(createGame(2, true, { boardJson: board(1, true) })).rejects.toThrow(/number of rounds/);
    await actAs(db, HOST_A);
    await expect(createGame(1, true, { boardJson: board(1, false) })).rejects.toThrow(/Final Round/);
    expect(await count("games")).toBe(0);
  });

  it("returns the same game for a repeated request id (double submit)", async () => {
    await actAs(db, HOST_A);
    const requestId = nextRequestId();
    const first = await createGame(2, true, { requestId });
    const second = await createGame(2, true, { requestId });
    expect(second).toBe(first);
    expect(await count("games")).toBe(1);
    expect(await count("game_clues")).toBe(60);
  });

  it("lets two hosts use the same request id independently", async () => {
    const requestId = nextRequestId();
    await actAs(db, HOST_A);
    const a = await createGame(1, false, { requestId });
    await actAs(db, HOST_B);
    const b = await createGame(1, false, { requestId });
    expect(b).not.toBe(a);
    await actAsOwner(db);
    const owners = await db.query<{ host_id: string }>("select host_id from games order by host_id");
    expect(owners.rows.map((r) => r.host_id)).toEqual([HOST_A, HOST_B]);
  });

  it("refuses signed-out visitors (anon has no execute grant)", async () => {
    await actAsAnon(db);
    await expect(createGame(1, false)).rejects.toThrow(/permission denied/);
    expect(await count("games")).toBe(0);
  });

  it("grants execute to signed-in hosts only", async () => {
    await actAsOwner(db);
    const result = await db.query<{ role: string; can: boolean }>(
      `select r as role, has_function_privilege(r, 'public.create_game(text, date, smallint, boolean, uuid, jsonb)', 'execute') as can
       from unnest(array['anon', 'authenticated']) as r order by r`,
    );
    expect(result.rows).toEqual([
      { role: "anon", can: false },
      { role: "authenticated", can: true },
    ]);
  });

  it("refuses a name the database would not store", async () => {
    await actAs(db, HOST_A);
    await expect(createGame(1, false, { name: "   " })).rejects.toThrow();
    expect(await count("games")).toBe(0);
  });
});

describe("create_game settings (0013)", () => {
  const read = async (id: string) => {
    await actAsOwner(db);
    const result = await db.query("select pack, theme_text, difficulty, mix_classic from games where id = $1", [id]);
    return result.rows[0];
  };

  it("saves the pack, typed theme, difficulty and mix flag", async () => {
    await actAs(db, HOST_A);
    const settings = { pack: "custom", themeText: "Harry Potter night", difficulty: "hard", mixClassic: true };
    const id = await createGame(1, false, { boardJson: { ...board(1, false), settings } });
    expect(await read(id)).toEqual({ pack: "custom", theme_text: "Harry Potter night", difficulty: "hard", mix_classic: true });
  });

  it("uses the defaults for a board sent without settings", async () => {
    await actAs(db, HOST_A);
    const id = await createGame(1, false);
    expect(await read(id)).toEqual({ pack: "regular", theme_text: null, difficulty: "mixed", mix_classic: false });
  });

  it("refuses an over-long theme and saves nothing", async () => {
    await actAs(db, HOST_A);
    const settings = { pack: "custom", themeText: "t".repeat(201), difficulty: "mixed", mixClassic: false };
    await expect(createGame(1, false, { boardJson: { ...board(1, false), settings } })).rejects.toThrow(
      /games_theme_text_length/,
    );
    expect(await count("games")).toBe(0);
    expect(await count("game_categories")).toBe(0);
  });
});
