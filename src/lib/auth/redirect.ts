/** Where a host lands after signing in. */
export const DEFAULT_AFTER_SIGN_IN = "/games";

const PLACEHOLDER_ORIGIN = "https://eureka.invalid";

/**
 * Makes a post-sign-in destination safe to redirect to: only a path on this
 * site (e.g. "/games/123?tab=board"). Anything else (absolute URLs,
 * protocol-relative "//evil.com", backslash tricks, control characters, empty)
 * becomes DEFAULT_AFTER_SIGN_IN. Prevents open redirects.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return DEFAULT_AFTER_SIGN_IN;
  // Must be a single-slash relative path; browsers treat "\" like "/".
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return DEFAULT_AFTER_SIGN_IN;
  // No control characters (tabs/newlines are stripped by URL parsers and can hide "//").
  if (/[\u0000-\u001f\u007f]/.test(raw)) return DEFAULT_AFTER_SIGN_IN;

  let url: URL;
  try {
    url = new URL(raw, PLACEHOLDER_ORIGIN);
  } catch {
    return DEFAULT_AFTER_SIGN_IN;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return DEFAULT_AFTER_SIGN_IN;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Host-only pages: /games and everything under it. */
export function isHostRoute(pathname: string): boolean {
  return pathname === "/games" || pathname.startsWith("/games/");
}
