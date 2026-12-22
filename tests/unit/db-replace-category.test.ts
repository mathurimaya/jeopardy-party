import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const CREATE = "select public.create_game($1, $2::date, $3::smallint, $4, $5::uuid, $6::jsonb) as id";
const REPLACE = "select public.replace_category_content($1::uuid, $2, $3::jsonb)";

type Clue = { clue_text: string; answer: string };
type Row = { title: string; row: number; value: number; clue_text: string; answer: string; is_double_eureka: boolean };

let db: PGlite;
let categoryId: string;

const newClues = (tag: string): Clue[] =>
  [0, 1, 2, 3, 4].map((row) => ({ clue_text: `${tag} clue ${row}`, answer: `${tag} answer ${row}` }));

async function snapshot(): Promise<Row[]> {
  await actAsOwner(db);
  const result = await db.query<Row>(
    `select c.title, q.row, q.value, q.clue_text, q.answer, q.is_double_eureka
     from game_categories c join game_clues q on q.category_id = c.id
     where c.id = $1 order by q.row`,
    [categoryId],
  );
  return result.rows;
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
  await db.exec("truncate games, game_categories, game_clues, game_final_rounds cascade");
  await actAs(db, HOST_A);
  const board = generateBoard({ rounds: 1, finalRound: false }, createSeededRandom(7));
  await db.query(CREATE, ["Night", "2026-12-28", 1, false, "10000000-0000-4000-8000-000000000001", JSON.stringify(board)]);
  await actAsOwner(db);
  const first = await db.query<{ id: string }>("select id from game_categories where position = 0");
  categoryId = first.rows[0].id;
});

describe("replace_category_content", () => {
  it("updates the title and all five clues, leaving value and Double Eureka! alone", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    await db.query(REPLACE, [categoryId, "New title", JSON.stringify(newClues("new"))]);
    const after = await snapshot();
    expect(after.every((r) => r.title === "New title")).toBe(true);
    expect(after.map((r) => [r.clue_text, r.answer])).toEqual(newClues("new").map((c) => [c.clue_text, c.answer]));
    expect(after.map((r) => [r.row, r.value, r.is_double_eureka])).toEqual(
      before.map((r) => [r.row, r.value, r.is_double_eureka]),
    );
  });

  it("allows empty strings", async () => {
    await actAs(db, HOST_A);
    const blank = newClues("x").map(() => ({ clue_text: "", answer: "" }));
    await db.query(REPLACE, [categoryId, "", JSON.stringify(blank)]);
    const after = await snapshot();
    expect(after.every((r) => r.title === "" && r.clue_text === "" && r.answer === "")).toBe(true);
  });

  it("refuses another host's category and changes nothing (RLS)", async () => {
    const before = await snapshot();
    await actAs(db, HOST_B);
    await expect(db.query(REPLACE, [categoryId, "Hijack", JSON.stringify(newClues("b"))])).rejects.toThrow(/not found/i);
    expect(await snapshot()).toEqual(before);
  });

  it("raises for a category that does not exist", async () => {
    await actAs(db, HOST_A);
    await expect(
      db.query(REPLACE, ["20000000-0000-4000-8000-000000000000", "T", JSON.stringify(newClues("z"))]),
    ).rejects.toThrow(/not found/i);
  });

  it("rolls the title back when a clue row is missing", async () => {
    await actAsOwner(db);
    await db.query("delete from game_clues where category_id = $1 and row = 3", [categoryId]);
    const before = await snapshot();
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [categoryId, "Half", JSON.stringify(newClues("h"))])).rejects.toThrow(/row 3 not found/i);
    expect(await snapshot()).toEqual(before);
  });

  it("rolls back everything when a too-long clue fails the length check", async () => {
    const before = await snapshot();
    const clues = newClues("long");
    clues[4].clue_text = "x".repeat(501);
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [categoryId, "Changed", JSON.stringify(clues)])).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it("rolls the title back when the title is too long", async () => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [categoryId, "t".repeat(101), JSON.stringify(newClues("t"))])).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it.each([4, 6, 0])("refuses %i clues", async (n) => {
    const before = await snapshot();
    await actAs(db, HOST_A);
    const clues = Array.from({ length: n }, (_, i) => ({ clue_text: `c${i}`, answer: `a${i}` }));
    await expect(db.query(REPLACE, [categoryId, "T", JSON.stringify(clues)])).rejects.toThrow(/exactly 5 clues/);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses clues that are not an array", async () => {
    await actAs(db, HOST_A);
    await expect(db.query(REPLACE, [categoryId, "T", JSON.stringify({ a: 1 })])).rejects.toThrow(/exactly 5 clues/);
  });

  it("grants execute to authenticated only", async () => {
    await actAsAnon(db);
    await expect(db.query(REPLACE, [categoryId, "T", JSON.stringify(newClues("a"))])).rejects.toThrow(/permission denied/i);
    await actAsOwner(db);
    const acl = await db.query<{ proacl: string }>(
      "select proacl::text as proacl from pg_proc where proname = 'replace_category_content'",
    );
    expect(acl.rows[0].proacl).toContain("authenticated=X");
    expect(acl.rows[0].proacl).not.toMatch(/(^|[{,])=X/);
    expect(acl.rows[0].proacl).not.toContain("anon=");
  });

  it("is security invoker with a pinned search_path", async () => {
    await actAsOwner(db);
    const fn = await db.query<{ prosecdef: boolean; proconfig: string[] }>(
      "select prosecdef, proconfig from pg_proc where proname = 'replace_category_content'",
    );
    expect(fn.rows[0].prosecdef).toBe(false);
    expect(fn.rows[0].proconfig).toContain('search_path=""');
  });
});
