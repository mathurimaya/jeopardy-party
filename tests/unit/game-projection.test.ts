import { describe, expect, it } from "vitest";
import {
  createInitialState,
  reduceGame,
  type GameEvent,
  type GameState,
  type Phase,
} from "@/lib/game/engine";
import { projectState, type FinalProgress, type PublicView } from "@/lib/game/projection";

const STAMP = "2026-12-12T00:00:00Z";
const ANSWER = "SECRET-ANSWER";
const FINAL_ANSWER = "SECRET-FINAL";

function start(): GameState {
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
      clue_text: `TEXT-${category.id}-${row}`,
      answer: `${ANSWER}-${category.id}-${row}`,
      is_double_eureka: row === 4 && category.position === 0,
      image_path: null,
      video_path: null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  );
  const result = createInitialState({
    game: { id: "game-1", round_count: 1, final_round_enabled: true },
    categories,
    clues,
    finalRound: { id: "final-1" },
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

/** One state per phase the engine can be in. */
function everyPhase(): Record<Phase, GameState> {
  const lobby = play(
    start(),
    { type: "player_joined", playerId: "p1", name: "Ada" },
    { type: "player_joined", playerId: "p2", name: "Bo" },
  );
  const howTo = play(lobby, { type: "show_how_to_play" });
  const board = play(howTo, { type: "begin_round" });
  const clue = play(board, { type: "select_clue", clueId: "cat-1-2" });
  const open = play(clue, { type: "open_buzzers" });
  const won = play(open, { type: "buzz", playerId: "p1", at: 1 });
  const afterClue = play(won, { type: "judge", correct: true });
  const scoreboard = play(afterClue, { type: "show_scoreboard" });
  const final = play(scoreboard, { type: "advance_round", force: true });
  const eurekaWager = play(
    board,
    { type: "select_clue", clueId: "cat-0-4" },
    { type: "choose_picker", playerId: "p1" },
  );
  const eurekaClue = play(eurekaWager, { type: "wager_double_eureka", playerId: "p1", wager: 7 });
  const wagers = play(final, { type: "open_final_wagers" });
  const locked = play(
    wagers,
    { type: "final_wager", playerId: "p1", wager: 7 },
    { type: "lock_final_wagers" },
  );
  const finalClue = play(locked, { type: "show_final_clue", deadline: 1000 });
  const answers = play(
    finalClue,
    { type: "final_answer", playerId: "p1", answer: FINAL_ANSWER, at: 1000 },
    { type: "lock_final_answers" },
  );
  const reveal = play(answers, { type: "start_final_reveal" });
  const over = play(final, { type: "finish_game" });
  return {
    double_eureka_wager: eurekaWager,
    double_eureka_clue: eurekaClue,
    final_wagers: wagers,
    final_wagers_locked: locked,
    final_clue: finalClue,
    final_answers_locked: answers,
    final_reveal: reveal,
    lobby,
    how_to_play: howTo,
    board,
    clue,
    buzzers_open: open,
    buzz_won: won,
    round_scoreboard: scoreboard,
    final,
    game_over: over,
  };
}

/** Every key and every string anywhere in the object. */
function walk(value: unknown, keys: string[] = [], strings: string[] = []) {
  if (typeof value === "string") strings.push(value);
  else if (typeof value === "object" && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      keys.push(key);
      walk(child, keys, strings);
    }
  }
  return { keys, strings };
}

// Entries carry an answer here, as a wider row would: it must not come through.
const entries = [
  { player_id: "p1", wager: 7, submitted_at: STAMP, result: null, answer: FINAL_ANSWER },
] as unknown as FinalProgress[];

const project = (state: GameState): PublicView =>
  projectState(state, {
    sessionId: "s1",
    version: 3,
    finalCategory: "Rivers",
    finalEntries: entries,
  });

describe("public projection", () => {
  const states = everyPhase();

  it.each(Object.keys(states) as Phase[])("holds no answers during %s", (phase) => {
    const view = project(states[phase]);
    expect(view.phase).toBe(phase);
    const { keys, strings } = walk(view);
    for (const key of ["answer", "isDoubleEureka", "clues", "clueText", "wager"]) {
      expect(keys).not.toContain(key);
    }
    expect(strings.filter((s) => s.includes(ANSWER) || s.includes(FINAL_ANSWER))).toEqual([]);
  });

  it.each(Object.keys(states) as Phase[])("shows only the active clue's text during %s", (phase) => {
    const texts = walk(project(states[phase])).strings.filter((s) => s.startsWith("TEXT-"));
    const active = ["clue", "buzzers_open", "buzz_won"].includes(phase);
    const eureka = phase === "double_eureka_clue" ? ["TEXT-cat-0-4"] : [];
    expect(texts).toEqual(active ? ["TEXT-cat-1-2"] : eureka);
  });

  it("gives no sign of which unselected cells are Double Eureka!", () => {
    const state = states.board;
    const unflagged = {
      ...state,
      clues: state.clues.map((clue) => ({ ...clue, isDoubleEureka: false })),
    };
    expect(state.clues.some((clue) => clue.isDoubleEureka)).toBe(true);
    expect(project(state)).toEqual(project(unflagged));
    for (const cell of project(state).board.flatMap((category) => category.cells)) {
      expect(Object.keys(cell).sort()).toEqual(["clueId", "played", "row", "value"]);
    }
  });

  it("hides the board until it has been shown", () => {
    expect(project(states.lobby).board).toEqual([]);
    expect(project(states.how_to_play).board).toEqual([]);
    expect(project(states.board).board).toHaveLength(6);
  });

  it("shows the buzz winner, scores and played cells", () => {
    expect(project(states.buzz_won).buzz).toEqual({ playerId: "p1", name: "Ada" });
    const view = project(states.round_scoreboard);
    expect(view.players[0]).toEqual({ id: "p1", name: "Ada", score: 600 });
    expect(view.board[1].cells[2].played).toBe(true);
    expect(view.version).toBe(3);
  });

  it("shows Final Round progress but not an unjudged result", () => {
    expect(project(states.final).final).toEqual({
      category: "Rivers",
      players: [
        { playerId: "p1", name: "Ada", eligible: true, hasWagered: true, hasAnswered: true, result: null },
        { playerId: "p2", name: "Bo", eligible: false, hasWagered: false, hasAnswered: false, result: null },
      ],
    });
    expect(project(states.board).final).toBeNull();
  });

  it("leaves removed players out", () => {
    const state = play(states.board, { type: "player_removed", playerId: "p2" });
    expect(project(state).players.map((p) => p.id)).toEqual(["p1"]);
  });
});

describe("join QR flag", () => {
  const states = everyPhase();

  it("is false for a stored state without the field, and follows it on the board", () => {
    expect(project(states.board).showJoinQr).toBe(false);
    expect(project({ ...states.board, showJoinQr: true }).showJoinQr).toBe(true);
  });

  it("is never true over a clue, the Final Round or the winner", () => {
    for (const state of [states.clue, states.double_eureka_wager, states.final, states.game_over]) {
      expect(project({ ...state, showJoinQr: true }).showJoinQr).toBe(false);
    }
  });

  it("adds one boolean and nothing else", () => {
    const hidden = project(states.board);
    expect(project({ ...states.board, showJoinQr: true })).toEqual({ ...hidden, showJoinQr: true });
  });
});
