import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";
const CALL = "select public.create_game($1, $2::date, $3::smallint, $4, $5::uuid, $6::jsonb) as id";

let db: PGlite;

async function createGame(finalRound: boolean, requestId: string): Promise<string> {
  const board = generateBoard({ rounds: 1, finalRound }, createSeededRandom(7));
  const result = await db.query<{ id: string }>(CALL, ["Night", "2026-12-28", 1, finalRound, requestId, JSON.stringify(board)]);
  return result.rows[0].id;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

// The statements updateGameSettings sends, run under row-level security.
describe("game settings statements (PGlite)", () => {
  it("turning Final Round on inserts a clue, then flips the flag, and the board loads with it", async () => {
    await actAs(db, HOST_A);
    const id = await createGame(false, "20000000-0000-4000-8000-000000000001");
    await db.query("insert into game_final_rounds (game_id, category, clue_text, answer) values ($1, 'Space', 'A clue', 'An answer')", [id]);
    const updated = await db.query(
      "update games set name = 'Renamed', scheduled_date = '2027-01-02', final_round_enabled = true where id = $1 returning id",
      [id],
    );
    expect(updated.rows).toHaveLength(1);
    const game = await db.query<{ name: string; final_round_enabled: boolean }>("select name, final_round_enabled from games where id = $1", [id]);
    expect(game.rows[0]).toEqual({ name: "Renamed", final_round_enabled: true });
    const final = await db.query("select category from game_final_rounds where game_id = $1", [id]);
    expect(final.rows).toHaveLength(1);
  });

  it("turning Final Round off keeps the clue row", async () => {
    await actAs(db, HOST_A);
    const id = await createGame(true, "20000000-0000-4000-8000-000000000002");
    await db.query("update games set final_round_enabled = false where id = $1", [id]);
    const final = await db.query("select id from game_final_rounds where game_id = $1", [id]);
    expect(final.rows).toHaveLength(1);
  });

  it("another host can't change the game or add a clue to it", async () => {
    await actAs(db, HOST_A);
    const id = await createGame(false, "20000000-0000-4000-8000-000000000003");
    await actAs(db, HOST_B);
    const updated = await db.query("update games set name = 'Hijacked' where id = $1 returning id", [id]);
    expect(updated.rows).toHaveLength(0);
    await expect(
      db.query("insert into game_final_rounds (game_id, category, clue_text, answer) values ($1, 'x', 'y', 'z')", [id]),
    ).rejects.toThrow();
    await actAsOwner(db);
    const game = await db.query<{ name: string }>("select name from games where id = $1", [id]);
    expect(game.rows[0].name).toBe("Night");
  });
});
