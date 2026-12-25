/**
 * The control panel's rules, kept out of the components so they can be tested.
 * Pure and safe to import in the browser.
 */
import {
  eligiblePlayers,
  isFinalPhase,
  isRoundComplete,
  roundTopValue,
  type GameEvent,
  type GameState,
} from "./engine";
import type { HostActionResult } from "./host-events";
import { doubleEurekaWagerCap, isFinalEligible, MAX_SCORE } from "./rules";

export type Controls = {
  start: boolean;
  beginRound: boolean;
  backToLobby: boolean;
  selectClue: boolean;
  openBuzzers: boolean;
  closeBuzzers: boolean;
  judge: boolean;
  skip: boolean;
  showScoreboard: boolean;
  hideScoreboard: boolean;
};

/** Which buttons the engine would accept right now. Mirrors reduceGame. */
export function enabledControls(state: GameState): Controls {
  const { phase } = state;
  return {
    start: phase === "lobby" && eligiblePlayers(state).length > 0,
    beginRound: phase === "how_to_play",
    backToLobby: phase === "how_to_play",
    selectClue: phase === "board",
    openBuzzers: phase === "clue" && eligiblePlayers(state).length > 0,
    closeBuzzers: phase === "buzzers_open",
    judge: (phase === "buzz_won" && state.buzz !== null) || phase === "double_eureka_clue",
    skip: state.activeClueId !== null,
    showScoreboard: phase === "board",
    hideScoreboard: phase === "round_scoreboard" && !isRoundComplete(state),
  };
}

/** How long after a new clue shows on Control before its buzzers open, so the TV's zoom (650ms) can finish. */
export const AUTO_OPEN_DELAY_MS = 700;

/**
 * What to do about the clue this tab selected and hasn't opened buzzers for yet.
 * "open" after the delay, "wait" while the clue has not shown up, or "drop" for good.
 */
export function autoOpenStep(state: GameState, selectedClueId: string | null): "open" | "wait" | "drop" {
  if (selectedClueId === null || state.activeClueId === null) return "wait";
  if (state.activeClueId !== selectedClueId) return "drop";
  return enabledControls(state).openBuzzers ? "open" : "drop";
}

/** Where an open Double Eureka! clue stands, for the Control panel. */
export type DoubleEurekaStep = {
  pickerId: string | null;
  /** The locked wager, or null while waiting for it. */
  wager: number | null;
  /** True when the picker's last wager was refused. */
  rejected: boolean;
  /** The most the picker may wager, or null until a picker is named. */
  maxWager: number | null;
};

/** Null unless a Double Eureka! clue is open. */
export function doubleEurekaStep(state: GameState): DoubleEurekaStep | null {
  if (!state.doubleEureka) return null;
  const { playerId, wager, rejected } = state.doubleEureka;
  const picker = state.players.find((player) => player.id === playerId);
  return {
    pickerId: playerId,
    wager,
    rejected: rejected === true,
    maxWager: picker ? doubleEurekaWagerCap(picker.score, roundTopValue(state)) : null,
  };
}

export type AdvanceControl = {
  label: string;
  /** True while clues are left: the event then needs `force`. */
  early: boolean;
  /** What to ask before sending, when ending the round early. */
  confirm: string | null;
};

/** The End round / Next round button, or null when the round can't be ended now. */
export function advanceControl(state: GameState): AdvanceControl | null {
  if (state.phase !== "board" && state.phase !== "round_scoreboard") return null;

  // The same choice the engine makes.
  const next =
    state.round < state.roundCount
      ? { label: "Next round", outcome: "start the next round" }
      : state.finalRoundEnabled && state.hasFinalClue && state.players.some(isFinalEligible)
        ? { label: "Go to Final Round", outcome: "go to the Final Round" }
        : { label: "End game", outcome: "end the game" };

  if (isRoundComplete(state)) return { label: next.label, early: false, confirm: null };
  return {
    label: "End round early",
    early: true,
    confirm: `There are still clues on the board. End round ${state.round} and ${next.outcome}?`,
  };
}

/** A typed score or adjustment, or null unless it is a whole number within range. */
export function parseAmount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return Math.abs(amount) <= MAX_SCORE ? amount : null;
}

/** The event for the Set, Add and Subtract buttons, or null if the typed amount is unusable. */
export function scoreAdjustment(
  playerId: string,
  operation: "set" | "add" | "subtract",
  text: string,
): GameEvent | null {
  const amount = parseAmount(text);
  if (amount === null) return null;
  return {
    type: "adjust_score",
    playerId,
    mode: operation === "set" ? "set" : "add",
    amount: operation === "subtract" ? -amount : amount,
  };
}

/** The event for the round button, or null if the host says no to ending the round early. */
export function advanceEvent(
  advance: AdvanceControl,
  ask: (question: string) => boolean,
): GameEvent | null {
  if (advance.confirm !== null && !ask(advance.confirm)) return null;
  return { type: "advance_round", force: advance.early };
}

/** Answers can arrive out of order: never replace a view with an older one. */
export function newerView<T extends { version: number }>(current: T, next: T | null): T {
  return next && next.version >= current.version ? next : current;
}

/**
 * Whether Control must reload for a new public view. Final Round wagers and
 * answers arrive without a new version, so then the same version counts too.
 */
export function needsReload(
  live: { version: number },
  view: { version: number; state: Pick<GameState, "phase"> },
): boolean {
  return live.version > view.version || (live.version === view.version && isFinalPhase(view.state.phase));
}

export type Finalist = { id: string; name: string; hasWagered: boolean; hasAnswered: boolean };

/** Who is in the Final Round and who sits it out. Holds no amounts and no answers. */
export function finalRoster(
  state: GameState,
  entries: readonly { player_id: string; wager: number | null; submitted_at: string | null }[],
): { finalists: Finalist[]; sittingOut: { id: string; name: string }[] } {
  const finalists: Finalist[] = [];
  const sittingOut: { id: string; name: string }[] = [];
  for (const { id, name, removed } of state.players) {
    if (removed) continue;
    if (!state.final?.entries.some((entry) => entry.playerId === id)) {
      sittingOut.push({ id, name });
      continue;
    }
    const row = entries.find((entry) => entry.player_id === id);
    finalists.push({
      id,
      name,
      hasWagered: row !== undefined && row.wager !== null,
      hasAnswered: row !== undefined && row.submitted_at !== null,
    });
  }
  return { finalists, sittingOut };
}

/** True once every finalist still in the game has sent an answer: the host may then lock early. */
export function allAnswered(finalists: readonly Finalist[]): boolean {
  return finalists.length > 0 && finalists.every((player) => player.hasAnswered);
}

/** `applied` is true once the server has accepted the event, even if the reload then fails. */
export type ControlOutcome = { signedOut: boolean; applied: boolean; error: string | null };

function failureMessage(result: Extract<HostActionResult, { ok: false }>): string {
  switch (result.reason) {
    case "rejected":
      return result.message;
    case "stale":
    case "conflict":
      return "The game changed before that went through. Check the screen and try again.";
    case "ended":
      return "This game session has ended.";
    default:
      return "That didn't work. Please try again.";
  }
}

/**
 * Sends one host control, then reloads the view, failed or not (a request that
 * failed on the way back may still have been applied). A signed-out host is the
 * exception: there is nothing they may reload.
 */
export async function sendControl(
  send: () => Promise<HostActionResult>,
  reload: () => Promise<void>,
): Promise<ControlOutcome> {
  let error: string | null = null;
  let applied = false;
  try {
    const result = await send();
    applied = result.ok;
    if (!result.ok) {
      if (result.reason === "signed_out") return { signedOut: true, applied, error: null };
      error = failureMessage(result);
    }
  } catch {
    error = "Couldn't reach the server. Check your connection and the screen before trying again.";
  }
  try {
    await reload();
  } catch {
    error ??= "The screen may be out of date. Refresh the page.";
  }
  return { signedOut: false, applied, error };
}

export type RevealRow = {
  id: string;
  name: string;
  score: number;
  wager: number;
  /** Empty if they never sent one. */
  answer: string;
  /** Null until judged. */
  correct: boolean | null;
};

/** HOST ONLY: the finalists in reveal order, with what each wagered and typed. */
export function revealRows(
  state: Pick<GameState, "players" | "final">,
  entries: readonly { player_id: string; answer: string }[],
): RevealRow[] {
  const rows: RevealRow[] = [];
  for (const id of state.final?.revealOrder ?? []) {
    const player = state.players.find((p) => p.id === id && !p.removed);
    const entry = state.final?.entries.find((e) => e.playerId === id);
    if (!player || !entry) continue;
    rows.push({
      id,
      name: player.name,
      score: player.score,
      wager: entry.wager ?? 0,
      answer: entries.find((row) => row.player_id === id)?.answer ?? "",
      correct: entry.correct,
    });
  }
  return rows;
}
