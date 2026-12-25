/**
 * The public view of a live session: what the TV and the players' phones may see.
 *
 * Pure and safe to import anywhere. GameState holds every answer, so this copies
 * allowed fields one by one and never spreads an engine object. A new engine
 * field stays private until it is added here on purpose.
 */
import type { SessionFinalEntryRow } from "@/lib/types/db";
import { canShowJoinQr, isFinalPhase, roundTopValue, type GameState, type Phase } from "./engine";
import { doubleEurekaWagerCap, type RoundNumber } from "./rules";

/** The Realtime channel of a session, and the broadcast event sent on it. */
export const sessionChannel = (sessionId: string) => `session:${sessionId}`;
export const SESSION_EVENT = "view";

export type PublicCell = {
  clueId: string;
  row: number;
  value: number;
  played: boolean;
};

export type PublicCategory = { id: string; title: string; cells: PublicCell[] };

export type PublicFinalPlayer = {
  playerId: string;
  name: string;
  /** In the Final Round: decided by the engine when it starts. */
  eligible: boolean;
  hasWagered: boolean;
  hasAnswered: boolean;
  /** Null until the host has judged the answer. */
  result: "correct" | "incorrect" | null;
};

export type PublicReveal = {
  playerId: string;
  name: string;
  /** Empty if they never sent one. */
  answer: string;
  wager: number;
  score: number;
  /** Null until the host has judged the answer. */
  result: "correct" | "incorrect" | null;
};

export type PublicView = {
  sessionId: string;
  version: number;
  phase: Phase;
  round: RoundNumber;
  roundCount: RoundNumber;
  finalRoundEnabled: boolean;
  /** The current round's board. Empty until the board has been shown. */
  board: PublicCategory[];
  /** Text of the clue on screen only, never its answer. */
  currentClue: {
    clueId: string;
    category: string;
    value: number;
    text: string;
    /** A short-lived signed link, only while this clue is on screen and only when the viewer asked for pictures (the TV). Never a storage path. */
    imageUrl?: string;
  } | null;
  buzz: { playerId: string; name: string } | null;
  lockedOutPlayerIds: string[];
  /** The host is showing the join QR. The TV already has the link and code. */
  showJoinQr?: boolean;
  /**
   * Who picked an open Double Eureka! clue, once the host has named them, and the
   * most they may wager while the wager is awaited. Never the wager itself.
   */
  doubleEureka?: { playerId: string; maxWager: number | null };
  players: { id: string; name: string; score: number }[];
  final: {
    category: string;
    players: PublicFinalPlayer[];
    /** The one player being revealed. No one else's answer or wager is ever here. */
    reveal?: PublicReveal;
    /** The Final Round clue, only once the countdown has started. Never its answer. */
    clue?: string;
    /** When answers close, by the server's clock. */
    deadline?: number;
    /** The server's clock when this view was built, to correct the TV's own. */
    serverNow?: number;
  } | null;
};

/** The phases in which the Final Round clue may be on screen. */
export const FINAL_CLUE_PHASES: ReadonlySet<Phase> = new Set<Phase>([
  "final_clue",
  "final_answers_locked",
  "final_reveal",
]);

/** The only Final Round columns the projection needs. No answer text. */
export type FinalProgress = Pick<
  SessionFinalEntryRow,
  "player_id" | "wager" | "submitted_at" | "result"
>;

export type ProjectionContext = {
  sessionId: string;
  version: number;
  finalCategory?: string | null;
  finalEntries?: readonly FinalProgress[];
  finalClue?: string | null;
  /** A signed link to the on-screen clue's picture, already minted by the server. */
  clueImageUrl?: string | null;
  now?: number;
  /** The typed answer of the player being revealed. */
  revealedAnswer?: { playerId: string; answer: string } | null;
};

const resultOf = (correct: boolean | null | undefined) =>
  typeof correct === "boolean" ? (correct ? "correct" : "incorrect") : null;

/** The player on the TV, only during the reveal. */
function revealOf(state: GameState, context: ProjectionContext): PublicReveal | undefined {
  if (state.phase !== "final_reveal") return undefined;
  const id = state.final?.revealedId;
  const entry = state.final?.entries.find((e) => e.playerId === id);
  const player = state.players.find((p) => p.id === id && !p.removed);
  if (!entry || !player) return undefined;
  const typed = context.revealedAnswer;
  return {
    playerId: player.id,
    name: player.name,
    answer: typed?.playerId === player.id ? typed.answer : "",
    wager: entry.wager ?? 0,
    score: player.score,
    result: resultOf(entry.correct),
  };
}

/** The clue the room is looking at. A Double Eureka! clue stays hidden until the wager is in. */
export function onScreenClue(state: GameState) {
  return state.phase === "double_eureka_wager"
    ? undefined
    : state.clues.find((clue) => clue.id === state.activeClueId);
}

export function projectState(state: GameState, context: ProjectionContext): PublicView {
  const hideBoard = state.phase === "lobby" || state.phase === "how_to_play";
  const active = onScreenClue(state);
  const winner = state.players.find((player) => player.id === state.buzz?.playerId);
  const players = state.players.filter((player) => !player.removed);
  const inFinal =
    state.finalRoundEnabled && (isFinalPhase(state.phase) || state.phase === "game_over");
  const reveal = revealOf(state, context);
  const picker = players.find((player) => player.id === state.doubleEureka?.playerId);

  return {
    sessionId: context.sessionId,
    version: context.version,
    phase: state.phase,
    round: state.round,
    roundCount: state.roundCount,
    finalRoundEnabled: state.finalRoundEnabled,
    board: hideBoard
      ? []
      : state.categories
          .filter((category) => category.round === state.round)
          .map((category) => ({
            id: category.id,
            title: category.title,
            cells: state.clues
              .filter((clue) => clue.categoryId === category.id)
              .sort((a, b) => a.row - b.row)
              .map((clue) => ({ clueId: clue.id, row: clue.row, value: clue.value, played: clue.played })),
          })),
    currentClue: active
      ? {
          clueId: active.id,
          category: state.categories.find((c) => c.id === active.categoryId)?.title ?? "",
          value: active.value,
          text: active.clueText,
          ...(context.clueImageUrl ? { imageUrl: context.clueImageUrl } : {}),
        }
      : null,
    buzz: winner ? { playerId: winner.id, name: winner.name } : null,
    lockedOutPlayerIds: [...state.lockedOutPlayerIds],
    showJoinQr: state.showJoinQr === true && canShowJoinQr(state.phase),
    ...(picker
      ? {
          doubleEureka: {
            playerId: picker.id,
            maxWager:
              state.phase === "double_eureka_wager"
                ? doubleEurekaWagerCap(picker.score, roundTopValue(state))
                : null,
          },
        }
      : {}),
    players: players.map((player) => ({ id: player.id, name: player.name, score: player.score })),
    final: inFinal
      ? {
          category: context.finalCategory ?? "",
          ...(FINAL_CLUE_PHASES.has(state.phase) && typeof state.final?.deadline === "number"
            ? {
                clue: context.finalClue ?? "",
                deadline: state.final.deadline,
                serverNow: context.now ?? state.final.deadline,
              }
            : {}),
          ...(reveal ? { reveal } : {}),
          players: players.map((player) => {
            const entry = context.finalEntries?.find((e) => e.player_id === player.id);
            return {
              playerId: player.id,
              name: player.name,
              eligible: state.final?.entries.some((e) => e.playerId === player.id) ?? false,
              hasWagered: entry !== undefined && entry.wager !== null,
              hasAnswered: entry !== undefined && entry.submitted_at !== null,
              // The judged result lives in the engine state, not in the entry row.
              result: resultOf(state.final?.entries.find((e) => e.playerId === player.id)?.correct),
            };
          }),
        }
      : null,
  };
}
