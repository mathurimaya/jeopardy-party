import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/db";
import { getSupabasePublicEnv } from "./env";

/**
 * Supabase client for Client Components (runs in the browser).
 * Uses only the public URL and publishable (anon) key, and always acts as an
 * anonymous visitor: the host's session cookie is httpOnly, so browser code
 * can't read it. Load host data in Server Components or Server Functions
 * (src/lib/supabase/server.ts) instead; use this only for public data.
 */
export function createClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  return createBrowserClient<Database>(url, anonKey);
}
