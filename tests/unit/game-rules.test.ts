import { describe, expect, it } from "vitest";
import {
  createInitialState,
  isFinalPhase,
  nextReveal,
  reduceGame,
  type EngineErrorCode,
  type GameEvent,
  type GameState,
} from "@/lib/game/engine";
import {
  defaultRevealOrder,
  doubleEurekaWagerCap,
  FINAL_ANSWER_SECONDS,
  isFinalEligible,
  isPermutationOf,
  isValidWager,
  standings,
} from "@/lib/game/rules";

const STAMP = "2026-12-12T00:00:00Z";
/** The Double Eureka! clue; the round's top value is 1000. */
const EUREKA = "cat-0-4";
const DEADLINE = 1_000_000 + FINAL_ANSWER_SECONDS * 1000;

function lobby(options: { finalEnabled?: boolean; finalRow?: boolean } = {}): GameState {
  const { finalEnabled = true, finalRow = true } = options;
  const categories = ([0, 1, 2, 3, 4, 5] as const).map((position) => ({
    id: `cat-${position}`,
    game_id: "game-1",
    round: 1 as const,
    position,
    title: `Category ${position}`,
    created_at: STAMP,
    updated_at: STAMP,
  }));
  const clues = categories.flatMap((category) =>
    ([0, 1, 2, 3, 4] as const).map((row) => ({
      id: `${category.id}-${row}`,
      category_id: category.id,
      row,
      value: (row + 1) * 200,
      clue_text: "clue",
      answer: "answer",
      is_double_eureka: row === 4 && category.position === 0,
      image_path: null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: finalEnabled },
    categories,
    clues,
    finalRound: finalRow ? { id: "final-1" } : null,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

function play(state: GameState, ...events: GameEvent[]): GameState {
  return events.reduce((current, event) => {
    const result = reduceGame(current, event);
    if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
    return result.state;
  }, state);
}

function expectError(state: GameState, event: unknown, code: EngineErrorCode): void {
  const before = JSON.stringify(state);
  const result = reduceGame(state, event as GameEvent);
  expect(result.ok ? "ok" : result.error.code).toBe(code);
  expect(JSON.stringify(state)).toBe(before);
}

const join = (id: string): GameEvent => ({ type: "player_joined", playerId: id, name: id });
const score = (playerId: string, amount: number): GameEvent => ({
  type: "adjust_score",
  playerId,
  mode: "set",
  amount,
});
const remove = (playerId: string): GameEvent => ({ type: "player_removed", playerId });
const pick = (playerId: string): GameEvent => ({ type: "choose_picker", playerId });
const stake = (playerId: string, wager: number): GameEvent => ({
  type: "wager_double_eureka",
  playerId,
  wager,
});
const wager = (playerId: string, amount: number): GameEvent => ({
  type: "final_wager",
  playerId,
  wager: amount,
});
const answer = (playerId: string, text = "Nile", at = DEADLINE): GameEvent => ({
  type: "final_answer",
  playerId,
  answer: text,
  at,
});
const reveal = (playerId: string): GameEvent => ({ type: "reveal_final", playerId });
const judge = (playerId: string, correct: boolean): GameEvent => ({
  type: "judge_final",
  playerId,
  correct,
});
const advance: GameEvent = { type: "advance_round", force: true };

const scoreOf = (state: GameState, id: string) => state.players.find((p) => p.id === id)?.score;

function onBoard(players: string[], options?: Parameters<typeof lobby>[0]): GameState {
  return play(
    lobby(options),
    ...players.map(join),
    { type: "show_how_to_play" },
    { type: "begin_round" },
  );
}

/** A Double Eureka! clue just picked, with ann named. */
function eureka(annScore = 0): GameState {
  return play(
    onBoard(["ann", "bo"]),
    score("ann", annScore),
    { type: "select_clue", clueId: EUREKA },
    pick("ann"),
  );
}

/** The Final Round's category, with the given scores. */
function final(scores: Record<string, number>): GameState {
  const ids = Object.keys(scores);
  return play(onBoard(ids), ...ids.map((id) => score(id, scores[id])), advance);
}

function finalClue(scores: Record<string, number>, wagers: Record<string, number> = {}): GameState {
  return play(
    final(scores),
    { type: "open_final_wagers" },
    ...Object.entries(wagers).map(([id, amount]) => wager(id, amount)),
    { type: "lock_final_wagers" },
    { type: "show_final_clue", deadline: DEADLINE },
  );
}

const locked = (scores: Record<string, number>, wagers?: Record<string, number>) =>
  play(finalClue(scores, wagers), { type: "lock_final_answers" });

describe("rule helpers", () => {
  it("caps a Double Eureka wager at the round top value or a higher score", () => {
    expect(doubleEurekaWagerCap(300, 1000)).toBe(1000);
    expect(doubleEurekaWagerCap(2500, 1000)).toBe(2500);
    expect(doubleEurekaWagerCap(-600, 1000)).toBe(1000);
  });

  it("accepts only whole numbers in range as wagers", () => {
    expect([0, 10].every((value) => isValidWager(value, 10))).toBe(true);
    for (const bad of [-1, 11, 1.5, Number.NaN, Infinity, "5", null, undefined]) {
      expect(isValidWager(bad, 10)).toBe(false);
    }
  });

  it("excludes zero, negative and removed players from the Final Round", () => {
    expect(isFinalEligible({ score: 1, removed: false })).toBe(true);
    expect(isFinalEligible({ score: 0, removed: false })).toBe(false);
    expect(isFinalEligible({ score: -200, removed: false })).toBe(false);
    expect(isFinalEligible({ score: 500, removed: true })).toBe(false);
  });

  it("reveals the lowest score first by default", () => {
    const players = [
      { id: "a", score: 300 },
      { id: "b", score: 100 },
      { id: "c", score: 200 },
    ];
    expect(defaultRevealOrder(players)).toEqual(["b", "c", "a"]);
    expect(players[0].id).toBe("a");
  });

  it("recognises permutations", () => {
    expect(isPermutationOf(["b", "a"], ["a", "b"])).toBe(true);
    for (const bad of [["a"], ["a", "a"], ["a", "c"], ["a", "b", "c"], "ab", null]) {
      expect(isPermutationOf(bad, ["a", "b"])).toBe(false);
    }
  });

  it("makes tied top scores co-winners and leaves removed players out", () => {
    const player = (id: string, value: number, removed = false) => ({
      id,
      name: id,
      score: value,
      removed,
    });
    const table = standings([
      player("a", 100),
      player("b", 500),
      player("c", 500),
      player("gone", 900, true),
    ]);
    expect(table.map((s) => [s.playerId, s.place, s.winner])).toEqual([
      ["b", 1, true],
      ["c", 1, true],
      ["a", 3, false],
    ]);
    expect(standings([])).toEqual([]);
  });
});

describe("Double Eureka!", () => {
  it("waits for the named picker's wager, with no buzzers", () => {
    const state = play(onBoard(["ann", "bo"]), { type: "select_clue", clueId: EUREKA });
    expect(state).toMatchObject({
      phase: "double_eureka_wager",
      activeClueId: EUREKA,
      doubleEureka: { playerId: null, wager: null },
    });
    expectError(state, stake("ann", 0), "no_picker");
    expectError(state, pick("ghost"), "unknown_player");

    const named = play(state, pick("ann"), pick("bo"), pick("ann"));
    expectError(named, stake("bo", 5), "not_picker");
    expectError(named, { type: "open_buzzers" }, "wrong_phase");
    expectError(named, { type: "buzz", playerId: "ann", at: 1 }, "buzzers_closed");
    expectError(named, { type: "judge", correct: true }, "no_buzz_winner");
    const shown = play(named, stake("ann", 5));
    expectError(shown, { type: "open_buzzers" }, "wrong_phase");
    expectError(shown, { type: "buzz", playerId: "bo", at: 1 }, "buzzers_closed");
    expectError(shown, stake("ann", 6), "wrong_phase");
    expectError(shown, pick("bo"), "wrong_phase");
  });

  it.each([
    ["below the top value", 300, 1000],
    ["above the top value", 2500, 2500],
    ["negative", -400, 1000],
  ])("caps the wager when the score is %s", (_name, annScore, cap) => {
    const state = eureka(annScore);
    expect(play(state, stake("ann", cap)).doubleEureka).toEqual({ playerId: "ann", wager: cap });
    expectError(state, stake("ann", cap + 1), "invalid_wager");
  });

  it("refuses negative, fractional and non-number wagers", () => {
    const state = eureka();
    for (const bad of [-1, 1.5, Number.NaN, "100"]) {
      expectError(state, stake("ann", bad as number), "invalid_wager");
    }
    expect(play(state, stake("ann", 0)).phase).toBe("double_eureka_clue");
  });

  it.each([
    [true, 800],
    [false, -800],
  ])("applies the wager to the picker only when correct is %s", (correct, expected) => {
    const state = play(eureka(), stake("ann", 800), { type: "judge", correct });
    expect([scoreOf(state, "ann"), scoreOf(state, "bo")]).toEqual([expected, 0]);
    expect(state).toMatchObject({ phase: "board", activeClueId: null, doubleEureka: null });
    expect(state.clues.find((c) => c.id === EUREKA)?.played).toBe(true);
  });

  it("can be skipped before or after the wager", () => {
    for (const state of [eureka(), play(eureka(), stake("ann", 100))]) {
      const next = play(state, { type: "skip_clue" });
      expect(next).toMatchObject({ phase: "board", doubleEureka: null });
      expect(scoreOf(next, "ann")).toBe(0);
    }
  });

  it("handles a removed picker, and ignores removing anyone else", () => {
    expect(play(eureka(), remove("ann"))).toMatchObject({
      phase: "double_eureka_wager",
      doubleEureka: { playerId: null },
    });
    expectError(play(eureka(), remove("bo")), pick("bo"), "player_removed");
    expect(play(eureka(), remove("bo")).doubleEureka?.playerId).toBe("ann");
    expect(play(eureka(), stake("ann", 5), remove("ann"))).toMatchObject({
      phase: "board",
      doubleEureka: null,
    });
    expect(play(eureka(), stake("ann", 5), remove("bo")).phase).toBe("double_eureka_clue");
  });
});

describe("starting the Final Round", () => {
  it("fixes who is eligible when it starts", () => {
    const state = final({ ann: 100, bo: 0, cy: -200 });
    expect(state.phase).toBe("final");
    expect(state.final?.entries.map((e) => e.playerId)).toEqual(["ann"]);

    const later = play(state, score("bo", 900), join("late"), { type: "open_final_wagers" });
    expectError(later, wager("bo", 1), "not_eligible");
    expectError(later, wager("late", 0), "not_eligible");
  });

  it.each([
    ["it is disabled", { finalEnabled: false }, 100],
    ["the final row is missing", { finalRow: false }, 100],
    ["the single player has nothing", {}, 0],
    ["the single player is negative", {}, -200],
  ])("goes straight to game over when %s", (_name, options, annScore) => {
    const state = play(onBoard(["ann"], options), score("ann", annScore), advance);
    expect(state).toMatchObject({ phase: "game_over", final: null });
  });

  it("goes straight to game over with no players", () => {
    expect(play(onBoard(["ann"]), { type: "player_removed", playerId: "ann" }, advance).phase).toBe("game_over");
  });
});

describe("Final Round", () => {
  it("takes one wager per eligible player, from 0 to their score", () => {
    const state = play(final({ ann: 500, bo: 300 }), { type: "open_final_wagers" });
    for (const bad of [-1, 501, 2.5, "5"]) {
      expectError(state, wager("ann", bad as number), "invalid_wager");
    }
    expectError(state, wager("ghost", 1), "unknown_player");
    expectError(play(state, wager("ann", 500)), wager("ann", 1), "already_submitted");
    expectError(play(state, score("ann", 50)), wager("ann", 51), "invalid_wager");
  });

  it("keeps each step in its own phase", () => {
    const shown = final({ ann: 500 });
    expectError(shown, wager("ann", 1), "wrong_phase");
    expectError(shown, { type: "lock_final_wagers" }, "wrong_phase");
    expectError(shown, { type: "show_final_clue", deadline: DEADLINE }, "wrong_phase");
    expectError(shown, answer("ann"), "wrong_phase");
    expectError(shown, { type: "lock_final_answers" }, "wrong_phase");
    expectError(shown, { type: "set_reveal_order", playerIds: ["ann"] }, "wrong_phase");
    expectError(shown, { type: "start_final_reveal" }, "wrong_phase");
    expectError(shown, judge("ann", true), "wrong_phase");

    const lockedWagers = play(shown, { type: "open_final_wagers" }, { type: "lock_final_wagers" });
    expectError(lockedWagers, wager("ann", 1), "wrong_phase");
    expectError(lockedWagers, { type: "show_final_clue", deadline: Number.NaN }, "invalid_event");
  });

  it("accepts an answer up to the deadline and not after", () => {
    const state = finalClue({ ann: 500 });
    expect(play(state, answer("ann", " Nile ", DEADLINE)).final?.entries[0].answer).toBe("Nile");
    expectError(state, answer("ann", "Nile", DEADLINE + 1), "deadline_passed");
    expectError(state, answer("ann", "Nile", Number.NaN), "invalid_event");
    expectError(play(state, { type: "lock_final_answers" }), answer("ann"), "wrong_phase");
  });

  it("limits answers to 200 characters, once each, from eligible players", () => {
    const state = finalClue({ ann: 500, bo: 0 });
    expect(play(state, answer("ann", "x".repeat(200))).phase).toBe("final_clue");
    expectError(state, answer("ann", "x".repeat(201)), "invalid_answer");
    expectError(state, answer("ann", 7 as unknown as string), "invalid_answer");
    expectError(state, answer("bo"), "not_eligible");
    expectError(play(state, answer("ann")), answer("ann", "other"), "already_submitted");
  });

  it("orders the reveal lowest first and lets the host reorder it", () => {
    const state = locked({ ann: 300, bo: 100, cy: 200 });
    expect(state.final?.revealOrder).toEqual(["bo", "cy", "ann"]);
    const reordered = play(state, { type: "set_reveal_order", playerIds: ["ann", "bo", "cy"] });
    expect(reordered.final?.revealOrder).toEqual(["ann", "bo", "cy"]);
    for (const playerIds of [["ann", "bo"], ["ann", "bo", "bo"], ["ann", "bo", "zed"]]) {
      expectError(state, { type: "set_reveal_order", playerIds }, "invalid_order");
    }
    const revealing = play(reordered, { type: "start_final_reveal" });
    expectError(revealing, { type: "set_reveal_order", playerIds: ["bo", "ann", "cy"] }, "wrong_phase");
  });

  it("applies each wager as it is judged and ends with co-winners", () => {
    let state = play(locked({ ann: 300, bo: 100, cy: 500 }, { ann: 200, bo: 100 }), {
      type: "start_final_reveal",
    });
    expectError(state, judge("ann", true), "not_next_reveal");
    expectError(state, judge("bo", "yes" as unknown as boolean), "invalid_event");
    expect(nextReveal(state)?.playerId).toBe("bo");

    // Nobody can be judged before they are on the TV, nor revealed out of turn.
    expectError(state, judge("bo", false), "not_next_reveal");
    expectError(state, reveal("ann"), "not_next_reveal");
    state = play(state, reveal("bo"), judge("bo", false));
    expect(scoreOf(state, "bo")).toBe(0);
    expectError(state, judge("bo", false), "not_next_reveal");
    state = play(state, reveal("ann"), judge("ann", true));
    expect(state.phase).toBe("final_reveal");
    // cy never wagered, which counts as 0.
    state = play(state, reveal("cy"), judge("cy", false));
    expect(state.phase).toBe("game_over");
    expect(standings(state.players).map((s) => [s.playerId, s.score, s.winner])).toEqual([
      ["ann", 500, true],
      ["cy", 500, true],
      ["bo", 0, false],
    ]);
  });

  it("can be ended early from any of its phases", () => {
    for (const state of [final({ ann: 1 }), finalClue({ ann: 1 }), locked({ ann: 1 })]) {
      expect(isFinalPhase(state.phase)).toBe(true);
      expect(play(state, { type: "finish_game" }).phase).toBe("game_over");
    }
  });

  it("drops a removed player, and ends when nobody is left", () => {
    const two = locked({ ann: 300, bo: 100 });
    const one = play(two, remove("bo"));
    expect(one.final?.revealOrder).toEqual(["ann"]);
    expect(one.phase).toBe("final_answers_locked");
    expect(play(one, remove("ann")).phase).toBe("game_over");

    const judged = play(two, reveal("bo"), judge("bo", true), remove("ann"));
    expect(judged.phase).toBe("game_over");
  });
});

describe("a one-player game", () => {
  it("goes through a Double Eureka! and the Final Round to game over", () => {
    let state = play(
      onBoard(["ann"]),
      { type: "select_clue", clueId: "cat-1-0" },
      { type: "open_buzzers" },
      { type: "buzz", playerId: "ann", at: 1 },
      { type: "judge", correct: true },
      { type: "select_clue", clueId: EUREKA },
      pick("ann"),
      stake("ann", 1000),
      { type: "judge", correct: true },
    );
    expect(scoreOf(state, "ann")).toBe(1200);

    state = play(
      state,
      advance,
      { type: "open_final_wagers" },
      wager("ann", 1200),
      { type: "lock_final_wagers" },
      { type: "show_final_clue", deadline: DEADLINE },
      answer("ann"),
      { type: "lock_final_answers" },
      reveal("ann"),
      judge("ann", true),
    );
    expect(state.phase).toBe("game_over");
    expect(standings(state.players)).toEqual([
      { playerId: "ann", name: "ann", score: 2400, place: 1, winner: true },
    ]);
  });
});
