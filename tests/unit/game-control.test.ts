import type { PGlite } from "@electric-sql/pglite";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ControlCluePanel } from "@/components/control-clue-panel";
import {
  advanceControl,
  advanceEvent,
  doubleEurekaStep,
  enabledControls,
  newerView,
  parseAmount,
  scoreAdjustment,
  sendControl,
  type Controls,
} from "@/lib/game/control";
import { createInitialState, reduceGame, type GameEvent, type GameState } from "@/lib/game/engine";
import { runHostEvent } from "@/lib/game/host-events";
import { claimBuzz, type SessionRepo } from "@/lib/game/store";
import { formatValue } from "@/lib/games/format";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";
import { fakeClient } from "./fake-supabase";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const STAMP = "2026-12-12T00:00:00Z";
const ADA = "00000000-0000-4000-8000-000000000002";
const BO = "00000000-0000-4000-8000-000000000003";

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => {
    const result = reduceGame(current, event);
    if (!result.ok) throw new Error(result.error.message);
    return result.state;
  }, state);
}

function emptyLobby(): GameState {
  const categories = ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
    id: `cat-${position}`,
    game_id: "game-1",
    round: 1 as const,
    position,
    title: "Category",
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`,
      category_id: category.id,
      row,
      value: 100,
      clue_text: "clue",
      answer: "answer",
      is_double_eureka: false,
      image_path: null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: false },
    categories,
    clues,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

const lobby = () =>
  play(
    emptyLobby(),
    { type: "player_joined", playerId: ADA, name: "Ada" },
    { type: "player_joined", playerId: BO, name: "Bo" },
  );
const board = () => play(lobby(), { type: "show_how_to_play" }, { type: "begin_round" });
const clue = () => play(board(), { type: "select_clue", clueId: "cat-0-0" });
const open = () => play(clue(), { type: "open_buzzers" });
const won = () => play(open(), { type: "buzz", playerId: ADA, at: 1 });

const EVENTS: Record<keyof Controls, GameEvent> = {
  start: { type: "show_how_to_play" },
  beginRound: { type: "begin_round" },
  backToLobby: { type: "back_to_lobby" },
  selectClue: { type: "select_clue", clueId: "cat-0-1" },
  openBuzzers: { type: "open_buzzers" },
  closeBuzzers: { type: "close_buzzers" },
  judge: { type: "judge", correct: true },
  skip: { type: "skip_clue" },
  showScoreboard: { type: "show_scoreboard" },
  hideScoreboard: { type: "hide_scoreboard" },
};

describe("enabledControls", () => {
  it.each<[string, () => GameState, (keyof Controls)[]]>([
    ["lobby", lobby, ["start"]],
    ["lobby with no players", emptyLobby, []],
    [
      "lobby after every player was removed",
      () => play(lobby(), { type: "player_removed", playerId: ADA }, { type: "player_removed", playerId: BO }),
      [],
    ],
    ["how to play", () => play(lobby(), { type: "show_how_to_play" }), ["beginRound", "backToLobby"]],
    ["board", board, ["selectClue", "showScoreboard"]],
    ["clue", clue, ["openBuzzers", "skip"]],
    ["buzzers open", open, ["closeBuzzers", "skip"]],
    ["buzz won", won, ["judge", "skip"]],
    [
      "a clue with nobody to buzz",
      () =>
        play(
          board(),
          { type: "player_removed", playerId: ADA },
          { type: "player_removed", playerId: BO },
          { type: "select_clue", clueId: "cat-0-0" },
        ),
      ["skip"],
    ],
    ["round scoreboard", () => play(board(), { type: "show_scoreboard" }), ["hideScoreboard"]],
    ["game over", () => play(board(), { type: "advance_round", force: true }), []],
  ])("matches the engine in %s", (_label, make, expected) => {
    const state = make();
    const controls = enabledControls(state);
    for (const [name, event] of Object.entries(EVENTS) as [keyof Controls, GameEvent][]) {
      expect([name, controls[name]]).toEqual([name, expected.includes(name)]);
      expect([name, reduceGame(state, event).ok]).toEqual([name, expected.includes(name)]);
    }
  });

  it("lets the host judge a Double Eureka! clue once the wager is in", () => {
    const start = board();
    const eureka: GameState = {
      ...start,
      clues: start.clues.map((c) => (c.id === "cat-0-0" ? { ...c, isDoubleEureka: true } : c)),
    };
    const waiting = play(eureka, { type: "select_clue", clueId: "cat-0-0" });
    expect(enabledControls(waiting)).toMatchObject({ judge: false, openBuzzers: false, skip: true });
    const shown = play(
      waiting,
      { type: "choose_picker", playerId: ADA },
      { type: "wager_double_eureka", playerId: ADA, wager: 50 },
    );
    expect(enabledControls(shown)).toMatchObject({ judge: true, openBuzzers: false, skip: true });
  });

  it("reopens buzzers for the others when the buzz holder is removed", () => {
    const state = play(won(), { type: "player_removed", playerId: ADA });
    expect(state.buzz).toBeNull();
    expect(enabledControls(state)).toMatchObject({ judge: false, closeBuzzers: true, skip: true });
  });
});

/** The board with every clue already played. */
const cleared = (state: GameState): GameState => ({
  ...state,
  phase: "round_scoreboard",
  clues: state.clues.map((c) => ({ ...c, played: true })),
});

describe("advanceControl", () => {

  it("offers no way back to the board once the round is cleared", () => {
    const state = cleared(board());
    expect(enabledControls(state).hideScoreboard).toBe(false);
    expect(reduceGame(state, { type: "hide_scoreboard" }).ok).toBe(false);
  });

  it("asks before ending a round with clues left, and only then forces it", () => {
    expect(advanceControl(board())).toEqual({
      label: "End round early",
      early: true,
      confirm: "There are still clues on the board. End round 1 and end the game?",
    });
    expect(advanceControl(cleared(board()))).toEqual({ label: "End game", early: false, confirm: null });
  });

  it("names where the game goes next", () => {
    const base = cleared(board());
    expect(advanceControl({ ...base, roundCount: 2 })?.label).toBe("Next round");
    const final = { ...base, finalRoundEnabled: true, hasFinalClue: true };
    expect(advanceControl(final)?.label).toBe("End game"); // Everyone is on 0.
    const scored = play(final, { type: "adjust_score", playerId: ADA, mode: "set", amount: 100 });
    expect(advanceControl(scored)?.label).toBe("Go to Final Round");
  });

  it("hides the button during a clue and after the game", () => {
    expect(advanceControl(clue())).toBeNull();
    expect(advanceControl(lobby())).toBeNull();
    expect(advanceControl(play(board(), { type: "advance_round", force: true }))).toBeNull();
  });
});

describe("parseAmount", () => {
  it.each<[string, number | null]>([
    ["400", 400],
    [" -400 ", -400],
    ["0", 0],
    ["1000000", 1_000_000],
    ["1000001", null],
    ["", null],
    ["   ", null],
    ["1.5", null],
    ["1e3", null],
    ["0x10", null],
    ["$400", null],
    ["-", null],
  ])("reads %j as %s", (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });
});

describe("scoreAdjustment", () => {
  it.each<["set" | "add" | "subtract", string, "set" | "add", number]>([
    ["set", "-400", "set", -400],
    ["add", "200", "add", 200],
    ["subtract", "200", "add", -200],
    ["subtract", "-200", "add", 200],
  ])("turns %s %s into %s %i", (operation, text, mode, amount) => {
    expect(scoreAdjustment(ADA, operation, text)).toEqual({ type: "adjust_score", playerId: ADA, mode, amount });
  });

  it("sends nothing for an empty box", () => {
    expect(scoreAdjustment(ADA, "set", "")).toBeNull();
  });
});

describe("advanceEvent", () => {
  it("sends nothing when the host declines to end the round early", () => {
    const ask = vi.fn(() => false);
    expect(advanceEvent(advanceControl(board())!, ask)).toBeNull();
    expect(ask).toHaveBeenCalledOnce();
  });

  it("forces an early end once confirmed, and doesn't ask for a cleared board", () => {
    expect(advanceEvent(advanceControl(board())!, () => true)).toEqual({ type: "advance_round", force: true });
    const ask = vi.fn(() => false);
    expect(advanceEvent(advanceControl(cleared(board()))!, ask)).toEqual({ type: "advance_round", force: false });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("newerView", () => {
  it("ignores missing and older views", () => {
    const current = { version: 3 };
    expect(newerView(current, null)).toBe(current);
    expect(newerView(current, { version: 2 })).toBe(current);
    expect(newerView(current, { version: 4 })).toEqual({ version: 4 });
  });
});

describe("sendControl", () => {
  it("shows an error and still reloads when the network fails", async () => {
    const reload = vi.fn(async () => {});
    const outcome = await sendControl(async () => {
      throw new Error("offline");
    }, reload);
    expect(outcome.error).toMatch(/reach the server/);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("warns when the screen could not be reloaded", async () => {
    const outcome = await sendControl(
      async () => ({ ok: true, version: 1 }),
      async () => {
        throw new Error("offline");
      },
    );
    expect(outcome.error).toMatch(/out of date/);
    // Still applied, so a typed amount is cleared and can't be added twice.
    expect(outcome.applied).toBe(true);
  });

  it("passes on the engine's reason", async () => {
    const outcome = await sendControl(
      async () => ({ ok: false, reason: "rejected", code: "wrong_phase", message: "Not now." }),
      async () => {},
    );
    expect(outcome).toEqual({ signedOut: false, applied: false, error: "Not now." });
  });

  it("reports a signed-out host without reloading", async () => {
    const reload = vi.fn(async () => {});
    const outcome = await sendControl(async () => ({ ok: false, reason: "signed_out" }), reload);
    expect(outcome).toEqual({ signedOut: true, applied: false, error: null });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("host controls against the database", () => {
  const HOST = "00000000-0000-4000-8000-00000000000a";
  let db: PGlite;
  let sessionId: string;

  beforeAll(async () => {
    db = await createTestDb();
    await approveEmail(db, "host@example.com");
    await createUser(db, HOST, "host@example.com");
    await actAs(db, HOST);
    const game = await db.query<{ id: string }>(
      "insert into games (name, scheduled_date) values ('Party', '2026-12-28') returning id",
    );
    const session = await db.query<{ id: string }>(
      "insert into live_sessions (game_id, join_code, state) values ($1, 'ABCD', $2) returning id",
      [game.rows[0].id, JSON.stringify(board())],
    );
    sessionId = session.rows[0].id;
    await actAsOwner(db);
  }, 30_000);

  /** The same conditions as supabaseSessionRepo, as SQL. */
  const pgRepo = (): SessionRepo => ({
    async load(id) {
      const { rows } = await db.query<{ state: GameState; version: number }>(
        "select state, version from live_sessions where id = $1",
        [id],
      );
      return { id, gameId: "game-1", status: "in_progress", startedAt: null, ...rows[0] };
    },
    async save(id, expected, patch, phase) {
      const { rows } = await db.query(
        `update live_sessions set state = $3, version = $4
         where id = $1 and version = $2 and ended_at is null
           and ($5::text is null or state->>'phase' = $5)
         returning id`,
        [id, expected, JSON.stringify(patch.state), patch.version, phase ?? null],
      );
      return rows.length === 1;
    },
  });

  it("selects, opens, takes buzzes, judges and skips", async () => {
    const repo = pgRepo();
    const { client } = fakeClient(() => ({}));
    const deps = { repo, publish: async () => {} };
    const host = async (event: GameEvent) => {
      const { version } = (await repo.load(sessionId))!;
      expect(await runHostEvent(client, sessionId, event, version, deps)).toMatchObject({ ok: true });
      return (await repo.load(sessionId))!.state;
    };
    const score = (state: GameState, id: string) => state.players.find((p) => p.id === id)!.score;

    await host({ type: "select_clue", clueId: "cat-0-0" });
    await host({ type: "open_buzzers" });
    await claimBuzz(repo, sessionId, ADA);
    let state = await host({ type: "judge", correct: false });
    expect(state.phase).toBe("buzzers_open");
    expect(score(state, ADA)).toBe(-100);
    expect(await claimBuzz(repo, sessionId, ADA)).toMatchObject({ code: "locked_out" });
    await claimBuzz(repo, sessionId, BO);
    state = await host({ type: "judge", correct: true });
    expect(state.phase).toBe("board");
    expect(score(state, BO)).toBe(100);

    await host({ type: "select_clue", clueId: "cat-0-1" });
    state = await host({ type: "skip_clue" });
    expect(state.phase).toBe("board");
    expect([score(state, ADA), score(state, BO)]).toEqual([-100, 100]);
    expect(state.clues.filter((c) => c.played)).toHaveLength(2);

    // Adjusting works with a clue open, and the change is saved.
    await host({ type: "select_clue", clueId: "cat-0-2" });
    state = await host({ type: "adjust_score", playerId: ADA, mode: "set", amount: -400 });
    expect([state.phase, score(state, ADA)]).toEqual(["clue", -400]);
    state = await host({ type: "adjust_score", playerId: BO, mode: "add", amount: 250 });
    expect(score(state, BO)).toBe(350);
    await host({ type: "skip_clue" });

    // Ending the round early needs force; a 1-round game without a Final Round is then over.
    const { version } = (await repo.load(sessionId))!;
    expect(await runHostEvent(client, sessionId, { type: "advance_round" }, version, deps)).toMatchObject({
      ok: false,
      code: "round_not_complete",
    });
    state = await host({ type: "advance_round", force: true });
    expect(state.phase).toBe("game_over");
    expect([score(state, ADA), score(state, BO)]).toEqual([-400, 350]);
  });
});

describe("Control on a Double Eureka! clue", () => {
  const waiting = () => {
    const start = board();
    return play(
      {
        ...start,
        clues: start.clues.map((c) => (c.id === "cat-0-0" ? { ...c, isDoubleEureka: true } : c)),
      },
      { type: "select_clue", clueId: "cat-0-0" },
    );
  };
  const picked = () => play(waiting(), { type: "choose_picker", playerId: ADA });
  const locked = () => play(picked(), { type: "wager_double_eureka", playerId: ADA, wager: 50 });

  const panel = (state: GameState) => {
    const props: ComponentProps<typeof ControlCluePanel> = {
      category: "Trees",
      value: 100,
      clueText: "clue",
      answer: "answer",
      doubleEureka: doubleEurekaStep(state),
      players: state.players,
      buzzWinner: null,
      buzzersOpen: false,
      controls: enabledControls(state),
      pending: false,
      onOpen: () => {},
      onClose: () => {},
      onPick: () => {},
      onJudge: () => {},
      onSkip: () => {},
    };
    return renderToStaticMarkup(createElement(ControlCluePanel, props)).replace(/<!-- -->/g, "");
  };

  it("is nothing for an ordinary clue, which keeps its buzzers", () => {
    expect(doubleEurekaStep(clue())).toBeNull();
    expect(panel(clue())).toContain("Open buzzers");
  });

  it("asks who picked, with no buzzers and no judging", () => {
    const html = panel(waiting());
    expect(html).toContain("Who picked this clue?");
    expect(html).toContain("Ada");
    expect(html).toContain("Bo");
    expect(html).not.toMatch(/buzzers|Correct|Waiting for wager/i);
    expect(html).toContain("Skip clue");
  });

  it("shows the allowed range while waiting, then a refused wager", () => {
    const state = picked();
    const max = doubleEurekaStep(state)?.maxWager ?? 0;
    expect(max).toBeGreaterThan(0);
    expect(panel(state)).toContain(`Waiting for wager from Ada: $0 to ${formatValue(max)}`);
    expect(panel(state)).not.toContain("not allowed");
    const refused = play(state, { type: "reject_double_eureka_wager", playerId: ADA });
    expect(panel(refused)).toContain("That wager was not allowed");
  });

  it("shows the locked wager and the judge buttons", () => {
    const html = panel(locked());
    expect(html).toContain("Ada wagered $50");
    expect(html).toContain("Correct");
    expect(html).toContain("Incorrect");
    expect(html).not.toMatch(/buzzers|Who picked/i);
  });
});
