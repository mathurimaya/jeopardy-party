import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import type { Database } from "@/lib/types/db";
import { sessionCookieOptions } from "./cookies";
import { getSupabasePublicEnv } from "./env";

type PendingCookie = { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] };

/**
 * Supabase client bound to one request, for the proxy and Route Handlers.
 * Session cookies it refreshes are copied onto the incoming request (so the
 * page rendered next sees them) and, via applyTo(), onto whatever response is
 * returned, together with the no-cache headers Supabase requires so one
 * host's session is never cached and served to someone else.
 */
export function createRequestClient(request: NextRequest) {
  const { url, anonKey } = getSupabasePublicEnv();
  const pendingCookies: PendingCookie[] = [];
  const pendingHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(url, anonKey, {
    cookieOptions: sessionCookieOptions(),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value, options } of cookiesToSet) {
          request.cookies.set(name, value);
          pendingCookies.push({ name, value, options });
        }
        Object.assign(pendingHeaders, headers);
      },
    },
  });

  function applyTo<T extends NextResponse>(response: T): T {
    for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
    for (const [key, value] of Object.entries(pendingHeaders)) response.headers.set(key, value);
    return response;
  }

  return { supabase, applyTo };
}
