"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { joinSession, type JoinFailure } from "@/lib/game/join-game";
import { clientKey } from "@/lib/game/join-throttle";
import { playerCookieName, playerCookieOptions } from "@/lib/game/player-session";

export type JoinState = { error: JoinFailure | null };

/** Join form action: adds this phone as a player and remembers it in a cookie. */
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
  // The same page, which now shows the waiting room.
  redirect(`/join/${result.code}`);
}
