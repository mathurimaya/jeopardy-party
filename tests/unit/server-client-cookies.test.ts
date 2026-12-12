import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const written: { name: string; value: string; options: Record<string, unknown> }[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: (name: string, value: string, options: Record<string, unknown>) => written.push({ name, value, options }),
  }),
}));

const { createClient } = await import("@/lib/supabase/server");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  written.length = 0;
});

describe("server Supabase client (used by sign-in and sign-out)", () => {
  it("writes session cookies as httpOnly and secure", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      access_token: "header.payload.signature",
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", email: "host@example.com", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    })));

    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: "abc", type: "email" });
    expect(error).toBeNull();
    const session = written.filter((c) => /auth-token/.test(c.name));
    expect(session.length).toBeGreaterThan(0);
    for (const cookie of session) expect(cookie.options).toMatchObject({ httpOnly: true, secure: true });
  });
});
