import { describe, expect, it, vi } from "vitest";
import { requestMagicLink, type MagicLinkDeps } from "@/lib/auth/magic-link";

function setup(overrides: Partial<MagicLinkDeps> = {}) {
  let clock = 0;
  const sent: string[] = [];
  const sleeps: number[] = [];
  const deps: MagicLinkDeps = {
    isApproved: async (email) => email === "host@example.com",
    sendLink: async (email) => {
      clock += 300;
      sent.push(email);
    },
    minDurationMs: 1500,
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    ...overrides,
  };
  return { deps, sent, sleeps, elapsed: () => clock };
}

describe("requestMagicLink", () => {
  it("sends a link to an approved email, normalized", async () => {
    const t = setup();
    await expect(requestMagicLink("  Host@Example.COM ", t.deps)).resolves.toEqual({ status: "sent" });
    expect(t.sent).toEqual(["host@example.com"]);
  });

  it("sends nothing to an unapproved email but answers exactly the same", async () => {
    const approved = setup();
    const unapproved = setup();
    const a = await requestMagicLink("host@example.com", approved.deps);
    const b = await requestMagicLink("stranger@example.com", unapproved.deps);
    expect(unapproved.sent).toEqual([]);
    expect(b).toEqual(a);
  });

  it("takes the same minimum time either way", async () => {
    const approved = setup();
    const unapproved = setup();
    await requestMagicLink("host@example.com", approved.deps);
    await requestMagicLink("stranger@example.com", unapproved.deps);
    expect(approved.elapsed()).toBe(1500);
    expect(unapproved.elapsed()).toBe(1500);
  });

  it("answers 'sent' even when sending fails, and logs it", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = setup({ sendLink: async () => { throw new Error("rate limited"); } });
    await expect(requestMagicLink("host@example.com", t.deps)).resolves.toEqual({ status: "sent" });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("answers 'sent' when the allowlist check fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = setup({ isApproved: async () => { throw new Error("db down"); } });
    await expect(requestMagicLink("host@example.com", t.deps)).resolves.toEqual({ status: "sent" });
    expect(t.sent).toEqual([]);
    error.mockRestore();
  });

  it.each([["empty", ""], ["no @", "host.example.com"], ["not text", null], ["a file", new Blob()]])(
    "rejects %s without checking the allowlist",
    async (_label, value) => {
      const isApproved = vi.fn(async () => true);
      const t = setup({ isApproved });
      await expect(requestMagicLink(value, t.deps)).resolves.toEqual({ status: "invalid" });
      expect(isApproved).not.toHaveBeenCalled();
      expect(t.sent).toEqual([]);
    },
  );
});
