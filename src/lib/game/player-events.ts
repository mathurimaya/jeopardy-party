/**
 * Server entry points for what players do on their phones.
 *
 * Players have no account, so these use the admin client, which bypasses
 * row-level security. Every entry point therefore checks the session id, the
 * player id and the device token before it touches anything else.
 *
 * These are plain server functions, not Server Actions: the player surface
 * wraps them in actions that read the device token from its cookie.
 */
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGameId } from "@/lib/games/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types/db";
import type { EngineErrorCode, Phase } from "./engine";
import { publishSession } from "./public-view";
import { isValidWager, MAX_ANSWER_LENGTH } from "./rules";
import { applyEvent, claimBuzz, supabaseSessionRepo, type SessionRepo, type StoredSession } from "./store";

export type PlayerCredentials = {
  sessionId: unknown;
  playerId: unknown;
  token: unknown;
};

export type PlayerFailureReason =
  | "unknown_player"
  | "not_found"
  | "ended"
  | "stale"
  | "conflict"
  | "rejected"
  | "wrong_phase"
  | "invalid_wager"
  | "invalid_answer"
  | "not_eligible"
  | "already_submitted"
  | "deadline_passed";

export type PlayerEventResult =
  | { ok: true }
  | { ok: false; reason: PlayerFailureReason; code?: EngineErrorCode };

export type PlayerDeps = {
  admin?: SupabaseClient<Database>;
  repo?: SessionRepo;
  publish?: (sessionId: string) => Promise<void>;
};

export const MIN_TOKEN_LENGTH = 16;
export const MAX_TOKEN_LENGTH = 200;

/** What session_players.device_token_hash stores. The join flow must use this. */
export function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function resolve(deps: PlayerDeps) {
  const admin = deps.admin ?? createAdminClient();
  return {
    admin,
    repo: deps.repo ?? supabaseSessionRepo(admin),
    publish: deps.publish ?? ((sessionId: string) => publishSession(sessionId, admin)),
  };
}

/** The verified ids, or null. A wrong id and a wrong token look the same. */
async function verifyPlayer(
  admin: SupabaseClient<Database>,
  { sessionId, playerId, token }: PlayerCredentials,
): Promise<{ sessionId: string; playerId: string } | null> {
  if (typeof sessionId !== "string" || !isGameId(sessionId)) return null;
  if (typeof playerId !== "string" || !isGameId(playerId)) return null;
  if (typeof token !== "string") return null;
  if (token.length < MIN_TOKEN_LENGTH || token.length > MAX_TOKEN_LENGTH) return null;

  const { data, error } = await admin
    .from("session_players")
    .select("device_token_hash")
    .eq("id", playerId)
    .eq("session_id", sessionId)
    .is("removed_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not check the player: ${error.message}`);
  if (!data?.device_token_hash) return null;

  const stored = Buffer.from(data.device_token_hash);
  const given = Buffer.from(hashDeviceToken(token));
  if (stored.length !== given.length || !timingSafeEqual(stored, given)) return null;
  return { sessionId, playerId };
}

const UNKNOWN_PLAYER = { ok: false, reason: "unknown_player" } as const;

/**
 * A buzz. Repeats are harmless: once someone holds the buzz, or buzzers are
 * closed, or the player already answered, nothing is written.
 */
export async function buzz(
  credentials: PlayerCredentials,
  deps: PlayerDeps = {},
): Promise<PlayerEventResult> {
  const { admin, repo, publish } = resolve(deps);
  const player = await verifyPlayer(admin, credentials);
  if (!player) return UNKNOWN_PLAYER;

  const result = await claimBuzz(repo, player.sessionId, player.playerId);
  if (!result.ok) {
    return result.reason === "rejected"
      ? { ok: false, reason: "rejected", code: result.code }
      : { ok: false, reason: result.reason };
  }
  await publish(player.sessionId);
  return { ok: true };
}

/**
 * A Double Eureka! wager from the player who picked the clue. The engine checks
 * that they are the named picker and that the amount is within their cap. A
 * refused amount is noted on the session so Control can say so.
 */
export async function submitDoubleEurekaWager(
  credentials: PlayerCredentials,
  wager: unknown,
  deps: PlayerDeps = {},
): Promise<PlayerEventResult> {
  const { admin, repo, publish } = resolve(deps);
  const player = await verifyPlayer(admin, credentials);
  if (!player) return UNKNOWN_PLAYER;

  const onlyInPhase: Phase = "double_eureka_wager";
  const result = await applyEvent(
    repo,
    player.sessionId,
    // The reducer refuses anything that is not a whole number within the cap.
    { type: "wager_double_eureka", playerId: player.playerId, wager: wager as number },
    { onlyInPhase },
  );
  if (result.ok) {
    await publish(player.sessionId);
    return { ok: true };
  }
  if (result.reason !== "rejected") return { ok: false, reason: result.reason };
  if (result.code === "wrong_phase") return { ok: false, reason: "wrong_phase" };
  if (result.code !== "invalid_wager") return { ok: false, reason: "rejected", code: result.code };

  const noted = await applyEvent(
    repo,
    player.sessionId,
    { type: "reject_double_eureka_wager", playerId: player.playerId },
    { onlyInPhase },
  );
  if (noted.ok) await publish(player.sessionId);
  return { ok: false, reason: "invalid_wager" };
}

/** The session and the engine player, if this Final Round step is open to them. */
async function finalContestant(
  repo: SessionRepo,
  { sessionId, playerId }: { sessionId: string; playerId: string },
  phase: Phase,
): Promise<
  | { ok: true; session: StoredSession; score: number }
  | { ok: false; reason: PlayerFailureReason }
> {
  const session = await repo.load(sessionId);
  if (!session) return { ok: false, reason: "not_found" };
  if (session.status === "ended") return { ok: false, reason: "ended" };
  if (session.state.phase !== phase) return { ok: false, reason: "wrong_phase" };
  const player = session.state.players.find((p) => p.id === playerId && !p.removed);
  if (!player) return UNKNOWN_PLAYER;
  // Who is in was decided when the Final Round started.
  if (!session.state.final?.entries.some((e) => e.playerId === playerId)) {
    return { ok: false, reason: "not_eligible" };
  }
  return { ok: true, session, score: player.score };
}

/** A Final Round wager, from 0 up to the player's score. It can be set once. */
export async function submitFinalWager(
  credentials: PlayerCredentials,
  wager: unknown,
  deps: PlayerDeps = {},
): Promise<PlayerEventResult> {
  const { admin, repo, publish } = resolve(deps);
  const player = await verifyPlayer(admin, credentials);
  if (!player) return UNKNOWN_PLAYER;
  const contestant = await finalContestant(repo, player, "final_wagers");
  if (!contestant.ok) return contestant;
  // The host may have lowered the score since the round started; 0 is still allowed.
  if (!isValidWager(wager, Math.max(0, contestant.score))) {
    return { ok: false, reason: "invalid_wager" };
  }

  const { error } = await admin
    .from("session_final_entries")
    .insert({ session_id: player.sessionId, player_id: player.playerId, wager });
  if (error) {
    if (error.code === "23505") return { ok: false, reason: "already_submitted" };
    throw new Error(`Could not save the wager: ${error.message}`);
  }
  await publish(player.sessionId);
  return { ok: true };
}

/** A Final Round answer. Needs a wager first, and can be sent once. */
export async function submitFinalAnswer(
  credentials: PlayerCredentials,
  answer: unknown,
  deps: PlayerDeps = {},
): Promise<PlayerEventResult> {
  const { admin, repo, publish } = resolve(deps);
  const player = await verifyPlayer(admin, credentials);
  if (!player) return UNKNOWN_PLAYER;
  const contestant = await finalContestant(repo, player, "final_clue");
  if (!contestant.ok) return contestant;
  const deadline = contestant.session.state.final?.deadline;
  if (typeof deadline !== "number" || Date.now() > deadline) {
    return { ok: false, reason: "deadline_passed" };
  }
  if (typeof answer !== "string" || answer.trim().length > MAX_ANSWER_LENGTH) {
    return { ok: false, reason: "invalid_answer" };
  }

  const { data, error } = await admin
    .from("session_final_entries")
    .update({ answer: answer.trim(), submitted_at: new Date().toISOString() })
    .eq("session_id", player.sessionId)
    .eq("player_id", player.playerId)
    .is("submitted_at", null)
    .not("wager", "is", null)
    .select("id");
  if (error) throw new Error(`Could not save the answer: ${error.message}`);
  // No wager yet, or already answered.
  if (!data?.length) return { ok: false, reason: "rejected" };
  await publish(player.sessionId);
  return { ok: true };
}
