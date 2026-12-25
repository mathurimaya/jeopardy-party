/**
 * The live game as a pure reducer: board, buzzers, judging and scoring.
 *
 * No Next.js or Supabase imports, no clock and no randomness, so every rule
 * can be tested on its own. The state is plain JSON, ready to be stored in
 * live_sessions.state.
 *
 * HOST ONLY: GameState holds every answer. Never send it to the TV display or
 * to player phones; they get a stripped-down projection instead.
 *
 * Double Eureka! and the Final Round are phases of the same reducer. Deadlines
 * are timestamps passed in by the caller.
 */
import type {
  GameCategoryRow,
  GameClueRow,
  GameFinalRoundRow,
  GameRow,
} from "@/lib/types/db";
import { namesMatch } from "./names";
import {
  CATEGORIES_PER_ROUND,
  CLUES_PER_ROUND_CATEGORY,
  defaultRevealOrder,
  doubleEurekaWagerCap,
  isFinalEligible,
  isPermutationOf,
  isValidWager,
  MAX_ANSWER_LENGTH,
  MAX_SCORE,
  MIN_DOUBLE_EUREKA_WAGER,
  ROUND_NUMBERS,
  type RoundNumber,
} from "./rules";

export type Phase =
  | "lobby"
  | "how_to_play"
  /** The board of the current round, waiting for the host to pick a clue. */
  | "board"
  /** A clue is showing and buzzers are closed. */
  | "clue"
  | "buzzers_open"
  | "buzz_won"
  /** A Double Eureka! clue is picked; its text stays hidden until the wager is in. */
  | "double_eureka_wager"
  /** The Double Eureka! clue is showing to be answered. No buzzers. */
  | "double_eureka_clue"
  | "round_scoreboard"
  /** The Final Round category is showing. */
  | "final"
  | "final_wagers"
  | "final_wagers_locked"
  | "final_clue"
  | "final_answers_locked"
  | "final_reveal"
  | "game_over";

const FINAL_PHASES: ReadonlySet<Phase> = new Set<Phase>([
  "final",
  "final_wagers",
  "final_wagers_locked",
  "final_clue",
  "final_answers_locked",
  "final_reveal",
]);

/** True while the Final Round is being played. */
export function isFinalPhase(phase: Phase): boolean {
  return FINAL_PHASES.has(phase);
}

export type CategoryState = {
  readonly id: string;
  readonly round: RoundNumber;
  readonly position: number;
  readonly title: string;
};

export type ClueState = {
  readonly id: string;
  readonly categoryId: string;
  readonly round: RoundNumber;
  readonly row: number;
  /** The stored game_clues.value, never recomputed from the row. */
  readonly value: number;
  readonly clueText: string;
  readonly answer: string;
  readonly isDoubleEureka: boolean;
  /**
   * Storage path of the clue picture, or null. Server-side only: projectState
   * never returns it, the TV gets a short-lived signed link instead. Sessions
   * launched before pictures existed have no value (read as null).
   */
  readonly imagePath?: string | null;
  readonly played: boolean;
};

export type PlayerState = {
  readonly id: string;
  readonly name: string;
  /** May be negative. */
  readonly score: number;
  /** Removed players keep their score but can no longer buzz. */
  readonly removed: boolean;
};

export type DoubleEurekaState = {
  /** The player who picked the clue, once the host has named them. */
  readonly playerId: string | null;
  /** Set exactly in the "double_eureka_clue" phase. */
  readonly wager: number | null;
  /** True once the picker sent a wager that was refused, so Control can say so. */
  readonly rejected?: boolean;
};

export type FinalEntry = {
  readonly playerId: string;
  /** Null if the player never sent one; it counts as 0. */
  readonly wager: number | null;
  readonly answer: string | null;
  /** Null until the host has judged the answer. */
  readonly correct: boolean | null;
};

export type FinalState = {
  /** One per eligible player, fixed when the Final Round starts. */
  readonly entries: readonly FinalEntry[];
  /** Answers after this time are refused. Set when the clue is shown. */
  readonly deadline: number | null;
  /** Set once answers are locked. */
  readonly revealOrder: readonly string[];
  /** The player whose answer and wager are on the TV, kept until the next reveal. */
  readonly revealedId?: string | null;
};

export type GameState = {
  readonly gameId: string;
  readonly roundCount: RoundNumber;
  readonly finalRoundEnabled: boolean;
  /** Whether the game has a Final Round clue saved. */
  readonly hasFinalClue: boolean;
  readonly phase: Phase;
  readonly round: RoundNumber;
  readonly categories: readonly CategoryState[];
  readonly clues: readonly ClueState[];
  readonly players: readonly PlayerState[];
  /** Set in the "clue", "buzzers_open", "buzz_won" and Double Eureka! phases. */
  readonly activeClueId: string | null;
  /** Players who already answered the active clue wrongly. */
  readonly lockedOutPlayerIds: readonly string[];
  /** Set exactly in the "buzz_won" phase. `at` is supplied by the caller. */
  readonly buzz: { readonly playerId: string; readonly at: number } | null;
  /** Set exactly in the Double Eureka! phases. */
  readonly doubleEureka: DoubleEurekaState | null;
  /** Set once the Final Round has started. */
  readonly final: FinalState | null;
  /** The host is showing the join QR on the TV. Missing (older sessions) means hidden. */
  readonly showJoinQr?: boolean;
};

/**
 * The phases where the host may put the join QR on the TV: never over a clue or
 * the Final Round, and not in the lobby, which always shows it.
 */
export function canShowJoinQr(phase: Phase): boolean {
  return phase === "how_to_play" || phase === "board" || phase === "round_scoreboard";
}

/** Returns the same object when the QR is already hidden. */
export function hideJoinQr(state: GameState): GameState {
  return state.showJoinQr ? { ...state, showJoinQr: false } : state;
}

export type GameEvent =
  | { readonly type: "player_joined"; readonly playerId: string; readonly name: string }
  | { readonly type: "player_removed"; readonly playerId: string }
  /** lobby -> how_to_play */
  | { readonly type: "show_how_to_play" }
  /** how_to_play -> lobby, for a mis-click on Start */
  | { readonly type: "back_to_lobby" }
  /** The join QR on the TV, for people joining midway. */
  | { readonly type: "show_join_qr" }
  | { readonly type: "hide_join_qr" }
  /** how_to_play -> board */
  | { readonly type: "begin_round" }
  | { readonly type: "select_clue"; readonly clueId: string }
  | { readonly type: "open_buzzers" }
  | { readonly type: "close_buzzers" }
  | { readonly type: "buzz"; readonly playerId: string; readonly at: number }
  /** Judges the buzz winner, or the Double Eureka! answer. */
  | { readonly type: "judge"; readonly correct: boolean }
  /** Names who picked the Double Eureka! clue. */
  | { readonly type: "choose_picker"; readonly playerId: string }
  /** double_eureka_wager -> double_eureka_clue */
  | { readonly type: "wager_double_eureka"; readonly playerId: string; readonly wager: number }
  /** Notes that the picker's wager was refused. Changes no score and no phase. */
  | { readonly type: "reject_double_eureka_wager"; readonly playerId: string }
  /** final -> final_wagers */
  | { readonly type: "open_final_wagers" }
  | { readonly type: "final_wager"; readonly playerId: string; readonly wager: number }
  /** final_wagers -> final_wagers_locked */
  | { readonly type: "lock_final_wagers" }
  /** final_wagers_locked -> final_clue */
  | {
      readonly type: "show_final_clue";
      readonly deadline: number;
      /** The wagers collected from phones, by player id. Set by the server, never a client. */
      readonly wagers?: Readonly<Record<string, number>>;
    }
  | {
      readonly type: "final_answer";
      readonly playerId: string;
      readonly answer: string;
      readonly at: number;
    }
  /** final_clue -> final_answers_locked */
  | { readonly type: "lock_final_answers" }
  | { readonly type: "set_reveal_order"; readonly playerIds: readonly string[] }
  /** final_answers_locked -> final_reveal */
  | { readonly type: "start_final_reveal" }
  /**
   * Puts the next player in the reveal order on the TV. The first one also moves
   * to "final_reveal", which locks the order.
   */
  | { readonly type: "reveal_final"; readonly playerId: string }
  /** Judges the revealed player; the last one ends the game. */
  | { readonly type: "judge_final"; readonly playerId: string; readonly correct: boolean }
  | { readonly type: "skip_clue" }
  | {
      readonly type: "adjust_score";
      readonly playerId: string;
      /** "set" replaces the score; "add" adds the amount (negative subtracts). */
      readonly mode: "set" | "add";
      readonly amount: number;
    }
  | { readonly type: "show_scoreboard" }
  | { readonly type: "hide_scoreboard" }
  /** Next round, Final Round or game over. `force` ends a round early. */
  | { readonly type: "advance_round"; readonly force?: boolean }
  /** Ends the game from any Final Round phase without applying more wagers. */
  | { readonly type: "finish_game" };

export type EngineErrorCode =
  | "invalid_board"
  | "invalid_event"
  | "wrong_phase"
  | "unknown_player"
  | "duplicate_player"
  | "name_taken"
  | "player_removed"
  | "unknown_clue"
  | "clue_not_in_round"
  | "clue_already_played"
  | "no_eligible_players"
  | "buzzers_closed"
  | "already_buzzed"
  | "locked_out"
  | "no_buzz_winner"
  | "invalid_amount"
  | "round_not_complete"
  | "no_picker"
  | "not_picker"
  | "invalid_wager"
  | "invalid_answer"
  | "not_eligible"
  | "already_submitted"
  | "deadline_passed"
  | "invalid_order"
  | "not_next_reveal";

export type EngineError = {
  readonly code: EngineErrorCode;
  readonly message: string;
};

/** On failure there is no new state: the caller keeps the one it had. */
export type EngineResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: EngineError };

export type GameInput = {
  readonly game: Pick<GameRow, "id" | "round_count" | "final_round_enabled">;
  readonly categories: readonly GameCategoryRow[];
  readonly clues: readonly GameClueRow[];
  /** The game_final_rounds row, if one is saved. */
  readonly finalRound?: Pick<GameFinalRoundRow, "id"> | null;
};

function ok(state: GameState): EngineResult {
  return { ok: true, state };
}

function fail(code: EngineErrorCode, message: string): EngineResult {
  return { ok: false, error: { code, message } };
}

/** The lobby state for a game, or "invalid_board" if the rows don't fit together. */
export function createInitialState({
  game,
  categories,
  clues,
  finalRound,
}: GameInput): EngineResult {
  const invalid = (message: string) => fail("invalid_board", message);

  if (!ROUND_NUMBERS.includes(game.round_count)) {
    return invalid("A game has 1 or 2 rounds.");
  }
  const rounds = ROUND_NUMBERS.filter((round) => round <= game.round_count);

  const categoryById = new Map<string, GameCategoryRow>();
  const columns = new Set<string>();
  for (const category of categories) {
    if (category.game_id !== game.id) return invalid("A category belongs to another game.");
    if (!rounds.includes(category.round)) return invalid("A category is in a round the game does not have.");
    const column = `${category.round}:${category.position}`;
    if (categoryById.has(category.id) || columns.has(column)) return invalid("A category appears twice.");
    categoryById.set(category.id, category);
    columns.add(column);
  }

  const clueIds = new Set<string>();
  const cells = new Set<string>();
  const clueStates: ClueState[] = [];
  for (const clue of clues) {
    const category = categoryById.get(clue.category_id);
    if (!category) return invalid("A clue has no category in this game.");
    const cell = `${clue.category_id}:${clue.row}`;
    if (clueIds.has(clue.id) || cells.has(cell)) return invalid("A clue appears twice.");
    if (!Number.isSafeInteger(clue.value)) return invalid("A clue value is not a whole number.");
    clueIds.add(clue.id);
    cells.add(cell);
    clueStates.push({
      id: clue.id,
      categoryId: clue.category_id,
      round: category.round,
      row: clue.row,
      value: clue.value,
      clueText: clue.clue_text,
      answer: clue.answer,
      isDoubleEureka: clue.is_double_eureka,
      imagePath: clue.image_path ?? null,
      played: false,
    });
  }

  const cellsPerRound = CATEGORIES_PER_ROUND * CLUES_PER_ROUND_CATEGORY;
  for (const round of rounds) {
    if (clueStates.filter((clue) => clue.round === round).length !== cellsPerRound) {
      return invalid(`Round ${round} needs ${cellsPerRound} clues.`);
    }
  }

  return ok({
    gameId: game.id,
    roundCount: game.round_count,
    finalRoundEnabled: game.final_round_enabled,
    hasFinalClue: Boolean(finalRound),
    phase: "lobby",
    round: 1,
    categories: categories
      .map(({ id, round, position, title }) => ({ id, round, position, title }))
      .sort((a, b) => a.round - b.round || a.position - b.position),
    clues: clueStates,
    players: [],
    activeClueId: null,
    lockedOutPlayerIds: [],
    buzz: null,
    doubleEureka: null,
    final: null,
  });
}

/** Players who may still buzz on the active clue. */
export function eligiblePlayers(state: GameState): readonly PlayerState[] {
  return state.players.filter(
    (player) => !player.removed && !state.lockedOutPlayerIds.includes(player.id),
  );
}

/** True once every clue on the current round's board has been played. */
export function isRoundComplete(state: GameState): boolean {
  return state.clues.every((clue) => clue.round !== state.round || clue.played);
}

/** Marks the active clue played and returns to the board, or to the scoreboard after the last one. */
function closeClue(state: GameState): GameState {
  const next: GameState = {
    ...state,
    clues: state.clues.map((clue) =>
      clue.id === state.activeClueId ? { ...clue, played: true } : clue,
    ),
    activeClueId: null,
    lockedOutPlayerIds: [],
    buzz: null,
    doubleEureka: null,
  };
  return { ...next, phase: isRoundComplete(next) ? "round_scoreboard" : "board" };
}

function updatePlayer(state: GameState, playerId: string, changes: Partial<PlayerState>): GameState {
  return {
    ...state,
    players: state.players.map((player) =>
      player.id === playerId ? { ...player, ...changes } : player,
    ),
  };
}

/** A removed player leaves the Final Round, which ends if nobody is left to play or reveal. */
function removeFinalist(state: GameState, playerId: string): GameState {
  if (!state.final?.entries.some((entry) => entry.playerId === playerId)) return state;
  const entries = state.final.entries.filter((entry) => entry.playerId !== playerId);
  const revealOrder = state.final.revealOrder.filter((id) => id !== playerId);
  const over =
    entries.length === 0 ||
    (state.phase === "final_reveal" && entries.every((entry) => entry.correct !== null));
  const revealedId = state.final.revealedId === playerId ? null : state.final.revealedId;
  return {
    ...state,
    final: { ...state.final, entries, revealOrder, revealedId },
    phase: over ? "game_over" : state.phase,
  };
}

function removePlayer(state: GameState, playerId: string): GameState {
  let next = updatePlayer(state, playerId, { removed: true });
  if (isFinalPhase(next.phase)) return removeFinalist(next, playerId);
  if (next.activeClueId === null) return next;

  if (next.doubleEureka) {
    if (next.doubleEureka.playerId !== playerId) return next;
    // The clue has been seen, so it is over. Before that, name someone else.
    return next.phase === "double_eureka_clue"
      ? closeClue(next)
      : { ...next, doubleEureka: { playerId: null, wager: null } };
  }

  // The buzz winner left: nobody is answering any more.
  if (next.buzz?.playerId === playerId) {
    next = { ...next, buzz: null, phase: "buzzers_open" };
  }
  if (next.phase === "buzz_won" || eligiblePlayers(next).length > 0) return next;

  // Nobody can buzz. If the players still here have all answered, the clue is
  // over; if there are no players at all, leave it up for the host to skip.
  return next.players.some((player) => !player.removed)
    ? closeClue(next)
    : { ...next, phase: "clue" };
}

/** The highest clue value on the current round's board, as stored. */
export function roundTopValue(state: GameState): number {
  return Math.max(0, ...state.clues.filter((c) => c.round === state.round).map((c) => c.value));
}

/** The Final Round as it starts: who is in is decided now, from the current scores. */
function startFinal(state: GameState): GameState {
  const entries = state.players
    .filter(isFinalEligible)
    .map(({ id }) => ({ playerId: id, wager: null, answer: null, correct: null }));
  if (!state.finalRoundEnabled || !state.hasFinalClue || entries.length === 0) {
    return { ...state, phase: "game_over" };
  }
  return { ...state, phase: "final", final: { entries, deadline: null, revealOrder: [] } };
}

function updateEntry(state: GameState, playerId: string, changes: Partial<FinalEntry>): GameState {
  const final = state.final!;
  return {
    ...state,
    final: {
      ...final,
      entries: final.entries.map((entry) =>
        entry.playerId === playerId ? { ...entry, ...changes } : entry,
      ),
    },
  };
}

/** The first player in the reveal order who has not been judged yet. */
export function nextReveal(state: GameState): FinalEntry | null {
  for (const id of state.final?.revealOrder ?? []) {
    const entry = state.final?.entries.find((e) => e.playerId === id);
    if (entry && entry.correct === null) return entry;
  }
  return null;
}

/** Applies one event. Never throws and never changes the state it was given. */
export function reduceGame(state: GameState, event: GameEvent): EngineResult {
  // Events are built from client requests, so their shape is checked here too.
  if (typeof event !== "object" || event === null) {
    return fail("invalid_event", "That is not a game event.");
  }
  const findPlayer = (id: string) => state.players.find((player) => player.id === id);
  const unknownPlayer = () => fail("unknown_player", "That player is not in this game.");
  const wrongPhase = () =>
    fail("wrong_phase", `"${event.type}" is not possible during "${state.phase}".`);

  switch (event.type) {
    case "player_joined": {
      if (state.phase === "game_over") return wrongPhase();
      if (typeof event.playerId !== "string" || !event.playerId || typeof event.name !== "string") {
        return fail("invalid_event", "A player needs an id and a name.");
      }
      if (findPlayer(event.playerId)) {
        return fail("duplicate_player", "That player has already joined.");
      }
      // Checked here so the version guard also covers two people joining at once.
      if (state.players.some((p) => !p.removed && namesMatch(p.name, event.name))) {
        return fail("name_taken", "Someone already has that name.");
      }
      const player = { id: event.playerId, name: event.name, score: 0, removed: false };
      return ok({ ...state, players: [...state.players, player] });
    }

    case "player_removed": {
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.removed) return fail("player_removed", "That player was already removed.");
      return ok(removePlayer(state, player.id));
    }

    case "show_how_to_play":
      if (state.phase !== "lobby") return wrongPhase();
      if (eligiblePlayers(state).length === 0) {
        return fail("no_eligible_players", "Waiting for players to join.");
      }
      return ok({ ...state, phase: "how_to_play" });

    case "show_join_qr":
      if (!canShowJoinQr(state.phase)) return wrongPhase();
      return ok(state.showJoinQr ? state : { ...state, showJoinQr: true });

    case "hide_join_qr":
      return ok(hideJoinQr(state));

    case "back_to_lobby":
      return state.phase === "how_to_play" ? ok({ ...hideJoinQr(state), phase: "lobby" }) : wrongPhase();

    case "begin_round":
      return state.phase === "how_to_play" ? ok({ ...state, phase: "board" }) : wrongPhase();

    case "select_clue": {
      if (state.phase !== "board") return wrongPhase();
      const clue = state.clues.find((candidate) => candidate.id === event.clueId);
      if (!clue) return fail("unknown_clue", "That clue is not part of this game.");
      if (clue.round !== state.round) {
        return fail("clue_not_in_round", "That clue belongs to another round.");
      }
      if (clue.played) return fail("clue_already_played", "That clue has already been played.");
      // Opening a clue takes the join QR off the TV.
      const picked = hideJoinQr(state);
      return ok(
        clue.isDoubleEureka
          ? {
              ...picked,
              phase: "double_eureka_wager",
              activeClueId: clue.id,
              doubleEureka: { playerId: null, wager: null },
            }
          : { ...picked, phase: "clue", activeClueId: clue.id },
      );
    }

    case "open_buzzers":
      if (state.phase !== "clue") return wrongPhase();
      if (eligiblePlayers(state).length === 0) {
        return fail("no_eligible_players", "There is nobody who can buzz.");
      }
      return ok({ ...state, phase: "buzzers_open" });

    case "close_buzzers":
      return state.phase === "buzzers_open" ? ok({ ...state, phase: "clue" }) : wrongPhase();

    case "buzz": {
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.removed) return fail("player_removed", "That player was removed.");
      if (state.phase === "buzz_won") return fail("already_buzzed", "Someone else buzzed first.");
      if (state.phase !== "buzzers_open") return fail("buzzers_closed", "Buzzers are closed.");
      if (state.lockedOutPlayerIds.includes(player.id)) {
        return fail("locked_out", "That player already answered this clue.");
      }
      if (!Number.isFinite(event.at)) return fail("invalid_event", "A buzz needs a time.");
      return ok({ ...state, phase: "buzz_won", buzz: { playerId: player.id, at: event.at } });
    }

    case "choose_picker": {
      if (state.phase !== "double_eureka_wager") return wrongPhase();
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.removed) return fail("player_removed", "That player was removed.");
      return ok({ ...state, doubleEureka: { playerId: player.id, wager: null } });
    }

    case "wager_double_eureka": {
      if (state.phase !== "double_eureka_wager") return wrongPhase();
      const pickerId = state.doubleEureka?.playerId;
      if (!pickerId) return fail("no_picker", "Choose who picked this clue first.");
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.id !== pickerId) return fail("not_picker", "Only the player who picked can wager.");
      const max = doubleEurekaWagerCap(player.score, roundTopValue(state));
      if (!isValidWager(event.wager, max, MIN_DOUBLE_EUREKA_WAGER)) {
        return fail("invalid_wager", `Wager a whole number from ${MIN_DOUBLE_EUREKA_WAGER} to ${max}.`);
      }
      return ok({
        ...state,
        phase: "double_eureka_clue",
        doubleEureka: { playerId: player.id, wager: event.wager },
      });
    }

    case "reject_double_eureka_wager": {
      if (state.phase !== "double_eureka_wager") return wrongPhase();
      const current = state.doubleEureka;
      if (!current || current.playerId !== event.playerId) {
        return fail("not_picker", "Only the player who picked can wager.");
      }
      // Already noted: refuse, so repeats write nothing.
      if (current.rejected) return fail("invalid_wager", "That refusal is already noted.");
      return ok({ ...state, doubleEureka: { ...current, rejected: true } });
    }

    case "judge": {
      const isDoubleEureka = state.phase === "double_eureka_clue";
      const answeringId = isDoubleEureka ? state.doubleEureka?.playerId : state.buzz?.playerId;
      if ((!isDoubleEureka && state.phase !== "buzz_won") || !answeringId) {
        return fail("no_buzz_winner", "Nobody has buzzed, so there is nothing to judge.");
      }
      if (typeof event.correct !== "boolean") {
        return fail("invalid_event", "Judge with correct or incorrect.");
      }
      const player = findPlayer(answeringId);
      if (!player) return unknownPlayer();
      const clue = state.clues.find((candidate) => candidate.id === state.activeClueId);
      if (!clue) return fail("unknown_clue", "There is no active clue.");

      const stake = isDoubleEureka ? (state.doubleEureka?.wager ?? 0) : clue.value;
      const score = player.score + (event.correct ? stake : -stake);
      const scored = updatePlayer(state, player.id, { score });
      if (event.correct || isDoubleEureka) return ok(closeClue(scored));

      const reopened: GameState = {
        ...scored,
        phase: "buzzers_open",
        buzz: null,
        lockedOutPlayerIds: [...scored.lockedOutPlayerIds, player.id],
      };
      return ok(eligiblePlayers(reopened).length > 0 ? reopened : closeClue(reopened));
    }

    case "skip_clue":
      return state.activeClueId === null ? wrongPhase() : ok(closeClue(state));

    case "adjust_score": {
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (event.mode !== "set" && event.mode !== "add") {
        return fail("invalid_event", "Set the score or add to it.");
      }
      const score = event.mode === "set" ? event.amount : player.score + event.amount;
      if (!Number.isSafeInteger(event.amount) || !Number.isSafeInteger(score)) {
        return fail("invalid_amount", "Scores are whole numbers.");
      }
      // Play can carry a score past the bound; an add may still bring it back.
      const limit = Math.max(MAX_SCORE, Math.abs(player.score));
      if (Math.abs(event.amount) > MAX_SCORE || Math.abs(score) > limit) {
        return fail("invalid_amount", `Scores stay within ${MAX_SCORE.toLocaleString("en-US")} of zero.`);
      }
      return ok(updatePlayer(state, player.id, { score }));
    }

    case "show_scoreboard":
      return state.phase === "board" ? ok({ ...state, phase: "round_scoreboard" }) : wrongPhase();

    case "hide_scoreboard":
      // A finished round has no board to go back to.
      return state.phase === "round_scoreboard" && !isRoundComplete(state)
        ? ok({ ...state, phase: "board" })
        : wrongPhase();

    case "advance_round": {
      if (state.phase !== "board" && state.phase !== "round_scoreboard") return wrongPhase();
      if (!isRoundComplete(state) && event.force !== true) {
        return fail("round_not_complete", "There are still clues on the board.");
      }
      if (state.round < state.roundCount) {
        return ok({ ...state, round: 2, phase: "board" });
      }
      return ok(startFinal(hideJoinQr(state)));
    }

    case "open_final_wagers":
      return state.phase === "final" && state.final
        ? ok({ ...state, phase: "final_wagers" })
        : wrongPhase();

    case "final_wager": {
      if (state.phase !== "final_wagers" || !state.final) return wrongPhase();
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.removed) return fail("player_removed", "That player was removed.");
      const entry = state.final.entries.find((e) => e.playerId === player.id);
      if (!entry) return fail("not_eligible", "That player is sitting out this round.");
      if (entry.wager !== null) return fail("already_submitted", "That wager is already in.");
      // The host may have lowered the score since the round started.
      const max = Math.max(0, player.score);
      if (!isValidWager(event.wager, max)) {
        return fail("invalid_wager", `Wager a whole number from 0 to ${max}.`);
      }
      return ok(updateEntry(state, player.id, { wager: event.wager }));
    }

    case "lock_final_wagers":
      return state.phase === "final_wagers"
        ? ok({ ...state, phase: "final_wagers_locked" })
        : wrongPhase();

    case "show_final_clue":
      if (state.phase !== "final_wagers_locked" || !state.final) return wrongPhase();
      if (!Number.isFinite(event.deadline)) {
        return fail("invalid_event", "The Final Round clue needs a deadline.");
      }
      return ok({
        ...state,
        phase: "final_clue",
        final: {
          ...state.final,
          deadline: event.deadline,
          entries: state.final.entries.map((entry) => ({
            ...entry,
            wager: event.wagers?.[entry.playerId] ?? entry.wager,
          })),
        },
      });

    case "final_answer": {
      if (state.phase !== "final_clue" || !state.final) return wrongPhase();
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (player.removed) return fail("player_removed", "That player was removed.");
      const entry = state.final.entries.find((e) => e.playerId === player.id);
      if (!entry) return fail("not_eligible", "That player is sitting out this round.");
      if (entry.answer !== null) return fail("already_submitted", "That answer is already in.");
      if (!Number.isFinite(event.at)) return fail("invalid_event", "An answer needs a time.");
      if (state.final.deadline === null || event.at > state.final.deadline) {
        return fail("deadline_passed", "Time is up.");
      }
      if (typeof event.answer !== "string" || event.answer.trim().length > MAX_ANSWER_LENGTH) {
        return fail("invalid_answer", `An answer has at most ${MAX_ANSWER_LENGTH} characters.`);
      }
      return ok(updateEntry(state, player.id, { answer: event.answer.trim() }));
    }

    case "lock_final_answers": {
      if (state.phase !== "final_clue" || !state.final) return wrongPhase();
      const finalists = state.players.filter((player) =>
        state.final!.entries.some((entry) => entry.playerId === player.id),
      );
      return ok({
        ...state,
        phase: "final_answers_locked",
        final: { ...state.final, revealOrder: defaultRevealOrder(finalists) },
      });
    }

    case "set_reveal_order": {
      if (state.phase !== "final_answers_locked" || !state.final) return wrongPhase();
      const ids = state.final.entries.map((entry) => entry.playerId);
      if (!isPermutationOf(event.playerIds, ids)) {
        return fail("invalid_order", "List every player in the Final Round exactly once.");
      }
      return ok({ ...state, final: { ...state.final, revealOrder: [...event.playerIds] } });
    }

    case "start_final_reveal":
      return state.phase === "final_answers_locked"
        ? ok({ ...state, phase: "final_reveal" })
        : wrongPhase();

    case "reveal_final": {
      const revealable = state.phase === "final_answers_locked" || state.phase === "final_reveal";
      if (!revealable || !state.final) return wrongPhase();
      const next = nextReveal(state);
      if (!next || next.playerId !== event.playerId) {
        return fail("not_next_reveal", "That player is not the next one to reveal.");
      }
      return ok({
        ...state,
        phase: "final_reveal",
        final: { ...state.final, revealedId: next.playerId },
      });
    }

    case "judge_final": {
      if (state.phase !== "final_reveal" || !state.final) return wrongPhase();
      if (typeof event.correct !== "boolean") {
        return fail("invalid_event", "Judge with correct or incorrect.");
      }
      const next = nextReveal(state);
      const player = findPlayer(event.playerId);
      if (!player) return unknownPlayer();
      if (!next || next.playerId !== player.id || state.final.revealedId !== player.id) {
        return fail("not_next_reveal", "That player is not the one being revealed.");
      }
      const stake = next.wager ?? 0;
      const score = player.score + (event.correct ? stake : -stake);
      const judged = updateEntry(updatePlayer(state, player.id, { score }), player.id, {
        correct: event.correct,
      });
      return ok(nextReveal(judged) ? judged : { ...judged, phase: "game_over" });
    }

    case "finish_game":
      return isFinalPhase(state.phase) ? ok({ ...state, phase: "game_over" }) : wrongPhase();

    default:
      return fail("invalid_event", "Unknown game event.");
  }
}
