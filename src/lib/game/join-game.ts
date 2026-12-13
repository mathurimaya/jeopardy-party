/**
 * Finding a session by its join code and adding a player to it.
 *
 * Uses the admin client, which bypasses row-level security. From the engine
 * state only the phase and, for server-side use, the active players' names leave
 * this module.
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
import { generateDeviceToken, resolveSessionPlayer, type ResolveDeps } from "./player-session";
import { publishSession } from "./public-view";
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
  /** Names in use. Server only: for telling a player their name is taken. */
  takenNames: string[];
};

export type LookupResult = { ok: true; session: JoinableSession } | { ok: false; reason: LookupFailure };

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
  if (state.phase === "game_over") return { ok: false, reason: "finished" };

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
      takenNames: state.players.filter((player) => !player.removed).map((player) => player.name),
    },
  };
}

export type JoinFailure = LookupFailure | "invalid_name" | "name_too_long" | "taken" | "busy";

export type JoinResult =
  | {
      ok: true;
      sessionId: string;
      code: string;
      /** The new device token to put in the cookie. Null if this device had already joined. */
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
  if (!found.ok) return found;
  const { sessionId, code, takenNames } = found.session;

  // A second submit, or a second tab, must not add a second player.
  const existing = await resolveSessionPlayer(sessionId, { admin, readCookie: deps.readCookie });
  if (existing) return { ok: true, sessionId, code, token: null };

  const checked = normalizeDisplayName(input.name);
  if (!checked.ok) {
    return { ok: false, reason: checked.reason === "too_long" ? "name_too_long" : "invalid_name" };
  }
  // Checked here to avoid writing a row; the engine checks again for two joins at once.
  if (takenNames.some((taken) => namesMatch(taken, checked.name))) {
    return { ok: false, reason: "taken" };
  }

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
