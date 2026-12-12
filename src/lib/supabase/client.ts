import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/db";
import { getSupabasePublicEnv } from "./env";

/**
 * Supabase client for Client Components (runs in the browser).
 * Uses only the public URL and publishable (anon) key; the signed-in host's
 * session comes from cookies, and row-level security limits what it can do.
 */
export function createClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  return createBrowserClient<Database>(url, anonKey);
}
