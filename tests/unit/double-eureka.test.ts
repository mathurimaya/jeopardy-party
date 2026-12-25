import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { canSetDoubleEureka, countDoubleEureka, doubleEurekaLimitMessage } from "@/lib/board/double-eureka";
import type { BoardRound } from "@/lib/board/load";
import { createHistory, type HistoryStep } from "@/lib/board/history";
import { doubleEurekaStep } from "@/app/games/[gameId]/edit/history-steps";
import { setDoubleEureka } from "@/lib/board/edits";
import type { Database } from "@/lib/types/db";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const { setDoubleEurekaAction } = await import("@/app/games/[gameId]/edit/actions");

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const LIMIT = /game_clues_double_eureka_limit/;

let db: PGlite;
/** Runs just before an update, to stand in for another tab saving first. */
let beforeUpdate: (() => Promise<void>) | null = null;

/** Just enough of the Supabase client, running real SQL so RLS and triggers apply. */
function client(): SupabaseClient<Database> {
  const from = (table: string) => {
    const where: ((values: unknown[]) => string)[] = [];
    let changes: Record<string, unknown> | null = null;
    let columns = "*";
    const run = async () => {
      const values: unknown[] = [];
      const set = Object.entries(changes ?? {}).map(([column, value]) => `"${column}" = $${values.push(value)}`);
      const clauses = where.map((clause) => clause(values));
      const filter = clauses.length ? ` where ${clauses.join(" and ")}` : "";
      const sql = changes
        ? `update ${table} set ${set.join(", ")}${filter} returning ${columns}`
        : `select ${columns} from ${table}${filter}`;
      if (changes) await beforeUpdate?.();
      try {
        const { rows } = await db.query(sql, values);
        return { data: rows, error: null };
      } catch (error) {
        return { data: null, error: { message: (error as Error).message } };
      }
    };
    const query = {
      select(list: string) {
        columns = list;
        return query;
      },
      update(next: Record<string, unknown>) {
        changes = next;
        return query;
      },
      eq(column: string, value: unknown) {
        where.push((values) => `"${column}" = $${values.push(value)}`);
        return query;
      },
      in(column: string, list: unknown[]) {
        where.push((values) => `"${column}" = any($${values.push(list)})`);
        return query;
      },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => run().then(resolve, reject),
    };
    return query;
  };
  return { from } as unknown as SupabaseClient<Database>;
}

type SeededGame = {
  id: string;
  /** Two categories per round, keyed by round, each with rows 0 and 1. */
  categories: Record<1 | 2, string[]>;
  clues: Record<1 | 2, string[]>;
};

/** As the given host: a two-round game with four unmarked cells per round. */
async function seedGame(host: string): Promise<SeededGame> {
  await actAs(db, host);
  const game = await db.query<{ id: string }>(
    "insert into games (name, scheduled_date, round_count) values ('Party', '2026-12-28', 2) returning id",
  );
  const seeded: SeededGame = { id: game.rows[0].id, categories: { 1: [], 2: [] }, clues: { 1: [], 2: [] } };
  for (const round of [1, 2] as const) {
    for (const position of [0, 1]) {
      const category = await db.query<{ id: string }>(
        "insert into game_categories (game_id, round, position) values ($1, $2, $3) returning id",
        [seeded.id, round, position],
      );
      seeded.categories[round].push(category.rows[0].id);
      const clues = await db.query<{ id: string }>(
        "insert into game_clues (category_id, row, value) values ($1, 0, 200), ($1, 1, 400) returning id",
        [category.rows[0].id],
      );
      seeded.clues[round].push(...clues.rows.map((row) => row.id));
    }
  }
  return seeded;
}

const flag = (clueId: string, on = true) =>
  db.query("update game_clues set is_double_eureka = $1 where id = $2", [on, clueId]);

async function marked(): Promise<string[]> {
  await actAsOwner(db);
  const { rows } = await db.query<{ id: string }>("select id from game_clues where is_double_eureka order by id");
  return rows.map((row) => row.id);
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

let game: SeededGame;

beforeEach(async () => {
  vi.clearAllMocks();
  beforeUpdate = null;
  getSignedInHost.mockResolvedValue({ id: HOST_A, email: null });
  await actAsOwner(db);
  await db.exec("truncate games cascade");
  game = await seedGame(HOST_A);
});

describe("the limit rule", () => {
  it("allows up to 1 cell in Round 1 and 2 in Round 2", () => {
    const mark = (round: 1 | 2, chosen: number) => canSetDoubleEureka({ round, chosen, alreadyOn: false, on: true });
    expect([mark(1, 0), mark(1, 1)]).toEqual([true, false]);
    expect([mark(2, 0), mark(2, 1), mark(2, 2)]).toEqual([true, true, false]);
  });

  it("always allows unmarking, and re-marking a cell that is already marked", () => {
    expect(canSetDoubleEureka({ round: 1, chosen: 5, alreadyOn: true, on: false })).toBe(true);
    expect(canSetDoubleEureka({ round: 1, chosen: 5, alreadyOn: false, on: false })).toBe(true);
    expect(canSetDoubleEureka({ round: 1, chosen: 1, alreadyOn: true, on: true })).toBe(true);
  });

  it("tells the host to unmark one first", () => {
    expect(doubleEurekaLimitMessage(1)).toBe("Round 1 already has 1 Double Eureka! cell. Unmark one first.");
    expect(doubleEurekaLimitMessage(2)).toBe("Round 2 already has 2 Double Eureka! cells. Unmark one first.");
  });

  it("counts a round's marked cells, skipping empty slots", () => {
    const clue = (is_double_eureka: boolean) => ({ is_double_eureka });
    const round = {
      round: 2,
      categories: [null, { clues: [clue(true), null, clue(false)] }, { clues: [clue(true)] }],
    } as unknown as BoardRound;
    expect(countDoubleEureka(round)).toBe(2);
  });
});

describe("the database limit", () => {
  it("rejects a second Round 1 flag, in another category too", async () => {
    await flag(game.clues[1][0]);
    await expect(flag(game.clues[1][1])).rejects.toThrow(LIMIT);
    await expect(flag(game.clues[1][2])).rejects.toThrow(LIMIT);
    expect(await marked()).toEqual([game.clues[1][0]]);
  });

  it("rejects a third Round 2 flag in the same game", async () => {
    await flag(game.clues[2][0]);
    await flag(game.clues[2][2]);
    await expect(flag(game.clues[2][3])).rejects.toThrow(LIMIT);
  });

  it("rejects one statement that flags two cells at once", async () => {
    await expect(
      db.query("update game_clues set is_double_eureka = true where category_id = $1", [game.categories[1][0]]),
    ).rejects.toThrow(LIMIT);
    expect(await marked()).toEqual([]);
  });

  it("rejects a flagged insert, and a flagged cell moved into a full round", async () => {
    await flag(game.clues[1][0]);
    await expect(
      db.query("insert into game_clues (category_id, row, value, is_double_eureka) values ($1, 4, 200, true)", [
        game.categories[1][1],
      ]),
    ).rejects.toThrow(LIMIT);
    await db.query("delete from game_clues where id = $1", [game.clues[1][2]]);
    await flag(game.clues[2][0]);
    await expect(
      db.query("update game_clues set category_id = $1, row = 4 where id = $2", [
        game.categories[1][1],
        game.clues[2][0],
      ]),
    ).rejects.toThrow(LIMIT);
  });

  it("rejects moving a flagged category into a full round", async () => {
    await flag(game.clues[1][0]);
    await flag(game.clues[2][0]);
    await expect(
      db.query("update game_categories set round = 1, position = 5 where id = $1", [game.categories[2][0]]),
    ).rejects.toThrow(LIMIT);
  });

  it("lets a marked cell be saved again, and unmarked then moved elsewhere", async () => {
    await flag(game.clues[1][0]);
    await flag(game.clues[1][0]);
    await db.query("update game_clues set answer = 'New' where id = $1", [game.clues[1][0]]);
    await flag(game.clues[1][0], false);
    await flag(game.clues[1][3]);
    expect(await marked()).toEqual([game.clues[1][3]]);
  });

  it("counts each game on its own", async () => {
    await flag(game.clues[1][0]);
    const other = await seedGame(HOST_A);
    await flag(other.clues[1][0]);
    expect(await marked()).toHaveLength(2);
  });

  it("still applies row-level security, and gives anon nothing", async () => {
    await actAs(db, HOST_B);
    expect((await flag(game.clues[1][0])).affectedRows).toBe(0);
    await expect(
      db.query("insert into game_clues (category_id, row, value, is_double_eureka) values ($1, 4, 200, true)", [
        game.categories[1][0],
      ]),
    ).rejects.toThrow(/row-level security/);
    await actAsAnon(db);
    await expect(flag(game.clues[1][0])).rejects.toThrow(/permission denied/);
    expect(await marked()).toEqual([]);
  });
});

describe("setDoubleEureka", () => {
  it("marks a cell, and unmarks it", async () => {
    expect(await setDoubleEureka(client(), game.clues[1][0], true)).toEqual({ ok: true });
    expect(await setDoubleEureka(client(), game.clues[1][0], false)).toEqual({ ok: true });
    expect(await marked()).toEqual([]);
  });

  it("allows two in Round 2", async () => {
    expect(await setDoubleEureka(client(), game.clues[2][0], true)).toEqual({ ok: true });
    expect(await setDoubleEureka(client(), game.clues[2][1], true)).toEqual({ ok: true });
    expect(await setDoubleEureka(client(), game.clues[2][2], true)).toEqual({
      ok: false,
      reason: "limit",
      message: doubleEurekaLimitMessage(2),
    });
    expect(await marked()).toEqual([game.clues[2][0], game.clues[2][1]].sort());
  });

  it("moves Round 1's mark to another cell, leaving exactly one and Round 2 alone", async () => {
    await flag(game.clues[2][0]);
    await flag(game.clues[1][0]);
    expect(await setDoubleEureka(client(), game.clues[1][2], true)).toEqual({ ok: true });
    expect(await marked()).toEqual([game.clues[1][2], game.clues[2][0]].sort());
    // Moving it back, as Undo does.
    await actAs(db, HOST_A);
    expect(await setDoubleEureka(client(), game.clues[1][0], true)).toEqual({ ok: true });
    expect(await marked()).toEqual([game.clues[1][0], game.clues[2][0]].sort());
  });

  it("undoes and redoes a move through the editor's undo step", async () => {
    await flag(game.clues[1][0]);
    const put = async (clueId: string, on: boolean) => (await setDoubleEureka(client(), clueId, on)).ok;
    const history = createHistory();
    await put(game.clues[1][2], true);
    history.push(
      doubleEurekaStep({ clueId: game.clues[1][2], on: true, movedFrom: game.clues[1][0], put }) as HistoryStep,
    );
    expect(await history.undo()).toBe(true);
    expect(await marked()).toEqual([game.clues[1][0]]);
    await actAs(db, HOST_A);
    expect(await history.redo()).toBe(true);
    expect(await marked()).toEqual([game.clues[1][2]]);
  });

  it("undoes a plain mark by unmarking it", async () => {
    const put = async (clueId: string, on: boolean) => (await setDoubleEureka(client(), clueId, on)).ok;
    const history = createHistory();
    await put(game.clues[1][0], true);
    history.push(doubleEurekaStep({ clueId: game.clues[1][0], on: true, put }) as HistoryStep);
    expect(await history.undo()).toBe(true);
    expect(await marked()).toEqual([]);
  });

  it("never marks two cells while moving, and puts the mark back if the new one can't be saved", async () => {
    await flag(game.clues[1][0]);
    let updates = 0;
    const seen: number[] = [];
    beforeUpdate = async () => {
      const { rows } = await db.query("select id from game_clues where is_double_eureka");
      seen.push(rows.length);
      // The second update is the one that marks the new cell.
      if (++updates === 2) throw new Error("connection lost");
    };
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await setDoubleEureka(client(), game.clues[1][2], true)).toEqual({ ok: false, reason: "failed" });
    expect(seen).toEqual([1, 0, 0]);
    expect(await marked()).toEqual([game.clues[1][0]]);
  });

  it("keeps one mark when another tab takes the slot during a move", async () => {
    await flag(game.clues[1][0]);
    let updates = 0;
    beforeUpdate = async () => {
      if (++updates !== 2) return;
      beforeUpdate = null;
      await flag(game.clues[1][1]);
    };
    expect(await setDoubleEureka(client(), game.clues[1][2], true)).toMatchObject({ ok: false, reason: "limit" });
    expect(await marked()).toEqual([game.clues[1][1]]);
  });

  it("gives the same message when another tab fills the round first", async () => {
    beforeUpdate = async () => {
      beforeUpdate = null;
      await flag(game.clues[1][1]);
    };
    expect(await setDoubleEureka(client(), game.clues[1][0], true)).toMatchObject({
      ok: false,
      reason: "limit",
      message: doubleEurekaLimitMessage(1),
    });
    expect(await marked()).toEqual([game.clues[1][1]]);
  });

  it("can't touch another host's cell, or move their mark", async () => {
    await flag(game.clues[1][1]);
    await actAs(db, HOST_B);
    expect(await setDoubleEureka(client(), game.clues[1][0], true)).toEqual({ ok: false, reason: "not_found" });
    expect(await setDoubleEureka(client(), game.clues[1][0], false)).toEqual({ ok: false, reason: "not_found" });
    expect(await marked()).toEqual([game.clues[1][1]]);
  });

  it("rejects a bad id or a value that isn't true or false", async () => {
    expect(await setDoubleEureka(client(), "nope", true)).toEqual({ ok: false, reason: "not_found" });
    expect(await setDoubleEureka(client(), game.clues[1][0], "yes")).toMatchObject({ reason: "invalid", field: "on" });
  });
});

describe("setDoubleEurekaAction", () => {
  const submit = (clueId: string, on: string) => setDoubleEurekaAction({ status: "idle" }, form({ clueId, on }));

  it("saves, then reports the limit and refreshes the editor", async () => {
    expect(await submit(game.clues[2][0], "true")).toEqual({ status: "saved" });
    expect(await submit(game.clues[2][1], "true")).toEqual({ status: "saved" });
    revalidatePath.mockClear();
    expect(await submit(game.clues[2][2], "true")).toEqual({
      status: "error",
      reason: "limit",
      message: doubleEurekaLimitMessage(2),
    });
    expect(revalidatePath).toHaveBeenCalledWith("/games/[gameId]/edit", "page");
    expect(await submit(game.clues[2][0], "false")).toEqual({ status: "saved" });
    expect(await submit(game.clues[2][1], "false")).toEqual({ status: "saved" });
    expect(await marked()).toEqual([]);
  });

  it("saves nothing for a signed-out visitor or a bad value", async () => {
    expect(await submit(game.clues[1][0], "maybe")).toMatchObject({ status: "error", reason: "invalid" });
    getSignedInHost.mockResolvedValue(null);
    expect(await submit(game.clues[1][0], "true")).toEqual({ status: "signed_out" });
    expect(await marked()).toEqual([]);
  });
});
