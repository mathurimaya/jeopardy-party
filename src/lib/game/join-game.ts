/**
 * Finding a session by its join code and adding a player to it, or asking the
 * host to hand an existing player to this device.
 *
 * Uses the admin client, which bypasses row-level security. From the engine
 * state only the phase and, for server-side use, the active players' ids and
 * names leave this module.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types/db";
import type { GameState, Phase } from "./engine";
import { normalizeJoinCode } from "./join-code";
import { joinThrottle, type JoinThrottle } from "./join-throttle";
import { namesMatch, normalizeDisplayName } from "./names";
import { hashDeviceToken } from "./player-events";
import { generateDeviceToken, readDeviceToken, resolveSessionPlayer, type ResolveDeps } from "./player-session";
import { publishSession } from "./public-view";
import { denyDeviceRequests, requestRejoin } from "./rejoin";
import { addPlayer, type SessionRepo } from "./store";

export type JoinDeps = {
  admin?: SupabaseClient<Database>;
  repo?: SessionRepo;
  publish?: (sessionId: string) => Promise<void>;
  throttle?: JoinThrottle;
};

export type LookupFailure = "throttled" | "not_found" | "finished";

export type JoinableSession = {
  sessionId: string;
  code: string;
  gameTitle: string;
  phase: Phase;
  /** Players in the game. Server only: a matching name asks to take that player over. */
  players: { id: string; name: string }[];
};

export type LookupResult =
  | { ok: true; session: JoinableSession }
  /** `finishedSessionId` is set for a game that is over but not yet ended by the host. */
  | { ok: false; reason: LookupFailure; finishedSessionId?: string };

/** The session a typed code opens. Wrong codes count against `client`. */
export async function lookupJoinableSession(
  rawCode: unknown,
  client: string,
  { admin, throttle = joinThrottle }: JoinDeps = {},
): Promise<LookupResult> {
  if (!throttle.take(client)) return { ok: false, reason: "throttled" };
  const code = normalizeJoinCode(rawCode);
  if (!code) return { ok: false, reason: "not_found" };

  const supabase = admin ?? createAdminClient();
  const { data, error } = await supabase
    .from("live_sessions")
    .select("id, game_id, state")
    .eq("join_code", code)
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the code: ${error.message}`);
  if (!data) return { ok: false, reason: "not_found" };
  throttle.refund(client);

  const state = data.state as unknown as GameState;
  if (state.phase === "game_over") {
    return { ok: false, reason: "finished", finishedSessionId: data.id };
  }

  const { data: game, error: gameError } = await supabase
    .from("games")
    .select("name")
    .eq("id", data.game_id)
    .maybeSingle();
  if (gameError) throw new Error(`Could not load the game: ${gameError.message}`);

  return {
    ok: true,
    session: {
      sessionId: data.id,
      code,
      gameTitle: game?.name ?? "",
      phase: state.phase,
      players: state.players.filter((player) => !player.removed).map(({ id, name }) => ({ id, name })),
    },
  };
}

export type JoinFailure = LookupFailure | "invalid_name" | "name_too_long" | "taken" | "busy";

export type JoinResult =
  | {
      ok: true;
      sessionId: string;
      code: string;
      /**
       * The device token to put in the cookie, for a new player or a request
       * waiting for the host. Null if this device had already joined.
       */
      token: string | null;
    }
  | { ok: false; reason: JoinFailure };

/** Adds this device to the session. Both values come from the client and are checked here. */
export async function joinSession(
  input: { code: unknown; name: unknown; client: string },
  deps: JoinDeps & Pick<ResolveDeps, "readCookie"> = {},
): Promise<JoinResult> {
  const admin = deps.admin ?? createAdminClient();
  const found = await lookupJoinableSession(input.code, input.client, { ...deps, admin });
  if (!found.ok) return { ok: false, reason: found.reason };
  const { sessionId, code, players } = found.session;

  // A second submit, or a second tab, must not add a second player.
  const existing = await resolveSessionPlayer(sessionId, { admin, readCookie: deps.readCookie });
  if (existing) return { ok: true, sessionId, code, token: null };

  const checked = normalizeDisplayName(input.name);
  if (!checked.ok) {
    return { ok: false, reason: checked.reason === "too_long" ? "name_too_long" : "invalid_name" };
  }
  const previous = await readDeviceToken(sessionId, deps.readCookie);
  // A name in use may be its owner on a new phone. The host decides: no player is added.
  const claimed = players.find((player) => namesMatch(player.name, checked.name));
  if (claimed) {
    const token = previous ?? generateDeviceToken();
    const asked = await requestRejoin(admin, { sessionId, playerId: claimed.id, token });
    return asked ? { ok: true, sessionId, code, token } : { ok: false, reason: "busy" };
  }
  // Joining under another name drops any request: approving it later would cut that player off.
  if (previous) await denyDeviceRequests(admin, sessionId, previous);

  const token = generateDeviceToken();
  const added = await addPlayer(admin, sessionId, checked.name, hashDeviceToken(token), deps.repo);
  if (!added.ok) {
    if (added.reason === "rejected" && added.code === "name_taken") return { ok: false, reason: "taken" };
    if (added.reason === "rejected" && added.code === "wrong_phase") return { ok: false, reason: "finished" };
    if (added.reason === "ended" || added.reason === "not_found") return { ok: false, reason: "finished" };
    return { ok: false, reason: "busy" };
  }
  const publish = deps.publish ?? ((id: string) => publishSession(id, admin));
  await publish(sessionId);
  return { ok: true, sessionId, code, token };
}
