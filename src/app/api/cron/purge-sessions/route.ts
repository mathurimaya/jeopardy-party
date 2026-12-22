import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const headers = { "Cache-Control": "no-store" };

/** Constant-time check of "Authorization: Bearer <CRON_SECRET>". Fails closed when the secret is unset or empty. */
function isAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // timingSafeEqual needs equal lengths; the length of the secret is not itself secret.
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily clean-up of old live sessions (purge_expired_sessions, migration 0012).
 * Called by the scheduler with the CRON_SECRET bearer header. Anything else gets
 * 401 and no database call is made.
 */
export async function GET(request: Request) {
  await connection();
  if (!isAuthorised(request)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers });
  }

  try {
    const { data, error } = await createAdminClient().rpc("purge_expired_sessions");
    if (error) {
      console.error("[purge-sessions]", error.message);
      return Response.json({ error: "unavailable" }, { status: 500, headers });
    }
    return Response.json({ purged: data ?? 0 }, { headers });
  } catch (error) {
    console.error("[purge-sessions]", error instanceof Error ? error.message : "failed");
    return Response.json({ error: "unavailable" }, { status: 500, headers });
  }
}
