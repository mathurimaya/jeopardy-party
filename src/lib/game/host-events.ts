/**
 * Host controls: which events a host may send, then apply and broadcast.
 *
 * Always pass the request-scoped server client, never the admin client:
 * row-level security is what stops one host driving another host's game.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameId } from "@/lib/games/queries";
import type { Database } from "@/lib/types/db";
import { hideJoinQr, type EngineErrorCode, type GameEvent } from "./engine";
import { loadAnsweredPlayers, loadFinalClueText, loadFinalWagers, lockMissingWagers } from "./final-entries";
import { publishSession } from "./public-view";
import { FINAL_ANSWER_SECONDS } from "./rules";
import { applyEvent, markPlayerRemoved, supabaseSessionRepo, type SessionRepo } from "./store";

/** Joining and buzzing are player events, so they are not listed. */
const HOST_EVENTS: ReadonlySet<string> = new Set<GameEvent["type"]>([
  "player_removed",
  "show_how_to_play",
  "back_to_lobby",
  "show_join_qr",
  "hide_join_qr",
  "begin_round",
  "select_clue",
  "open_buzzers",
  "close_buzzers",
  "choose_picker",
  "judge",
  "skip_clue",
  "adjust_score",
  "show_scoreboard",
  "hide_scoreboard",
  "advance_round",
  "open_final_wagers",
  "lock_final_wagers",
  "show_final_clue",
  "lock_final_answers",
  "set_reveal_order",
  "reveal_final",
  "judge_final",
  "finish_game",
]);

/** What a host's browser may send. The server adds the deadline and the wagers. */
export type HostRequest =
  | Exclude<GameEvent, { type: "show_final_clue" }>
  | { readonly type: "show_final_clue" };

export type HostActionResult =
  | { ok: true; version: number }
  | { ok: false; reason: "signed_out" | "invalid" | "not_found" | "ended" | "stale" | "conflict" | "failed" }
  | { ok: false; reason: "rejected"; code: EngineErrorCode; message: string };

export type HostDeps = {
  repo?: SessionRepo;
  publish?: (sessionId: string) => Promise<void>;
  /** The server's clock, in milliseconds. */
  now?: () => number;
};

type Rejection = Extract<HostActionResult, { reason: "rejected" }>;

const rejected = (code: EngineErrorCode, message: string): Rejection => ({
  ok: false,
  reason: "rejected",
  code,
  message,
});

/**
 * The Final Round steps the server has a say in: it stamps the deadline, collects
 * the wagers, and keeps answers open until time is up or every answer is in. Returns the event to
 * apply, or why not. Anything the client put on the event is ignored.
 */
async function prepareFinalEvent(
  supabase: SupabaseClient<Database>,
  repo: SessionRepo,
  sessionId: string,
  type: "show_final_clue" | "lock_final_answers",
  version: number,
  now: () => number,
): Promise<{ event: GameEvent } | Exclude<HostActionResult, { ok: true }>> {
  const session = await repo.load(sessionId);
  if (!session) return { ok: false, reason: "not_found" };
  if (session.status === "ended") return { ok: false, reason: "ended" };
  if (session.version !== version) return { ok: false, reason: "stale" };
  const { phase, final } = session.state;

  if (type === "lock_final_answers") {
    if (phase === "final_clue" && typeof final?.deadline === "number" && now() < final.deadline) {
      // Early only when the stored entries say every finalist still in the game has answered.
      const answered = await loadAnsweredPlayers(supabase, sessionId);
      if (final.entries.length === 0 || !final.entries.every((entry) => answered.has(entry.playerId))) {
        return rejected("wrong_phase", "The countdown is still running.");
      }
    }
    return { event: { type } };
  }

  // Nothing may be written for a session that is not at this step.
  if (phase !== "final_wagers_locked" || !final) {
    return rejected("wrong_phase", "Lock the wagers before showing the clue.");
  }
  if (!(await loadFinalClueText(supabase, session.gameId)).trim()) {
    return rejected("invalid_event", "The Final Round clue is empty. End the game instead.");
  }
  const playerIds = final.entries.map((entry) => entry.playerId);
  await lockMissingWagers(supabase, sessionId, playerIds);
  const wagers = await loadFinalWagers(supabase, sessionId);
  return { event: { type, wagers, deadline: now() + FINAL_ANSWER_SECONDS * 1000 } };
}

/** Arguments come from the client, so nothing about their type is assumed. */
export async function runHostEvent(
  supabase: SupabaseClient<Database>,
  sessionId: unknown,
  event: unknown,
  version: unknown,
  { repo = supabaseSessionRepo(supabase), publish = publishSession, now = Date.now }: HostDeps = {},
): Promise<HostActionResult> {
  if (typeof sessionId !== "string" || !isGameId(sessionId)) return { ok: false, reason: "not_found" };
  if (typeof version !== "number" || !Number.isInteger(version)) return { ok: false, reason: "invalid" };
  const type = typeof event === "object" && event !== null ? (event as { type?: unknown }).type : null;
  if (typeof type !== "string" || !HOST_EVENTS.has(type)) return { ok: false, reason: "invalid" };

  // The reducer validates the rest of the event.
  let hostEvent = event as GameEvent;
  if (type === "show_final_clue" || type === "lock_final_answers") {
    const prepared = await prepareFinalEvent(supabase, repo, sessionId, type, version, now);
    if (!("event" in prepared)) return prepared;
    hostEvent = prepared.event;
  }
  const result = await applyEvent(repo, sessionId, hostEvent, { expectedVersion: version });
  if (!result.ok) return result;

  try {
    if (hostEvent.type === "player_removed") {
      await markPlayerRemoved(supabase, sessionId, hostEvent.playerId);
    }
    // After the phase has moved on, so no late wager can slip in behind the zeros.
    if (hostEvent.type === "lock_final_wagers") {
      const entries = result.state.final?.entries ?? [];
      await lockMissingWagers(supabase, sessionId, entries.map((entry) => entry.playerId));
    }
  } finally {
    // The change is saved either way, so the screens must hear about it.
    await publish(sessionId);
  }
  return { ok: true, version: result.version };
}

/**
 * Ends a session from any phase, which frees its join code. Scores are not kept
 * and the board is untouched. Nothing else runs, so no Final Round wager locking.
 * As with every host step, row-level security limits the write to the owner.
 */
export async function endSession(
  supabase: SupabaseClient<Database>,
  sessionId: unknown,
  version: unknown,
  { repo = supabaseSessionRepo(supabase), publish = publishSession, now = Date.now }: HostDeps = {},
): Promise<HostActionResult> {
  if (typeof sessionId !== "string" || !isGameId(sessionId)) return { ok: false, reason: "not_found" };
  if (typeof version !== "number" || !Number.isInteger(version)) return { ok: false, reason: "invalid" };

  const session = await repo.load(sessionId);
  if (!session) return { ok: false, reason: "not_found" };
  if (session.status === "ended") return { ok: false, reason: "ended" };
  if (session.version !== version) return { ok: false, reason: "stale" };

  const patch = {
    // The code stops working, so the TV must not keep offering it.
    state: hideJoinQr(session.state),
    version: version + 1,
    status: "ended" as const,
    startedAt: session.startedAt,
    endedAt: new Date(now()).toISOString(),
  };
  if (!(await repo.save(sessionId, version, patch))) return { ok: false, reason: "conflict" };
  await publish(sessionId);
  return { ok: true, version: patch.version };
}
