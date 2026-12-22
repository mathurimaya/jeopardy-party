import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: db.rpc }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

const { GET } = await import("@/app/api/cron/purge-sessions/route");

const FAKE = "fake-schedule-value-for-tests";

function call(authorization?: string) {
  const headers: Record<string, string> = authorization === undefined ? {} : { authorization };
  return GET(new Request("https://play.test/api/cron/purge-sessions", { headers }));
}

beforeEach(() => {
  db.rpc.mockReset().mockResolvedValue({ data: 3, error: null });
  vi.stubEnv("CRON_SECRET", FAKE);
});
afterEach(() => vi.unstubAllEnvs());

describe("the purge-sessions cron route", () => {
  it("refuses a missing header without a database call", async () => {
    expect((await call()).status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("refuses a wrong secret, a wrong scheme and a different length", async () => {
    for (const h of [`Bearer ${FAKE}x`, `Bearer wrong-value-of-same-length-ab`, FAKE, "Bearer "]) {
      expect((await call(h)).status).toBe(401);
    }
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("always refuses when the secret is unset or empty", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", undefined as unknown as string);
    expect((await call("Bearer undefined")).status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("runs the purge once and returns the count", async () => {
    const res = await call(`Bearer ${FAKE}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ purged: 3 });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.rpc).toHaveBeenCalledWith("purge_expired_sessions");
  });

  it("returns 500 without leaking the error when the call fails", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: "boom detail" } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await call(`Bearer ${FAKE}`);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("boom");
  });
});
