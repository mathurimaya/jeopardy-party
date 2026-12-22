import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AFTER_SIGN_IN, isHostRoute } from "@/lib/auth/redirect";
import { createRequestClient } from "@/lib/supabase/request";

/**
 * Runs before each page request:
 * - refreshes the host's Supabase session cookie when it's about to expire;
 * - sends signed-out visitors away from host pages (/games and below) to sign-in;
 * - sends already signed-in hosts from / and /sign-in straight to My Games
 *   (the home page has no link to My Games of its own).
 * This is a first line of defence only: host pages and Server Functions check
 * the session again themselves.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostRoute = isHostRoute(pathname);

  let client: ReturnType<typeof createRequestClient>;
  try {
    client = createRequestClient(request);
  } catch (error) {
    // Supabase not configured: fail closed for host pages, leave public pages alone.
    console.error("[proxy]", error instanceof Error ? error.message : error);
    return hostRoute ? NextResponse.redirect(new URL("/sign-in", request.url)) : NextResponse.next();
  }
  const { supabase, applyTo } = client;

  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    signedIn = !error && Boolean(data?.claims?.sub);
  } catch (error) {
    console.error("[proxy]", error instanceof Error ? error.message : error);
  }

  if (hostRoute && !signedIn) {
    return applyTo(NextResponse.redirect(new URL("/sign-in", request.url)));
  }
  if ((pathname === "/sign-in" || pathname === "/") && signedIn) {
    return applyTo(NextResponse.redirect(new URL(DEFAULT_AFTER_SIGN_IN, request.url)));
  }
  // Pass the refreshed cookies on to the page being rendered and to the browser.
  return applyTo(NextResponse.next({ request }));
}

export const config = {
  // Every request except Next.js build files and the favicon. Deliberately no
  // "skip anything ending in .png" rule: that would also skip host paths
  // such as /games/abc.png.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
