import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = { signInWithOtp: vi.fn(), signOut: vi.fn() };
const approved = new Set<string>(["host@example.com"]);
const isApprovedHostEmail = vi.fn(async (email: string) => approved.has(email));

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("@/lib/auth/allowlist", () => ({ isApprovedHostEmail }));
vi.mock("@/lib/auth/magic-link", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/auth/magic-link")>();
  // Same logic, without the real 1.5 s wait.
  return { ...real, requestMagicLink: (email: unknown, deps: import("@/lib/auth/magic-link").MagicLinkDeps) => real.requestMagicLink(email, { ...deps, minDurationMs: 0 }) };
});
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/navigation", () => ({ redirect }));
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    delete: (name: string) => jar.delete(name),
  }),
}));

const { signIn, signOut } = await import("@/app/(auth)/sign-in/actions");

const form = (email: string) => {
  const data = new FormData();
  data.set("email", email);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://eureka.example.com");
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  jar.clear();
  for (const name of ["sb-abc-auth-token.0", "sb-abc-auth-token.1", "theme"]) jar.set(name, "v");
});

describe("signIn action", () => {
  it("asks Supabase to email an approved host a link back to the callback", async () => {
    const state = await signIn({ status: "idle" }, form(" HOST@example.com "));
    expect(state).toEqual({ status: "sent" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "host@example.com",
      options: { emailRedirectTo: "https://eureka.example.com/auth/callback", shouldCreateUser: true },
    });
  });

  it("never contacts Supabase Auth for an unapproved email, with the same answer", async () => {
    const state = await signIn({ status: "idle" }, form("stranger@example.com"));
    expect(state).toEqual({ status: "sent" });
    expect(isApprovedHostEmail).toHaveBeenCalledWith("stranger@example.com");
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("hides a Supabase sending error behind the same answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.signInWithOtp.mockResolvedValue({ error: { message: "Email rate limit exceeded" } });
    expect(await signIn({ status: "idle" }, form("host@example.com"))).toEqual({ status: "sent" });
  });

  it("asks for a valid address when the email is malformed", async () => {
    expect(await signIn({ status: "idle" }, form("not-an-email"))).toEqual({ status: "invalid" });
    expect(isApprovedHostEmail).not.toHaveBeenCalled();
  });
});

describe("signOut action", () => {
  it("clears the session and returns to sign-in", async () => {
    await expect(signOut()).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("deletes the session cookies but leaves other cookies", async () => {
    await expect(signOut()).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect([...jar.keys()]).toEqual(["theme"]);
  });

  it.each([
    ["throws", () => auth.signOut.mockRejectedValue(new Error("network"))],
    ["returns an error", () => auth.signOut.mockResolvedValue({ error: { message: "server error" } })],
  ])("still signs out on this device when Supabase %s", async (_label, fail) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fail();
    await expect(signOut()).rejects.toThrow("NEXT_REDIRECT /sign-in");
    expect([...jar.keys()]).toEqual(["theme"]);
    expect(error).toHaveBeenCalled();
  });
});
