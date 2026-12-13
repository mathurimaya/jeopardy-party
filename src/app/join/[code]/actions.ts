"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { buzzThrottle } from "@/lib/game/buzz-throttle";
import { joinSession, type JoinFailure } from "@/lib/game/join-game";
import { clientKey } from "@/lib/game/join-throttle";
import {
  buzz,
  submitDoubleEurekaWager,
  submitFinalAnswer,
  submitFinalWager,
  type PlayerEventResult,
} from "@/lib/game/player-events";
import {
  playerCookieName,
  playerCookieOptions,
  resolveSessionPlayer,
} from "@/lib/game/player-session";
import { loadLockedWager } from "@/lib/game/player-state";

export type JoinState = { error: JoinFailure | null };

/**
 * Join form action: adds this phone as a player, or asks the host to hand it an
 * existing one, and remembers it in a cookie.
 */
export async function joinGame(_previous: JoinState, formData: FormData): Promise<JoinState> {
  const cookieStore = await cookies();
  const result = await joinSession(
    { code: formData.get("code"), name: formData.get("name"), client: clientKey(await headers()) },
    { readCookie: (name) => cookieStore.get(name)?.value },
  );
  if (!result.ok) return { error: result.reason };

  if (result.token) {
    cookieStore.set(playerCookieName(result.sessionId), result.token, playerCookieOptions());
  }
  // The same page, which now shows the waiting room or the pending screen.
  redirect(`/join/${result.code}`);
}

export type BuzzResult = PlayerEventResult | { ok: false; reason: "rate_limited" };

/**
 * A tap on BUZZ. Who buzzed comes only from this phone's cookie: a pending,
 * unknown or removed device resolves to no player. The server decides who was
 * first; the phone learns it from the live view.
 */
export async function playerBuzz(sessionId: unknown): Promise<BuzzResult> {
  const player =
    typeof sessionId === "string" ? await resolveSessionPlayer(sessionId) : null;
  if (!player) return { ok: false, reason: "unknown_player" };
  if (!buzzThrottle.take(`${player.sessionId}:${player.playerId}`)) {
    return { ok: false, reason: "rate_limited" };
  }
  return buzz(player);
}

/**
 * The picker's Double Eureka! wager. Who is wagering comes only from this phone's
 * cookie; the entry point re-checks the picker, the phase and the limits.
 */
export async function playerDoubleEurekaWager(
  sessionId: unknown,
  wager: unknown,
): Promise<PlayerEventResult> {
  const player =
    typeof sessionId === "string" ? await resolveSessionPlayer(sessionId) : null;
  if (!player) return { ok: false, reason: "unknown_player" };
  return submitDoubleEurekaWager(player, wager);
}

/**
 * A finalist's Final Round wager. Who is wagering comes only from this phone's
 * cookie; the entry point re-checks eligibility, the phase and the limits.
 */
export async function playerFinalWager(
  sessionId: unknown,
  wager: unknown,
): Promise<PlayerEventResult> {
  const player =
    typeof sessionId === "string" ? await resolveSessionPlayer(sessionId) : null;
  if (!player) return { ok: false, reason: "unknown_player" };
  return submitFinalWager(player, wager);
}

/** A finalist's typed answer. The entry point enforces the phase and the deadline. */
export async function playerFinalAnswer(
  sessionId: unknown,
  answer: unknown,
): Promise<PlayerEventResult> {
  const player =
    typeof sessionId === "string" ? await resolveSessionPlayer(sessionId) : null;
  if (!player) return { ok: false, reason: "unknown_player" };
  return submitFinalAnswer(player, answer);
}

/** The locked wager, for the picker's own phone only. Null for everyone else. */
export async function playerLockedWager(sessionId: unknown): Promise<number | null> {
  return typeof sessionId === "string" ? loadLockedWager(sessionId) : null;
}
