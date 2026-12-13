/**
 * Loading and saving a live session's engine state.
 *
 * Every change is one reducer event written with a conditional update on
 * live_sessions.version, so two requests can never overwrite each other, even
 * on different serverless instances.
 *
 * HOST ONLY data: the state holds every answer. Never return it to the TV or a
 * player.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameId } from "@/lib/games/queries";
import type { Database, Json, LiveSessionRow } from "@/lib/types/db";
import {
  reduceGame,
  type EngineErrorCode,
  type GameEvent,
  type GameState,
  type Phase,
} from "./engine";

export type StoredSession = {
  id: string;
  gameId: string;
  status: LiveSessionRow["status"];
  state: GameState;
  version: number;
  startedAt: string | null;
};

export type SessionPatch = {
  state: GameState;
  version: number;
  status: LiveSessionRow["status"];
  startedAt: string | null;
  /** Only when the session is being ended. */
  endedAt?: string;
};

export type SessionRepo = {
  load(sessionId: string): Promise<StoredSession | null>;
  /**
   * Writes only if the session still has `expectedVersion`, has not ended and,
   * when given, is still in `onlyInPhase`. False means nothing was written.
   */
  save(
    sessionId: string,
    expectedVersion: number,
    patch: SessionPatch,
    onlyInPhase?: Phase,
  ): Promise<boolean>;
};

/**
 * With the request-scoped server client, row-level security limits this to the
 * host's own sessions. With the admin client, the caller must have checked who
 * is asking first.
 */
export function supabaseSessionRepo(supabase: SupabaseClient<Database>): SessionRepo {
  return {
    async load(sessionId) {
      if (!isGameId(sessionId)) return null;
      const { data, error } = await supabase
        .from("live_sessions")
        .select("id, game_id, status, state, version, started_at")
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw new Error(`Could not load the session: ${error.message}`);
      if (!data) return null;
      return {
        id: data.id,
        gameId: data.game_id,
        status: data.status,
        state: data.state as unknown as GameState,
        version: data.version,
        startedAt: data.started_at,
      };
    },

    async save(sessionId, expectedVersion, patch, onlyInPhase) {
      let update = supabase
        .from("live_sessions")
        .update({
          state: patch.state as unknown as Json,
          version: patch.version,
          status: patch.status,
          started_at: patch.startedAt,
          ...(patch.endedAt ? { ended_at: patch.endedAt } : {}),
        })
        .eq("id", sessionId)
        .eq("version", expectedVersion)
        .is("ended_at", null);
      if (onlyInPhase) update = update.filter("state->>phase", "eq", onlyInPhase);
      const { data, error } = await update.select("id");
      if (error) throw new Error(`Could not save the session: ${error.message}`);
      return (data?.length ?? 0) === 1;
    },
  };
}

export type ApplyFailure =
  | { ok: false; reason: "not_found" | "ended" | "stale" | "conflict" }
  | { ok: false; reason: "rejected"; code: EngineErrorCode; message: string };

export type ApplyResult = { ok: true; state: GameState; version: number } | ApplyFailure;

export type ApplyOptions = {
  /**
   * The version the caller was looking at. If the session has moved on, nothing
   * happens ("stale"), so a double click cannot act twice.
   */
  expectedVersion?: number;
  onlyInPhase?: Phase;
  now?: () => Date;
};

const MAX_ATTEMPTS = 5;

/** Applies one event, reloading and trying again if another write got in first. */
export async function applyEvent(
  repo: SessionRepo,
  sessionId: string,
  event: GameEvent,
  { expectedVersion, onlyInPhase, now = () => new Date() }: ApplyOptions = {},
): Promise<ApplyResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const session = await repo.load(sessionId);
    if (!session) return { ok: false, reason: "not_found" };
    if (session.status === "ended") return { ok: false, reason: "ended" };
    if (expectedVersion !== undefined && session.version !== expectedVersion) {
      return { ok: false, reason: "stale" };
    }

    const result = reduceGame(session.state, event);
    if (!result.ok) return { ok: false, reason: "rejected", ...result.error };

    const started = result.state.phase !== "lobby";
    const patch: SessionPatch = {
      state: result.state,
      version: session.version + 1,
      status: started ? "in_progress" : "lobby",
      startedAt: session.startedAt ?? (started ? now().toISOString() : null),
    };
    if (await repo.save(sessionId, session.version, patch, onlyInPhase)) {
      return { ok: true, state: patch.state, version: patch.version };
    }
  }
  return { ok: false, reason: "conflict" };
}

/**
 * The atomic buzz claim: the write only happens while buzzers are still open at
 * the version that was read, so exactly one buzz can win. A loser reloads, sees
 * the winner and is rejected without writing.
 */
export function claimBuzz(
  repo: SessionRepo,
  sessionId: string,
  playerId: string,
  now: () => Date = () => new Date(),
): Promise<ApplyResult> {
  return applyEvent(
    repo,
    sessionId,
    { type: "buzz", playerId, at: now().getTime() },
    { onlyInPhase: "buzzers_open", now },
  );
}

export type AddPlayerResult =
  | { ok: true; playerId: string; version: number }
  | ApplyFailure
  | { ok: false; reason: "device_taken" };

/**
 * Adds a player: the session_players row and the engine player share one id.
 * The caller must already have decided that this request may join, and must
 * call publishSession afterwards.
 */
export async function addPlayer(
  supabase: SupabaseClient<Database>,
  sessionId: string,
  name: string,
  deviceTokenHash: string,
  repo: SessionRepo = supabaseSessionRepo(supabase),
): Promise<AddPlayerResult> {
  if (!isGameId(sessionId)) return { ok: false, reason: "not_found" };
  const { data, error } = await supabase
    .from("session_players")
    .insert({ session_id: sessionId, display_name: name, device_token_hash: deviceTokenHash })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, reason: "device_taken" };
    if (error.code === "23503") return { ok: false, reason: "not_found" };
    throw new Error(`Could not add the player: ${error.message}`);
  }

  const applied = await applyEvent(repo, sessionId, {
    type: "player_joined",
    playerId: data.id,
    name,
  });
  if (applied.ok) return { ok: true, playerId: data.id, version: applied.version };

  // The game would not take them: don't leave an active row behind.
  await markPlayerRemoved(supabase, sessionId, data.id);
  return applied;
}

/** Stops a removed player's device token from being accepted. */
export async function markPlayerRemoved(
  supabase: SupabaseClient<Database>,
  sessionId: string,
  playerId: string,
): Promise<void> {
  const { error } = await supabase
    .from("session_players")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", playerId)
    .eq("session_id", sessionId);
  if (error) throw new Error(`Could not remove the player: ${error.message}`);
}
