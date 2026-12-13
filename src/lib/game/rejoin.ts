/**
 * Getting a player back into their spot from a new phone. The new device only
 * asks; nothing changes for the player until the host who owns the game confirms.
 *
 * The phone's side uses the admin client. The host's side uses the signed-in
 * request client, so row-level security applies on top of the ownership check.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSignedInHost, type SignedInHost } from "@/lib/auth/session";
import { isGameId } from "@/lib/games/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/db";
import { hashDeviceToken } from "./player-events";
import { readDeviceToken, type ResolveDeps } from "./player-session";

type Client = SupabaseClient<Database>;

/**
 * Approving takes two writes. For this long after the first, a phone that is not
 * bound yet keeps waiting instead of going back to name entry.
 */
export const APPROVAL_GRACE_MS = 15_000;

const UNIQUE_VIOLATION = "23505";
/** Raised by the database for a request on a removed player. */
const CHECK_VIOLATION = "23514";

const resolved = (resolution: "approved" | "denied") => ({
  resolution,
  resolved_at: new Date().toISOString(),
});

/** Withdraws whatever this device is still waiting for in the session. */
export async function denyDeviceRequests(admin: Client, sessionId: string, token: string): Promise<void> {
  const { error } = await admin
    .from("session_rejoin_requests")
    .update(resolved("denied"))
    .eq("session_id", sessionId)
    .eq("device_token_hash", hashDeviceToken(token))
    .eq("resolution", "pending");
  if (error) throw new Error(`Could not withdraw the request: ${error.message}`);
}

/**
 * Records that the device holding `token` asks for `playerId`, replacing any
 * older request for that player. False if it could not be recorded.
 */
export async function requestRejoin(
  admin: Client,
  { sessionId, playerId, token }: { sessionId: string; playerId: string; token: string },
): Promise<boolean> {
  const hash = hashDeviceToken(token);
  const { data: waiting, error } = await admin
    .from("session_rejoin_requests")
    .select("id")
    .eq("session_id", sessionId)
    .eq("player_id", playerId)
    .eq("device_token_hash", hash)
    .eq("resolution", "pending")
    .maybeSingle();
  if (error) throw new Error(`Could not check the request: ${error.message}`);
  if (waiting) return true;

  await denyDeviceRequests(admin, sessionId, token);
  // Twice: another phone can slip in between the two writes.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error: replaceError } = await admin
      .from("session_rejoin_requests")
      .update(resolved("denied"))
      .eq("session_id", sessionId)
      .eq("player_id", playerId)
      .eq("resolution", "pending");
    if (replaceError) throw new Error(`Could not replace the request: ${replaceError.message}`);

    const { error: insertError } = await admin
      .from("session_rejoin_requests")
      .insert({ session_id: sessionId, player_id: playerId, device_token_hash: hash });
    if (!insertError) return true;
    if (insertError.code === CHECK_VIOLATION) return false;
    if (insertError.code !== UNIQUE_VIOLATION) {
      throw new Error(`Could not ask to rejoin: ${insertError.message}`);
    }
  }
  return false;
}

/** Where this unbound device's latest request stands; null shows plain name entry. */
export async function findRejoinStatus(
  sessionId: string,
  { admin, readCookie }: ResolveDeps = {},
): Promise<"pending" | "denied" | null> {
  if (!isGameId(sessionId)) return null;
  const token = await readDeviceToken(sessionId, readCookie);
  if (!token) return null;

  const supabase = admin ?? createAdminClient();
  const { data, error } = await supabase
    .from("session_rejoin_requests")
    .select("player_id, resolution, resolved_at")
    .eq("session_id", sessionId)
    .eq("device_token_hash", hashDeviceToken(token))
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not check the request: ${error.message}`);
  if (!data) return null;
  if (data.resolution === "denied") return "denied";
  if (data.resolution === "approved") {
    return Date.now() - Date.parse(data.resolved_at ?? "") < APPROVAL_GRACE_MS ? "pending" : null;
  }

  const { data: player, error: playerError } = await supabase
    .from("session_players")
    .select("id")
    .eq("id", data.player_id)
    .is("removed_at", null)
    .maybeSingle();
  if (playerError) throw new Error(`Could not check the player: ${playerError.message}`);
  return player ? "pending" : "denied";
}

export type RejoinDecision =
  | { ok: true }
  | { ok: false; reason: "signed_out" | "not_found" | "ended" | "resolved" | "removed" | "failed" };

export type HostRejoinDeps = {
  supabase?: Client;
  getHost?: () => Promise<SignedInHost | null>;
};

type PendingRequest = { id: string; sessionId: string; playerId: string; hash: string };

/** The session, only if this host owns its game. */
async function ownSession(client: Client, sessionId: string, hostId: string) {
  const { data: session, error } = await client
    .from("live_sessions")
    .select("game_id, ended_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the session: ${error.message}`);
  if (!session) return null;

  const { data: game, error: gameError } = await client
    .from("games")
    .select("host_id")
    .eq("id", session.game_id)
    .maybeSingle();
  if (gameError) throw new Error(`Could not load the game: ${gameError.message}`);
  return game?.host_id === hostId ? session : null;
}

/** The pending request, only if the signed-in host owns the game it belongs to. */
async function ownPendingRequest(
  requestId: unknown,
  { supabase, getHost = getSignedInHost }: HostRejoinDeps,
): Promise<{ client: Client; request: PendingRequest } | Extract<RejoinDecision, { ok: false }>> {
  const host = await getHost();
  if (!host) return { ok: false, reason: "signed_out" };
  if (typeof requestId !== "string" || !isGameId(requestId)) return { ok: false, reason: "not_found" };

  const client = supabase ?? (await createClient());
  const { data: request, error } = await client
    .from("session_rejoin_requests")
    .select("id, session_id, player_id, device_token_hash, resolution")
    .eq("id", requestId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the request: ${error.message}`);
  if (!request) return { ok: false, reason: "not_found" };

  const session = await ownSession(client, request.session_id, host.id);
  if (!session) return { ok: false, reason: "not_found" };

  if (session.ended_at) return { ok: false, reason: "ended" };
  if (request.resolution !== "pending") return { ok: false, reason: "resolved" };
  return {
    client,
    request: {
      id: request.id,
      sessionId: request.session_id,
      playerId: request.player_id,
      hash: request.device_token_hash,
    },
  };
}

/** Resolves the request only while it is still pending, so it is decided once. */
async function resolvePending(client: Client, id: string, resolution: "approved" | "denied") {
  const { data, error } = await client
    .from("session_rejoin_requests")
    .update(resolved(resolution))
    .eq("id", id)
    .eq("resolution", "pending")
    .select("id");
  return { changed: Boolean(data?.length), error };
}

/**
 * Hands the player to the requesting device. Replacing the stored hash cuts the
 * old device off at once; name and score stay with the player.
 */
export async function confirmRejoin(requestId: unknown, deps: HostRejoinDeps = {}): Promise<RejoinDecision> {
  const found = await ownPendingRequest(requestId, deps);
  if ("ok" in found) return found;
  const { client, request } = found;

  // Approve first: a request that was just denied or replaced must not move the player.
  const approval = await resolvePending(client, request.id, "approved");
  if (approval.error?.code === CHECK_VIOLATION) {
    await resolvePending(client, request.id, "denied");
    return { ok: false, reason: "removed" };
  }
  if (approval.error) throw new Error(`Could not approve the request: ${approval.error.message}`);
  if (!approval.changed) return { ok: false, reason: "resolved" };

  const { data, error } = await client
    .from("session_players")
    .update({ device_token_hash: request.hash })
    .eq("id", request.playerId)
    .eq("session_id", request.sessionId)
    .is("removed_at", null)
    .select("id");
  if (error) throw new Error(`Could not move the player: ${error.message}`);
  return data?.length ? { ok: true } : { ok: false, reason: "removed" };
}

/** Sends the requesting phone back to name entry. The player is untouched. */
export async function denyRejoin(requestId: unknown, deps: HostRejoinDeps = {}): Promise<RejoinDecision> {
  const found = await ownPendingRequest(requestId, deps);
  if ("ok" in found) return found;

  const { changed, error } = await resolvePending(found.client, found.request.id, "denied");
  if (error) throw new Error(`Could not deny the request: ${error.message}`);
  return changed ? { ok: true } : { ok: false, reason: "resolved" };
}

/** What the host sees of a waiting request. Never the device hash. */
export type PendingRejoin = { id: string; name: string };

export type PendingRejoinList =
  | { ok: true; requests: PendingRejoin[] }
  | { ok: false; reason: "signed_out" | "not_found" };

/** HOST ONLY: the requests still waiting in a session, oldest first. */
export async function listPendingRejoins(
  sessionId: unknown,
  { supabase, getHost = getSignedInHost }: HostRejoinDeps = {},
): Promise<PendingRejoinList> {
  const host = await getHost();
  if (!host) return { ok: false, reason: "signed_out" };
  if (typeof sessionId !== "string" || !isGameId(sessionId)) return { ok: false, reason: "not_found" };

  const client = supabase ?? (await createClient());
  const session = await ownSession(client, sessionId, host.id);
  if (!session) return { ok: false, reason: "not_found" };
  if (session.ended_at) return { ok: true, requests: [] };

  const { data: waiting, error } = await client
    .from("session_rejoin_requests")
    .select("id, player_id")
    .eq("session_id", sessionId)
    .eq("resolution", "pending")
    .order("requested_at", { ascending: true });
  if (error) throw new Error(`Could not load the requests: ${error.message}`);
  if (!waiting?.length) return { ok: true, requests: [] };

  const { data: players, error: playersError } = await client
    .from("session_players")
    .select("id, display_name")
    .eq("session_id", sessionId)
    .is("removed_at", null);
  if (playersError) throw new Error(`Could not load the players: ${playersError.message}`);
  const names = new Map((players ?? []).map((player) => [player.id, player.display_name]));

  return {
    ok: true,
    requests: waiting.flatMap(({ id, player_id }) => {
      const name = names.get(player_id);
      return name === undefined ? [] : [{ id, name }];
    }),
  };
}
