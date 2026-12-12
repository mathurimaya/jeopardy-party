import { NextRequest, NextResponse } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isSessionCookieName, sessionCookieOptions } from "@/lib/supabase/cookies";
import { createRequestClient } from "@/lib/supabase/request";
import { config } from "@/proxy";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("session cookie options", () => {
  it("are httpOnly and lax everywhere, secure in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    vi.stubEnv("NODE_ENV", "development");
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, secure: false });
  });

  it("recognise Supabase's session cookies and nothing else", () => {
    for (const name of ["sb-abc-auth-token", "sb-abc-auth-token.0", "sb-abc-auth-token.12", "sb-abc-auth-token-code-verifier"]) {
      expect(isSessionCookieName(name)).toBe(true);
    }
    for (const name of ["theme", "sb-abc-other", "xsb-abc-auth-token", "sb-abc-auth-token.x"]) {
      expect(isSessionCookieName(name)).toBe(false);
    }
  });

  it("are what the real Supabase client puts on the response after sign-in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_test");
    // Supabase Auth answers the link check with a session (no real network).
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      access_token: "header.payload.signature",
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", email: "host@example.com", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    })));

    const request = new NextRequest("https://eureka.example.com/auth/callback?token_hash=abc&type=email");
    const { supabase, applyTo } = createRequestClient(request);
    const { error } = await supabase.auth.verifyOtp({ token_hash: "abc", type: "email" });
    expect(error).toBeNull();

    const response = applyTo(NextResponse.redirect("https://eureka.example.com/games"));
    const session = response.cookies.getAll().filter((c) => isSessionCookieName(c.name));
    expect(session.length).toBeGreaterThan(0);
    for (const cookie of session) {
      expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax" });
    }
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});

describe("proxy matcher", () => {
  it.each(["/games", "/games/abc", "/games/abc.png", "/games/x/answers.json", "/sign-in", "/"])("runs for %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/_next/static/chunks/app.js", "/_next/image?url=x", "/favicon.ico"])("skips build files: %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });
});
