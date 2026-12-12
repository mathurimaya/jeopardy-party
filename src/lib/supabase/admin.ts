import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";
import { getSupabasePublicEnv } from "./env";

/**
 * Supabase admin client using the SECRET (service role) key. It bypasses
 * row-level security, so use it only for narrow server-side jobs such as the
 * host allowlist check. Never import this from a Client Component.
 */
export function createAdminClient() {
  const { url } = getSupabasePublicEnv();
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) {
    throw new Error("Supabase admin is not configured: set SUPABASE_SERVICE_ROLE_KEY (server-only, see .env.example).");
  }
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
