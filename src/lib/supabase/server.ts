import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/types/db";
import { sessionCookieOptions } from "./cookies";
import { getSupabasePublicEnv } from "./env";

/**
 * Supabase client for Server Components, Server Functions and Route Handlers.
 * Acts as the signed-in host (session from request cookies), so row-level
 * security still applies. It does NOT use the secret service role key.
 * Create a new one per request; don't share it between requests.
 */
export async function createClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookieOptions: sessionCookieOptions(),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't set cookies. Safe to ignore once the auth
          // proxy (src/proxy.ts) refreshes the session cookie on each request.
        }
      },
    },
  });
}
