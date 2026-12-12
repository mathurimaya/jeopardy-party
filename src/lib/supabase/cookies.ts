import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * How the host's session cookie is stored. httpOnly keeps the tokens out of
 * reach of any script on the page; secure sends them only over HTTPS (except
 * on localhost during development). Tokens are never put in localStorage.
 */
export function sessionCookieOptions(): CookieOptionsWithName {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  };
}

/** True for the cookies Supabase uses to hold a session (sb-<ref>-auth-token, plus chunks). */
export function isSessionCookieName(name: string): boolean {
  return /^sb-.+-auth-token(?:\.\d+)?$/.test(name) || /^sb-.+-auth-token-code-verifier$/.test(name);
}
