/**
 * Who a phone is. A player has no account: joining puts a random device token in
 * an httpOnly cookie, one per session, and only its hash is stored.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isGameId } from "@/lib/games/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/types/db";
import { hashDeviceToken, MAX_TOKEN_LENGTH, MIN_TOKEN_LENGTH } from "./player-events";

/** Long enough for any party. */
export const PLAYER_COOKIE_MAX_AGE = 60 * 60 * 24;

export function playerCookieName(sessionId: string): string {
  return `eureka_player_${sessionId}`;
}

export function playerCookieOptions() {
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    // Off only under `next dev`, so a phone can join over the local network.
    secure: process.env.NODE_ENV !== "development",
    maxAge: PLAYER_COOKIE_MAX_AGE,
  };
}

export function generateDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export type SessionPlayer = {
  sessionId: string;
  playerId: string;
  name: string;
  /** Server only: the player actions in player-events.ts need it. */
  token: string;
};

export type ResolveDeps = {
  admin?: SupabaseClient<Database>;
  readCookie?: (name: string) => string | undefined | Promise<string | undefined>;
};

/** The session's device token in this phone's cookie, or null if there is no usable one. */
export async function readDeviceToken(
  sessionId: string,
  readCookie?: ResolveDeps["readCookie"],
): Promise<string | null> {
  const read = readCookie ?? (async (name: string) => (await cookies()).get(name)?.value);
  const token = await read(playerCookieName(sessionId));
  // The same limits player-events.ts accepts.
  if (!token || token.length < MIN_TOKEN_LENGTH || token.length > MAX_TOKEN_LENGTH) return null;
  return token;
}

/** The player this device is in the session, or null if it has none or they were removed. */
export async function resolveSessionPlayer(
  sessionId: string,
  { admin, readCookie }: ResolveDeps = {},
): Promise<SessionPlayer | null> {
  if (!isGameId(sessionId)) return null;
  const token = await readDeviceToken(sessionId, readCookie);
  if (!token) return null;

  const { data, error } = await (admin ?? createAdminClient())
    .from("session_players")
    .select("id, display_name")
    .eq("session_id", sessionId)
    .eq("device_token_hash", hashDeviceToken(token))
    .is("removed_at", null)
    .maybeSingle();
  if (error) throw new Error(`Could not check the player: ${error.message}`);
  return data ? { sessionId, playerId: data.id, name: data.display_name, token } : null;
}
