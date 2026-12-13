"use server";

import { getSignedInHost } from "@/lib/auth/session";
import { endSession, runHostEvent, type HostActionResult } from "@/lib/game/host-events";
import { loadHostView, type HostView } from "@/lib/game/host-view";
import { createClient } from "@/lib/supabase/server";

/**
 * One host control. `version` is the version of the host view on screen: if the
 * session has moved on, nothing happens, so a double click acts once.
 */
export async function hostEventAction(
  sessionId: unknown,
  event: unknown,
  version: unknown,
): Promise<HostActionResult> {
  const host = await getSignedInHost();
  if (!host) return { ok: false, reason: "signed_out" };

  try {
    return await runHostEvent(await createClient(), sessionId, event, version);
  } catch (error) {
    console.error("[host]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}

/** Ends a finished session, so its join code stops working. */
export async function endSessionAction(sessionId: unknown, version: unknown): Promise<HostActionResult> {
  const host = await getSignedInHost();
  if (!host) return { ok: false, reason: "signed_out" };

  try {
    return await endSession(await createClient(), sessionId, version);
  } catch (error) {
    console.error("[host]", error instanceof Error ? error.message : error);
    return { ok: false, reason: "failed" };
  }
}

/** The host view, answers included. Null unless the signed-in host owns the game. */
export async function hostViewAction(sessionId: unknown): Promise<HostView | null> {
  const host = await getSignedInHost();
  if (!host || typeof sessionId !== "string") return null;

  try {
    return await loadHostView(await createClient(), sessionId);
  } catch (error) {
    console.error("[host]", error instanceof Error ? error.message : error);
    return null;
  }
}
