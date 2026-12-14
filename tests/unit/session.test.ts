import { createServerClient } from "@supabase/ssr";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const calls: string[] = [];
const io = vi.fn<() => Promise<void>>();
const getClaims = vi.fn();
const createClient = vi.fn(async () => {
  calls.push("createClient");
  return { auth: { getClaims } };
});
vi.mock("next/cache", () => ({ io }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));

const { getSignedInHost } = await import("@/lib/auth/session");

const claims = (value: object | null, error: Error | null = null) =>
  getClaims.mockResolvedValue({ data: value && { claims: value }, error });

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  io.mockResolvedValue(undefined);
});

describe("getSignedInHost", () => {
  it("returns the host after io()", async () => {
    claims({ sub: "host-1", email: "host@example.com" });
    expect(await getSignedInHost()).toEqual({ id: "host-1", email: "host@example.com" });
    expect(io).toHaveBeenCalledTimes(1);
  });

  it("handles claims without email", async () => {
    claims({ sub: "host-1" });
    expect(await getSignedInHost()).toEqual({ id: "host-1", email: null });
  });

  it("fails closed on error", async () => {
    claims({ sub: "host-1" }, new Error("expired"));
    expect(await getSignedInHost()).toBeNull();
    getClaims.mockRejectedValue(new Error("Supabase unreachable"));
    expect(await getSignedInHost()).toBeNull();
    createClient.mockRejectedValueOnce(new Error("no client"));
    expect(await getSignedInHost()).toBeNull();
  });

  it("returns the host when Supabase refreshes an expired access token", async () => {
    const jwt = (exp: number) =>
      [{ alg: "HS256", typ: "JWT" }, { sub: "host-1", email: "host@example.com", exp }, "sig"]
        .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
        .join(".");
    const now = Math.floor(Date.now() / 1000);
    const user = { id: "host-1", email: "host@example.com" };
    const session = (exp: number) => ({
      access_token: jwt(exp),
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      user,
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      Response.json(String(input).includes("/token") ? session(now + 3600) : user),
    );
    // The real Supabase client, holding a session that expired a minute ago.
    const client = createServerClient("https://test.supabase.co", "anon-key", {
      cookies: {
        getAll: () => [{ name: "sb-test-auth-token", value: JSON.stringify(session(now - 60)) }],
        setAll: () => {},
      },
      global: { fetch },
    });
    createClient.mockResolvedValueOnce(client as never);

    expect(await getSignedInHost()).toEqual({ id: "host-1", email: "host@example.com" });
    expect(String(fetch.mock.calls[0][0])).toContain("grant_type=refresh_token");
  });

  it("returns null with no session", async () => {
    claims(null);
    expect(await getSignedInHost()).toBeNull();
  });

  it("awaits io() before creating the client", async () => {
    let release!: () => void;
    io.mockImplementation(() => {
      calls.push("io");
      return new Promise<void>((resolve) => (release = resolve));
    });
    claims({ sub: "host-1" });
    const pending = getSignedInHost();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toEqual(["io"]);
    release();
    await pending;
    expect(calls).toEqual(["io", "createClient"]);
  });

  it("lets an aborted prerender through instead of reading it as signed out", async () => {
    io.mockRejectedValue(new Error("prerender aborted"));
    await expect(getSignedInHost()).rejects.toThrow("prerender aborted");
    expect(createClient).not.toHaveBeenCalled();
  });
});
