import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = {
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getClaims: vi.fn(),
};
let pendingCookie: { name: string; value: string } | null = null;
let envMissing = false;

vi.mock("@/lib/supabase/request", () => ({
  createRequestClient: () => {
    if (envMissing) throw new Error("Supabase is not configured");
    return {
      supabase: { auth },
      applyTo: <T extends { cookies: { set: (n: string, v: string) => void }; headers: Headers }>(res: T) => {
        if (pendingCookie) res.cookies.set(pendingCookie.name, pendingCookie.value);
        res.headers.set("Cache-Control", "private, no-store");
        return res;
      },
    };
  },
}));

const { GET } = await import("@/app/auth/callback/route");
const { proxy } = await import("@/proxy");

const SITE = "https://eureka.example.com";
const req = (path: string) => new NextRequest(new URL(path, SITE));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  pendingCookie = null;
  envMissing = false;
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  auth.getClaims.mockResolvedValue({ data: null, error: null });
});

describe("auth callback", () => {
  it("signs in with an email token and lands on My Games with the session cookie", async () => {
    pendingCookie = { name: "sb-test-auth-token", value: "session" };
    const res = await GET(req("/auth/callback?token_hash=abc&type=email"));
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "email" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${SITE}/games`);
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("session");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("also accepts Supabase's ?code= form", async () => {
    const res = await GET(req("/auth/callback?code=xyz"));
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("xyz");
    expect(res.headers.get("location")).toBe(`${SITE}/games`);
  });

  it("follows a same-site next path", async () => {
    const res = await GET(req("/auth/callback?token_hash=abc&type=email&next=%2Fgames%2F42"));
    expect(res.headers.get("location")).toBe(`${SITE}/games/42`);
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example"])(
    "never redirects off-site (next=%s)",
    async (next) => {
      const res = await GET(req(`/auth/callback?token_hash=abc&type=email&next=${encodeURIComponent(next)}`));
      expect(res.headers.get("location")).toBe(`${SITE}/games`);
    },
  );

  it("sends an expired or reused link back to sign-in with a friendly error", async () => {
    auth.verifyOtp.mockResolvedValue({ error: { message: "Email link is invalid or has expired" } });
    const res = await GET(req("/auth/callback?token_hash=old&type=email"));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in?error=link`);
  });

  it("refuses link types that aren't sign-in links", async () => {
    const res = await GET(req("/auth/callback?token_hash=abc&type=recovery"));
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in?error=link`);
  });

  it("sends a link with nothing in it back to sign-in", async () => {
    const res = await GET(req("/auth/callback"));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in?error=link`);
  });

  it("handles Supabase throwing", async () => {
    auth.exchangeCodeForSession.mockRejectedValue(new Error("network"));
    const res = await GET(req("/auth/callback?code=xyz"));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in?error=link`);
  });
});

describe("proxy", () => {
  const signedIn = () => auth.getClaims.mockResolvedValue({ data: { claims: { sub: "host-1" } }, error: null });

  it.each(["/games", "/games/42/edit"])("sends signed-out visitors from %s to sign-in", async (path) => {
    const res = await proxy(req(path));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in`);
  });

  it("treats an invalid session as signed out", async () => {
    auth.getClaims.mockResolvedValue({ data: null, error: { message: "invalid JWT" } });
    const res = await proxy(req("/games"));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in`);
  });

  it("fails closed for host pages when Supabase errors", async () => {
    auth.getClaims.mockRejectedValue(new Error("network"));
    const res = await proxy(req("/games"));
    expect(res.headers.get("location")).toBe(`${SITE}/sign-in`);
  });

  it("fails closed for host pages when Supabase isn't configured, but keeps public pages up", async () => {
    envMissing = true;
    expect((await proxy(req("/games"))).headers.get("location")).toBe(`${SITE}/sign-in`);
    expect((await proxy(req("/"))).headers.get("location")).toBeNull();
  });

  it("lets signed-in hosts through to host pages, passing refreshed cookies on", async () => {
    signedIn();
    pendingCookie = { name: "sb-test-auth-token", value: "refreshed" };
    const res = await proxy(req("/games"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("refreshed");
  });

  it("sends signed-in hosts from sign-in to My Games", async () => {
    signedIn();
    const res = await proxy(req("/sign-in"));
    expect(res.headers.get("location")).toBe(`${SITE}/games`);
  });

  it("sends signed-in hosts from the home page to My Games", async () => {
    signedIn();
    const res = await proxy(req("/"));
    expect(res.headers.get("location")).toBe(`${SITE}/games`);
  });

  it("leaves public pages alone for signed-out visitors", async () => {
    for (const path of ["/", "/sign-in", "/auth/callback"]) {
      expect((await proxy(req(path))).headers.get("location")).toBeNull();
    }
  });
});
