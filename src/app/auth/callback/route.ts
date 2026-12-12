import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNextPath } from "@/lib/auth/redirect";
import { createRequestClient } from "@/lib/supabase/request";

/** Link types a host sign-in email can carry. */
const SIGN_IN_TYPES: ReadonlySet<string> = new Set<EmailOtpType>(["email", "magiclink", "signup"]);

/**
 * Where the magic link lands. Accepts either form Supabase can send:
 * - ?token_hash=...&type=email (our email template; works even when the link
 *   opens in a different browser, such as a phone's mail app), or
 * - ?code=... (Supabase's default template, same browser only).
 * On success the session cookie is set and the host goes to My Games (or a
 * same-site `next` path). On failure: back to sign-in with a friendly error.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const code = params.get("code");
  const next = safeNextPath(params.get("next"));

  const failure = () => NextResponse.redirect(new URL("/sign-in?error=link", request.url));

  let client: ReturnType<typeof createRequestClient>;
  try {
    client = createRequestClient(request);
  } catch (error) {
    console.error("[auth/callback]", error instanceof Error ? error.message : error);
    return failure();
  }
  const { supabase, applyTo } = client;

  let ok = false;
  try {
    if (tokenHash && type && SIGN_IN_TYPES.has(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
      ok = !error;
    } else if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      ok = !error;
    }
  } catch (error) {
    console.error("[auth/callback]", error instanceof Error ? error.message : error);
  }

  if (!ok) return applyTo(failure());
  return applyTo(NextResponse.redirect(new URL(next, request.url)));
}
