import { describe, expect, it } from "vitest";
import {
  createInitialState,
  eligiblePlayers,
  isRoundComplete,
  reduceGame,
  type EngineErrorCode,
  type EngineResult,
  type GameEvent,
  type GameInput,
  type GameState,
} from "@/lib/game/engine";

const STAMP = "2026-12-12T00:00:00Z";

/** A full board. Values deliberately differ from ROUND_VALUES: stored values win. */
function input(rounds: 1 | 2 = 1, finalRound = false): GameInput {
  const roundList = rounds === 2 ? ([1, 2] as const) : ([1] as const);
  const categories = roundList.flatMap((round) =>
    ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
      id: `cat-${round}-${position}`,
      game_id: "game-1",
      round,
      position,
      title: `Category ${round}.${position}`,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`,
      category_id: category.id,
      row,
      value: (row + 1) * 10 * category.round,
      clue_text: "clue",
      answer: "answer",
      is_double_eureka: row === 4 && category.position === 0,
      image_path: null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  return {
    game: { id: "game-1", round_count: rounds, final_round_enabled: finalRound },
    categories,
    clues,
    finalRound: finalRound ? { id: "final-1" } : null,
  };
}

function unwrap(result: EngineResult): GameState {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.state;
}

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => unwrap(reduceGame(current, event)), state);
}

function expectError(state: GameState, event: unknown, code: EngineErrorCode): void {
  const before = JSON.stringify(state);
  const result = reduceGame(state, event as GameEvent);
  expect(result.ok ? "ok" : result.error.code).toBe(code);
  expect(JSON.stringify(state)).toBe(before);
}

const join = (playerId: string): GameEvent => ({ type: "player_joined", playerId, name: playerId });
const select = (clueId: string): GameEvent => ({ type: "select_clue", clueId });
const buzz = (playerId: string): GameEvent => ({ type: "buzz", playerId, at: 1000 });
const open: GameEvent = { type: "open_buzzers" };
const right: GameEvent = { type: "judge", correct: true };
const wrong: GameEvent = { type: "judge", correct: false };
const skip: GameEvent = { type: "skip_clue" };

function onBoard(players: string[], rounds: 1 | 2 = 1, finalRound = false): GameState {
  return play(
    unwrap(createInitialState(input(rounds, finalRound))),
    ...players.map(join),
    { type: "show_how_to_play" },
    { type: "begin_round" },
  );
}

/** A clue of value 20 showing, with buzzers open. */
function openClue(players: string[]): GameState {
  return play(onBoard(players), select("cat-1-0-1"), open);
}

const scoreOf = (state: GameState, id: string) => state.players.find((p) => p.id === id)?.score;
const isPlayed = (state: GameState, id: string) => state.clues.find((c) => c.id === id)?.played;

describe("createInitialState", () => {
  it("builds a lobby from the game rows, using the stored values", () => {
    const state = unwrap(createInitialState(input(2, true)));
    expect(state).toMatchObject({ phase: "lobby", round: 1, roundCount: 2, players: [] });
    expect(state.categories).toHaveLength(12);
    expect(state.clues).toHaveLength(60);
    expect(state.clues.find((c) => c.id === "cat-2-3-4")).toMatchObject({
      value: 100,
      played: false,
      answer: "answer",
    });
    expect(state.clues.filter((c) => c.isDoubleEureka)).toHaveLength(2);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  const base = input();
  const [firstCategory, ...otherCategories] = base.categories;
  const [firstClue, ...otherClues] = base.clues;
  const badInputs: [string, string, GameInput][] = [
    ["a bad round count", "1 or 2 rounds", { ...base, game: { ...base.game, round_count: 3 as 1 } }],
    ["another game's category", "another game", { ...base, categories: [{ ...firstCategory, game_id: "x" }, ...otherCategories] }],
    ["a round the game does not have", "a round the game does not have", { ...base, categories: [{ ...firstCategory, round: 2 }, ...otherCategories] }],
    ["a repeated category", "category appears twice", { ...base, categories: [...base.categories, firstCategory] }],
    ["a clue with no category", "no category", { ...base, clues: [{ ...firstClue, category_id: "x" }, ...otherClues] }],
    ["a repeated clue", "clue appears twice", { ...base, clues: [...base.clues, firstClue] }],
    ["a fractional value", "whole number", { ...base, clues: [{ ...firstClue, value: 1.5 }, ...otherClues] }],
    ["a missing clue", "Round 1 needs 30", { ...base, clues: otherClues }],
    ["a missing second round", "Round 2 needs 30", { ...base, game: { ...base.game, round_count: 2 } }],
  ];

  it.each(badInputs)("rejects %s", (_name, message, bad) => {
    const result = createInitialState(bad);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_board", message: expect.stringContaining(message) },
    });
  });
});

describe("players", () => {
  it("lets a player join late at zero and refuses the same id twice", () => {
    const state = play(openClue(["ann"]), join("bo"));
    expect(scoreOf(state, "bo")).toBe(0);
    expect(eligiblePlayers(state)).toHaveLength(2);
    expectError(state, join("bo"), "duplicate_player");
    expectError(state, { type: "player_joined", playerId: "", name: "x" }, "invalid_event");
  });

  it("refuses joining after the game is over", () => {
    const state = play(onBoard(["ann"]), { type: "advance_round", force: true });
    expectError(state, join("late"), "wrong_phase");
  });

  it("keeps a removed player's score and refuses removing them again", () => {
    const state = play(
      onBoard(["ann"]),
      { type: "adjust_score", playerId: "ann", mode: "set", amount: 50 },
      { type: "player_removed", playerId: "ann" },
    );
    expect(state.players[0]).toMatchObject({ removed: true, score: 50 });
    expectError(state, { type: "player_removed", playerId: "ann" }, "player_removed");
    expectError(state, { type: "player_removed", playerId: "ghost" }, "unknown_player");
  });

  it("reopens buzzers when the buzz winner is removed", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), { type: "player_removed", playerId: "ann" });
    expect(state).toMatchObject({ phase: "buzzers_open", buzz: null });
  });

  it("keeps the buzz winner when someone else is removed", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), { type: "player_removed", playerId: "bo" });
    expect(state).toMatchObject({ phase: "buzz_won", buzz: { playerId: "ann" } });
  });

  it("closes the clue when everyone left has already answered", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), wrong, {
      type: "player_removed",
      playerId: "bo",
    });
    expect(state).toMatchObject({ phase: "board", activeClueId: null });
    expect(isPlayed(state, "cat-1-0-1")).toBe(true);
  });

  it("leaves the clue up to be skipped when no players remain", () => {
    const state = play(openClue(["ann"]), { type: "player_removed", playerId: "ann" });
    expect(state.phase).toBe("clue");
    expect(isPlayed(state, "cat-1-0-1")).toBe(false);
    expectError(state, open, "no_eligible_players");
    expect(play(state, skip).phase).toBe("board");
  });

  it("works with zero players: clues can be shown and skipped, not buzzed", () => {
    const state = play(onBoard(["ann"]), { type: "player_removed", playerId: "ann" }, select("cat-1-0-0"));
    expectError(state, open, "no_eligible_players");
    expectError(state, buzz("bo"), "unknown_player");
    expect(isPlayed(play(state, skip), "cat-1-0-0")).toBe(true);
  });
});

describe("leaving the lobby", () => {
  const start = { type: "show_how_to_play" } as const;
  const lobbyState = () => unwrap(createInitialState(input(1, false)));

  it("is refused with no players, including when the only one was removed", () => {
    expectError(lobbyState(), start, "no_eligible_players");
    expectError(play(lobbyState(), join("ann"), { type: "player_removed", playerId: "ann" }), start, "no_eligible_players");
  });

  it("works with one player", () => {
    expect(play(lobbyState(), join("ann"), start).phase).toBe("how_to_play");
  });

  const back = { type: "back_to_lobby" } as const;

  it("goes back from how to play with the players kept, and can start again", () => {
    const started = play(lobbyState(), join("ann"), join("bo"), start);
    const returned = play(started, back);
    expect(returned).toEqual({ ...started, phase: "lobby" });
    expect(play(returned, start).phase).toBe("how_to_play");
  });

  it("goes back even if every player was removed meanwhile", () => {
    const state = play(lobbyState(), join("ann"), start, { type: "player_removed", playerId: "ann" });
    expect(play(state, back).phase).toBe("lobby");
  });

  it("refuses Back from every other phase, including a second Back", () => {
    expectError(play(lobbyState(), join("ann")), back, "wrong_phase");
    expectError(play(lobbyState(), join("ann"), start, back), back, "wrong_phase");
    expectError(onBoard(["ann"]), back, "wrong_phase");
    expectError(play(onBoard(["ann"]), select("cat-1-0-0")), back, "wrong_phase");
  });
});

describe("choosing a clue", () => {
  it("refuses unknown, played and other-round clues", () => {
    const state = play(onBoard(["ann"], 2), select("cat-1-0-0"), skip);
    expectError(state, select("nope"), "unknown_clue");
    expectError(state, select("cat-1-0-0"), "clue_already_played");
    expectError(state, select("cat-2-0-0"), "clue_not_in_round");
  });
});

describe("buzzing", () => {
  it("gives the clue to the first buzz and ignores later ones", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"));
    expect(state.buzz).toEqual({ playerId: "ann", at: 1000 });
    expectError(state, buzz("bo"), "already_buzzed");
    expectError(state, buzz("ann"), "already_buzzed");
  });

  it("ignores buzzes while buzzers are closed", () => {
    const shown = play(onBoard(["ann"]), select("cat-1-0-1"));
    expectError(shown, buzz("ann"), "buzzers_closed");
    expectError(onBoard(["ann"]), buzz("ann"), "buzzers_closed");
    expectError(play(shown, open, { type: "close_buzzers" }), buzz("ann"), "buzzers_closed");
  });

  it("refuses unknown and removed players, and a buzz without a time", () => {
    const state = play(openClue(["ann", "bo"]), { type: "player_removed", playerId: "bo" });
    expectError(state, buzz("ghost"), "unknown_player");
    expectError(state, buzz("bo"), "player_removed");
    expectError(state, { type: "buzz", playerId: "ann" }, "invalid_event");
  });
});

describe("judging", () => {
  it("adds the value for a correct answer and closes the clue", () => {
    const state = play(openClue(["ann"]), buzz("ann"), right);
    expect(scoreOf(state, "ann")).toBe(20);
    expect(state).toMatchObject({ phase: "board", activeClueId: null, buzz: null });
    expect(isPlayed(state, "cat-1-0-1")).toBe(true);
  });

  it("subtracts for a wrong answer and reopens without that player", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), wrong);
    expect(scoreOf(state, "ann")).toBe(-20);
    expect(state).toMatchObject({ phase: "buzzers_open", buzz: null, lockedOutPlayerIds: ["ann"] });
    expect(eligiblePlayers(state).map((p) => p.id)).toEqual(["bo"]);
    expectError(state, buzz("ann"), "locked_out");

    const next = play(state, buzz("bo"), right);
    expect(scoreOf(next, "bo")).toBe(20);
    expect(next.lockedOutPlayerIds).toEqual([]);
  });

  it("keeps the lockout when buzzers are closed and reopened", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), wrong, { type: "close_buzzers" }, open);
    expectError(state, buzz("ann"), "locked_out");
  });

  it("closes the clue as played once every player is wrong", () => {
    const state = play(openClue(["ann", "bo"]), buzz("ann"), wrong, buzz("bo"), wrong);
    expect([scoreOf(state, "ann"), scoreOf(state, "bo")]).toEqual([-20, -20]);
    expect(state).toMatchObject({ phase: "board", lockedOutPlayerIds: [] });
    expect(isPlayed(state, "cat-1-0-1")).toBe(true);
  });

  it("refuses judging without a buzz winner or without a true or false", () => {
    expectError(openClue(["ann"]), right, "no_buzz_winner");
    expectError(onBoard(["ann"]), wrong, "no_buzz_winner");
    const won = play(openClue(["ann"]), buzz("ann"));
    expectError(won, { type: "judge", correct: "false" }, "invalid_event");
  });

  it.each([
    ["before buzzers open", play(onBoard(["ann"]), select("cat-1-0-1"))],
    ["with buzzers open", openClue(["ann"])],
    ["after a buzz", play(openClue(["ann"]), buzz("ann"))],
  ])("skips %s with no score change", (_name, state) => {
    const next = play(state, skip);
    expect(scoreOf(next, "ann")).toBe(0);
    expect(next).toMatchObject({ phase: "board", activeClueId: null, buzz: null });
    expect(isPlayed(next, "cat-1-0-1")).toBe(true);
  });
});

describe("manual score adjustment", () => {
  const adjust = (mode: "set" | "add", amount: number): GameEvent => ({
    type: "adjust_score",
    playerId: "ann",
    mode,
    amount,
  });

  it("sets and adds, including below zero", () => {
    const state = play(onBoard(["ann"]), adjust("set", 100), adjust("add", -350));
    expect(scoreOf(state, "ann")).toBe(-250);
    expect(scoreOf(play(state, adjust("set", -5)), "ann")).toBe(-5);
  });

  it("refuses unknown players, fractions, non-numbers and unknown modes", () => {
    const state = onBoard(["ann"]);
    expectError(state, { ...adjust("set", 1), playerId: "ghost" }, "unknown_player");
    expectError(state, adjust("set", 1.5), "invalid_amount");
    expectError(state, adjust("add", Number.NaN), "invalid_amount");
    expectError(state, { ...adjust("add", 1), amount: "5" }, "invalid_amount");
    expectError(play(state, adjust("set", 1_000_000)), adjust("add", 1), "invalid_amount");
    expectError(play(state, adjust("set", -1_000_000)), adjust("add", -1), "invalid_amount");
    expectError(state, adjust("set", 1_000_001), "invalid_amount");
    expectError(play(state, adjust("set", 1_000_000)), adjust("add", -1_000_001), "invalid_amount");
    expectError(state, adjust("set", Number.MAX_SAFE_INTEGER), "invalid_amount");

    const past = { ...state, players: state.players.map((p) => ({ ...p, score: 1_000_500 })) };
    expect(scoreOf(play(past, adjust("add", -100)), "ann")).toBe(1_000_400);
    expectError(past, adjust("add", 1), "invalid_amount");
    expectError(state, { ...adjust("set", 1), mode: "multiply" }, "invalid_event");
  });
});

describe("rounds and phases", () => {
  it("shows and hides the scoreboard mid-round", () => {
    const state = play(onBoard(["ann"]), { type: "show_scoreboard" });
    expect(state.phase).toBe("round_scoreboard");
    expect(play(state, { type: "hide_scoreboard" }).phase).toBe("board");
  });

  it("only advances an unfinished round when forced with true", () => {
    const state = onBoard(["ann"], 2);
    expectError(state, { type: "advance_round" }, "round_not_complete");
    expectError(state, { type: "advance_round", force: "yes" }, "round_not_complete");
    expect(play(state, { type: "advance_round", force: true })).toMatchObject({
      round: 2,
      phase: "board",
    });
  });

  it.each([
    { finalRound: true, phase: "final" },
    { finalRound: false, phase: "game_over" },
  ])("goes to $phase after the last round", ({ finalRound, phase }) => {
    const state = play(
      onBoard(["ann"], 1, finalRound),
      { type: "adjust_score", playerId: "ann", mode: "set", amount: 100 },
      { type: "advance_round", force: true },
    );
    expect(state.phase).toBe(phase);
  });

  it("refuses events in the wrong phase and unknown events", () => {
    const lobby = unwrap(createInitialState(input()));
    for (const event of [
      { type: "begin_round" },
      select("cat-1-0-0"),
      open,
      { type: "close_buzzers" },
      skip,
      { type: "show_scoreboard" },
      { type: "hide_scoreboard" },
      { type: "advance_round", force: true },
      { type: "finish_game" },
    ]) {
      expectError(lobby, event, "wrong_phase");
    }
    expectError(onBoard(["ann"]), { type: "show_how_to_play" }, "wrong_phase");
    expectError(lobby, { type: "reveal_everything" }, "invalid_event");
    expectError(lobby, null, "invalid_event");
  });

  it("plays a full two-round game with one player through every phase", () => {
    let state = onBoard(["ann"], 2, true);
    let expected = 0;

    for (const round of [1, 2] as const) {
      expect(state).toMatchObject({ round, phase: "board" });
      const clues = state.clues.filter((clue) => clue.round === round);
      expect(clues).toHaveLength(30);

      clues.forEach((clue, index) => {
        expect(isRoundComplete(state)).toBe(false);
        state = play(state, select(clue.id));
        if (clue.isDoubleEureka) {
          state = play(
            state,
            { type: "choose_picker", playerId: "ann" },
            { type: "wager_double_eureka", playerId: "ann", wager: 5 },
            right,
          );
          expected += 5;
        } else if (index % 3 === 0) {
          state = play(state, open, buzz("ann"), right);
          expected += clue.value;
        } else if (index % 3 === 1) {
          // The only player is wrong, so the clue closes by itself.
          state = play(state, open, buzz("ann"), wrong);
          expected -= clue.value;
        } else {
          state = play(state, skip);
        }
      });

      expect(isRoundComplete(state)).toBe(true);
      expect(state.phase).toBe("round_scoreboard");
      expectError(state, { type: "hide_scoreboard" }, "wrong_phase");
      if (round === 2 && expected <= 0) {
        state = play(state, { type: "adjust_score", playerId: "ann", mode: "set", amount: 100 });
        expected = 100;
      }
      state = play(state, { type: "advance_round" });
    }

    expect(state.phase).toBe("final");
    state = play(state, { type: "finish_game" });
    expect(state.phase).toBe("game_over");
    expect(scoreOf(state, "ann")).toBe(expected);
  });
});

describe("join QR on the TV", () => {
  const show = { type: "show_join_qr" } as const;
  const hide = { type: "hide_join_qr" } as const;

  it("changes only the flag on show and hide, and showing twice is harmless", () => {
    const board = onBoard(["ann"]);
    const shown = play(board, show);
    expect(shown).toEqual({ ...board, showJoinQr: true });
    expect(play(shown, show)).toBe(shown);
    expect(play(shown, hide)).toEqual({ ...board, showJoinQr: false });
  });

  it("is refused while a clue is open, in the lobby and after the game", () => {
    expectError(openClue(["ann"]), show, "wrong_phase");
    expectError(play(openClue(["ann"]), buzz("ann")), show, "wrong_phase");
    expectError(play(onBoard(["ann"]), select("cat-1-0-4")), show, "wrong_phase");
    expectError(unwrap(createInitialState(input())), show, "wrong_phase");
    expectError(play(onBoard(["ann"]), { type: "advance_round", force: true }), show, "wrong_phase");
  });

  it.each([
    ["a clue", "cat-1-0-1"],
    ["a Double Eureka! clue", "cat-1-0-4"],
  ])("hides when %s is picked", (_label, clueId) => {
    expect(play(onBoard(["ann"]), show, select(clueId)).showJoinQr).toBe(false);
  });

  it("hides when the game moves past the last round", () => {
    const state = play(onBoard(["ann"]), show, { type: "advance_round", force: true });
    expect(state).toMatchObject({ phase: "game_over", showJoinQr: false });
  });

  it("hides on Back to lobby, so Start does not bring it back", () => {
    const lobby = play(unwrap(createInitialState(input())), join("ann"), { type: "show_how_to_play" });
    expect(play(lobby, show, { type: "back_to_lobby" }).showJoinQr).toBe(false);
  });

  it("can be shown on a stored state that has no flag", () => {
    const stored = JSON.parse(JSON.stringify(onBoard(["ann"]))) as GameState;
    expect(stored.showJoinQr).toBeUndefined();
    expect(play(stored, show).showJoinQr).toBe(true);
  });
});
