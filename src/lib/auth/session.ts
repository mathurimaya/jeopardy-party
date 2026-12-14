import "server-only";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type SignedInHost = { id: string; email: string | null };

/**
 * The signed-in host for this request, verified (not just read from the
 * cookie), or null. Every page, Route Handler and Server Function under
 * /games (and anything else that serves host data) must call this and refuse
 * when it returns null: the proxy's redirect is only a first line of defence.
 */
export async function getSignedInHost(): Promise<SignedInHost | null> {
  // Supabase reads the clock while loading the session, so keep this out of
  // prerendering. Outside the try: during a prerender io() rejects to abort the
  // render, and catching that would read as "signed out".
  await io();
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return null;
    return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
  } catch {
    return null;
  }
}
