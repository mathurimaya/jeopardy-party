/**
 * DEVELOPMENT ONLY: drive a live session before the phone and control screens
 * exist. A production build answers 404.
 *
 * From the browser console on the control page, signed in as the host:
 *
 *   const sim = (body) => fetch("/api/dev/simulate", { method: "POST",
 *     headers: { "Content-Type": "application/json" },
 *     body: JSON.stringify({ gameId: location.pathname.split("/")[2], ...body }) })
 *     .then((r) => r.json());
 *
 *   const p = await sim({ action: "join", name: "Sam" });   // playerId, token
 *   await sim({ action: "view" });                          // host view (answers)
 *   await sim({ action: "host", event: { type: "show_how_to_play" }, version });
 *   await sim({ action: "buzz", playerId: p.playerId, token: p.token });
 *   // also: double_eureka_wager, final_wager, final_answer (with `value`)
 */
import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { getSignedInHost } from "@/lib/auth/session";
import { runHostEvent } from "@/lib/game/host-events";
import { loadHostView } from "@/lib/game/host-view";
import { findActiveSession } from "@/lib/game/launch-game";
import {
  buzz,
  hashDeviceToken,
  submitDoubleEurekaWager,
  submitFinalAnswer,
  submitFinalWager,
} from "@/lib/game/player-events";
import { publishSession } from "@/lib/game/public-view";
import { addPlayer } from "@/lib/game/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const notFound = () => Response.json({ error: "not_found" }, { status: 404 });

export async function POST(request: Request) {
  // Checked first and inside the handler: nothing below may run in production.
  if (process.env.NODE_ENV === "production") return notFound();
  await connection();

  const host = await getSignedInHost();
  if (!host) return Response.json({ error: "signed_out" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.gameId !== "string") return notFound();

  // The host's own client, so only the host's own sessions can be driven.
  const supabase = await createClient();
  const session = await findActiveSession(supabase, body.gameId);
  if (!session) return notFound();

  const credentials = { sessionId: session.id, playerId: body.playerId, token: body.token };
  switch (body.action) {
    case "view":
      return Response.json(await loadHostView(supabase, session.id));
    case "host":
      return Response.json(await runHostEvent(supabase, session.id, body.event, body.version));
    case "join": {
      const token = `dev-${randomUUID()}`;
      // Names must be unique in a session, so the default one varies.
      const name = typeof body.name === "string" ? body.name : `Test player ${token.slice(4, 8)}`;
      const added = await addPlayer(createAdminClient(), session.id, name, hashDeviceToken(token));
      if (!added.ok) return Response.json(added);
      await publishSession(session.id);
      return Response.json({ ...added, token });
    }
    case "buzz":
      return Response.json(await buzz(credentials));
    case "double_eureka_wager":
      return Response.json(await submitDoubleEurekaWager(credentials, body.value));
    case "final_wager":
      return Response.json(await submitFinalWager(credentials, body.value));
    case "final_answer":
      return Response.json(await submitFinalAnswer(credentials, body.value));
    default:
      return Response.json({ error: "unknown_action" }, { status: 400 });
  }
}
