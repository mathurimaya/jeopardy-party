import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANSWER_MAX_LENGTH,
  CATEGORY_TITLE_MAX_LENGTH,
  CLUE_TEXT_MAX_LENGTH,
  replaceCategory,
  updateCategoryTitle,
  updateClue,
  updateFinalRound,
  validateText,
} from "@/lib/board/edits";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import type { Database } from "@/lib/types/db";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const { updateCategoryTitleAction, updateClueAction, updateFinalRoundAction, replaceCategoryAction } = await import(
  "@/app/games/[gameId]/edit/actions"
);

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";

let db: PGlite;
const rpcCalls: [name: string, args: Record<string, unknown>][] = [];

/**
 * Just enough of the Supabase client for these functions, running real SQL
 * against the test database as whoever actAs() last chose, so RLS applies.
 */
function client(): SupabaseClient<Database> {
  const from = (table: string) => {
    const where: [column: string, value: unknown][] = [];
    let changes: Record<string, unknown> | null = null;
    let columns = "*";
    const run = async () => {
      const values: unknown[] = [];
      const bind = ([column, value]: [string, unknown]) => `"${column}" = $${values.push(value)}`;
      const set = changes ? Object.entries(changes).map(bind).join(", ") : "";
      const filter = where.length ? ` where ${where.map(bind).join(" and ")}` : "";
      const sql = changes
        ? `update ${table} set ${set}${filter} returning ${columns}`
        : `select ${columns} from ${table}${filter}`;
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
        where.push([column, value]);
        return query;
      },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => run().then(resolve, reject),
    };
    return query;
  };
  /** Calls a database function as the same user, shaping errors like PostgREST (message and SQLSTATE code). */
  const rpc = async (name: string, args: Record<string, unknown>) => {
    rpcCalls.push([name, args]);
    try {
      const { rows } = await db.query(`select public.${name}($1::uuid, $2, $3::jsonb)`, [
        args.p_category_id,
        args.p_title,
        JSON.stringify(args.p_clues),
      ]);
      return { data: rows, error: null };
    } catch (error) {
      const { message, code } = error as { message: string; code?: string };
      return { data: null, error: { message, code } };
    }
  };
  return { from, rpc } as unknown as SupabaseClient<Database>;
}

type ClueRow = { id: string; category_id: string; row: number; value: number; clue_text: string; answer: string };

/** A game owned by HOST_A, with the ids the tests edit. */
let game: { id: string; categoryId: string; otherCategoryId: string; clueId: string };

/** Everything a host could have changed, read as the database owner. */
async function snapshot() {
  await actAsOwner(db);
  const categories = await db.query<{ id: string; title: string }>("select id, title from game_categories order by id");
  const clues = await db.query<ClueRow & { is_double_eureka: boolean }>(
    "select id, category_id, row, value, clue_text, answer, is_double_eureka from game_clues order by id",
  );
  const finals = await db.query<{ category: string; clue_text: string; answer: string }>(
    "select category, clue_text, answer from game_final_rounds",
  );
  return { categories: categories.rows, clues: clues.rows, finalRound: finals.rows[0] };
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const fiveClues = Array.from({ length: 5 }, (_, row) => ({ clueText: ` New clue ${row} `, answer: `New ${row}` }));
const replaceFields = (categoryId: string) =>
  form({
    categoryId,
    title: "Replaced",
    ...Object.fromEntries(
      fiveClues.flatMap((clue, row) => [
        [`clueText${row}`, clue.clueText],
        [`answer${row}`, clue.answer],
      ]),
    ),
  });

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

beforeEach(async () => {
  vi.clearAllMocks();
  rpcCalls.length = 0;
  getSignedInHost.mockResolvedValue({ id: HOST_A, email: null });
  await actAsOwner(db);
  await db.exec("truncate games cascade");
  await actAs(db, HOST_A);
  const board = generateBoard({ rounds: 1, finalRound: true }, createSeededRandom(1));
  const created = await db.query<{ id: string }>(
    "select public.create_game('Test Night', '2026-12-28'::date, 1::smallint, true, $1::uuid, $2::jsonb) as id",
    ["10000000-0000-4000-8000-000000000001", JSON.stringify(board)],
  );
  const categories = await db.query<{ id: string }>("select id from game_categories order by position");
  const [categoryId, otherCategoryId] = categories.rows.map((row) => row.id);
  const clue = await db.query<{ id: string }>("select id from game_clues where category_id = $1 and row = 2", [
    categoryId,
  ]);
  game = { id: created.rows[0].id, categoryId, otherCategoryId, clueId: clue.rows[0].id };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("validateText", () => {
  it.each([CATEGORY_TITLE_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH, ANSWER_MAX_LENGTH])(
    "accepts %i characters and rejects one more",
    (max) => {
      expect(validateText("x".repeat(max), max, "f", "The answer")).toEqual({ ok: true, value: "x".repeat(max) });
      expect(validateText("x".repeat(max + 1), max, "f", "The answer")).toEqual({
        ok: false,
        reason: "invalid",
        field: "f",
        message: `The answer must be ${max} characters or fewer.`,
      });
    },
  );

  it("trims before counting, and allows an empty string", () => {
    expect(validateText("  Paris \n", 5, "f", "A")).toEqual({ ok: true, value: "Paris" });
    expect(validateText("   ", 5, "f", "A")).toEqual({ ok: true, value: "" });
  });

  it("counts an emoji once and a line break once, like char_length", () => {
    expect(validateText("🎉".repeat(5), 5, "f", "A")).toMatchObject({ ok: true });
    expect(validateText("🎉".repeat(6), 5, "f", "A")).toMatchObject({ ok: false });
    expect(validateText("ab\r\ncd", 5, "f", "A")).toEqual({ ok: true, value: "ab\ncd" });
  });

  it.each([undefined, null, 7, ["a"], { toString: () => "a" }, new Blob(["a"])])("rejects the non-string %s", (raw) => {
    expect(validateText(raw, 5, "f", "A")).toMatchObject({ ok: false, message: "A must be text." });
  });

  it("rejects a character the database cannot store", () => {
    expect(validateText("a\0b", 5, "f", "A")).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("saving as the owner", () => {
  it("accepts text at the database limits", async () => {
    const emoji = "🎉".repeat(CATEGORY_TITLE_MAX_LENGTH);
    expect(await updateCategoryTitle(client(), game.categoryId, emoji)).toEqual({ ok: true });
  });

  it("changes only the title of one category", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    expect(await updateCategoryTitle(client(), game.categoryId, "  Capitals  ")).toEqual({ ok: true });
    const after = await snapshot();
    expect(after.categories).toEqual(
      before.categories.map((c) => (c.id === game.categoryId ? { ...c, title: "Capitals" } : c)),
    );
    expect(after.clues).toEqual(before.clues);
  });

  it("changes only the clue and answer of one clue", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    expect(await updateClue(client(), game.clueId, { clueText: " Its capital ", answer: " Paris " })).toEqual({
      ok: true,
    });
    const after = await snapshot();
    expect(after.clues).toEqual(
      before.clues.map((c) => (c.id === game.clueId ? { ...c, clue_text: "Its capital", answer: "Paris" } : c)),
    );
    expect(after.categories).toEqual(before.categories);
  });

  it("replaces one column, keeping values and Double Eureka! flags", async () => {
    // Make sure the replaced column holds a Double Eureka! cell.
    await actAsOwner(db);
    await db.exec("update game_clues set is_double_eureka = false");
    await db.query("update game_clues set is_double_eureka = true where id = $1", [game.clueId]);
    const before = await snapshot();
    expect(before.clues.find((c) => c.id === game.clueId)).toMatchObject({ is_double_eureka: true });
    await actAs(db, HOST_A);
    expect(await replaceCategory(client(), game.categoryId, { title: "Replaced", clues: fiveClues })).toEqual({
      ok: true,
    });
    const after = await snapshot();
    expect(after.clues).toEqual(
      before.clues.map((c) =>
        c.category_id === game.categoryId ? { ...c, clue_text: `New clue ${c.row}`, answer: `New ${c.row}` } : c,
      ),
    );
    expect(after.categories).toEqual(
      before.categories.map((c) => (c.id === game.categoryId ? { ...c, title: "Replaced" } : c)),
    );
  });

  it("saves a column with exactly one database call", async () => {
    await actAs(db, HOST_A);
    expect(await replaceCategory(client(), game.categoryId, { title: " Replaced ", clues: fiveClues })).toEqual({
      ok: true,
    });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("replace_category_content");
    expect(rpcCalls[0][1]).toEqual({
      p_category_id: game.categoryId,
      p_title: "Replaced",
      p_clues: fiveClues.map((_, row) => ({ clue_text: `New clue ${row}`, answer: `New ${row}` })),
    });
  });

  it("makes no database call for invalid input or an id that is not a UUID", async () => {
    await actAs(db, HOST_A);
    const tooLong = { title: "x".repeat(CATEGORY_TITLE_MAX_LENGTH + 1), clues: fiveClues };
    expect(await replaceCategory(client(), game.categoryId, tooLong)).toMatchObject({ reason: "invalid" });
    expect(await replaceCategory(client(), game.categoryId, { title: "T", clues: fiveClues.slice(1) })).toMatchObject({
      reason: "invalid",
    });
    expect(await replaceCategory(client(), "not-a-uuid", { title: "T", clues: fiveClues })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(rpcCalls).toHaveLength(0);
  });

  it("leaves the whole column unchanged when the save fails part-way", async () => {
    const before = await snapshot();
    await actAsOwner(db);
    await db.exec("revoke update on game_clues from authenticated");
    try {
      await actAs(db, HOST_A);
      expect(await replaceCategory(client(), game.categoryId, { title: "Replaced", clues: fiveClues })).toEqual({
        ok: false,
        reason: "failed",
      });
      expect(await snapshot()).toEqual(before);
    } finally {
      await actAsOwner(db);
      await db.exec("grant update on game_clues to authenticated");
    }
  });

  it("changes the Final Round", async () => {
    expect(
      await updateFinalRound(client(), game.id, { category: " Space ", clueText: "A red planet", answer: "Mars" }),
    ).toEqual({ ok: true });
    expect((await snapshot()).finalRound).toEqual({ category: "Space", clue_text: "A red planet", answer: "Mars" });
  });

  it("writes nothing when any part of a new column is invalid", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    const clues = fiveClues.map((clue, row) =>
      row === 4 ? { ...clue, answer: "x".repeat(ANSWER_MAX_LENGTH + 1) } : clue,
    );
    expect(await replaceCategory(client(), game.categoryId, { title: "Replaced", clues })).toMatchObject({
      reason: "invalid",
      field: "answer4",
    });
    expect(await replaceCategory(client(), game.categoryId, { title: "T", clues: fiveClues.slice(1) })).toMatchObject({
      reason: "invalid",
      field: "clues",
    });
    expect(await snapshot()).toEqual(before);
  });

  it("reports an unknown id or a missing Final Round as not found", async () => {
    const notFound = { ok: false, reason: "not_found" };
    expect(await updateCategoryTitle(client(), "not-a-uuid", "T")).toEqual(notFound);
    expect(await updateClue(client(), HOST_B, { clueText: "a", answer: "b" })).toEqual(notFound);
    await db.exec("reset role");
    await db.exec("delete from game_final_rounds");
    await actAs(db, HOST_A);
    expect(await updateFinalRound(client(), game.id, { category: "a", clueText: "b", answer: "c" })).toEqual(notFound);
  });
});

describe("saving as another host", () => {
  it("affects nothing and reports not found", async () => {
    const before = await snapshot();
    await actAs(db, HOST_B);
    const notFound = { ok: false, reason: "not_found" };
    expect(await updateCategoryTitle(client(), game.categoryId, "Mine now")).toEqual(notFound);
    expect(await updateClue(client(), game.clueId, { clueText: "Mine", answer: "now" })).toEqual(notFound);
    expect(await updateFinalRound(client(), game.id, { category: "a", clueText: "b", answer: "c" })).toEqual(notFound);
    expect(await replaceCategory(client(), game.categoryId, { title: "Mine", clues: fiveClues })).toEqual(notFound);
    expect(await snapshot()).toEqual(before);
  });
});

describe("board edit actions", () => {
  const idle = { status: "idle" } as const;
  const all = () =>
    [
      () => updateCategoryTitleAction(idle, form({ categoryId: game.categoryId, title: "Title" })),
      () => updateClueAction(idle, form({ clueId: game.clueId, clueText: "Clue", answer: "Answer" })),
      () => updateFinalRoundAction(idle, form({ gameId: game.id, category: "C", clueText: "Clue", answer: "A" })),
      () => replaceCategoryAction(idle, replaceFields(game.otherCategoryId)),
    ] as const;

  it("saves each kind of edit and refreshes the board pages", async () => {
    // One at a time: they share one database session.
    for (const run of all()) expect(await run()).toEqual({ status: "saved" });
    const after = await snapshot();
    expect(after.categories.find((c) => c.id === game.categoryId)!.title).toBe("Title");
    expect(after.categories.find((c) => c.id === game.otherCategoryId)!.title).toBe("Replaced");
    expect(after.clues.find((c) => c.id === game.clueId)!.answer).toBe("Answer");
    expect(after.finalRound.category).toBe("C");
    expect(revalidatePath).toHaveBeenCalledWith("/games/[gameId]/edit", "page");
  });

  it("refuses a signed-out visitor before writing anything", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    getSignedInHost.mockResolvedValue(null);
    for (const result of await Promise.all(all().map((run) => run()))) expect(result).toEqual({ status: "signed_out" });
    expect(await snapshot()).toEqual(before);
  });

  it("returns a typed not-found error for another host", async () => {
    await actAs(db, HOST_B);
    expect(await updateClueAction(idle, form({ clueId: game.clueId, clueText: "a", answer: "b" }))).toEqual({
      status: "error",
      reason: "not_found",
      message: "That clue couldn't be found.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("names the field that was missing or too long", async () => {
    expect(await updateClueAction(idle, form({ clueId: game.clueId, clueText: "a" }))).toEqual({
      status: "error",
      reason: "invalid",
      field: "answer",
      message: "The answer must be text.",
    });
    expect(await updateCategoryTitleAction(idle, {} as FormData)).toMatchObject({ reason: "invalid" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("reports a database failure without its details, and refreshes", async () => {
    await actAsOwner(db);
    await db.exec("revoke update on game_categories from authenticated");
    try {
      await actAs(db, HOST_A);
      expect(await replaceCategoryAction(idle, replaceFields(game.categoryId))).toEqual({
        status: "error",
        reason: "failed",
        message: "The category couldn't be saved. Please try again.",
      });
      expect(revalidatePath).toHaveBeenCalled();
    } finally {
      await actAsOwner(db);
      await db.exec("grant update on game_categories to authenticated");
    }
  });
});
