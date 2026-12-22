import { describe, expect, it } from "vitest";
import { watchWakeLock, type WakeLockApi, type WakeLockPage } from "@/lib/use-wake-lock";

function fakePage(visibilityState = "visible") {
  const listeners = new Set<() => void>();
  const page: WakeLockPage & { visibilityState: string } = {
    visibilityState,
    addEventListener: (_t, l) => void listeners.add(l),
    removeEventListener: (_t, l) => void listeners.delete(l),
  };
  return {
    page,
    listeners,
    setVisibility(state: string) {
      page.visibilityState = state;
      for (const l of [...listeners]) l();
    },
  };
}

function fakeWakeLock(options: { reject?: boolean } = {}) {
  const sentinels: { released: number }[] = [];
  const calls = { count: 0 };
  const api: WakeLockApi = {
    request: async () => {
      calls.count += 1;
      if (options.reject) throw new Error("NotAllowedError");
      const sentinel = { released: 0 };
      sentinels.push(sentinel);
      return {
        release: async () => {
          sentinel.released += 1;
        },
      };
    },
  };
  return { api, sentinels, calls };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("watchWakeLock", () => {
  it("requests on start and releases on cleanup", async () => {
    const { api, sentinels } = fakeWakeLock();
    const { page, listeners } = fakePage();
    const stop = watchWakeLock(api, page);
    await flush();
    expect(sentinels).toHaveLength(1);
    stop();
    await flush();
    expect(sentinels[0].released).toBe(1);
    expect(listeners.size).toBe(0);
  });

  it("re-requests when the page becomes visible again", async () => {
    const { api, sentinels } = fakeWakeLock();
    const { page, setVisibility } = fakePage();
    const stop = watchWakeLock(api, page);
    await flush();
    setVisibility("hidden");
    await flush();
    expect(sentinels).toHaveLength(1);
    setVisibility("visible");
    await flush();
    expect(sentinels).toHaveLength(2);
    stop();
    await flush();
    expect(sentinels[1].released).toBe(1);
  });

  it("does not request while hidden at start", async () => {
    const { api, sentinels } = fakeWakeLock();
    const { page, setVisibility } = fakePage("hidden");
    watchWakeLock(api, page);
    await flush();
    expect(sentinels).toHaveLength(0);
    setVisibility("visible");
    await flush();
    expect(sentinels).toHaveLength(1);
  });

  it("does not stack requests on rapid visibility toggles", async () => {
    const { api, sentinels } = fakeWakeLock();
    const { page, setVisibility } = fakePage();
    const stop = watchWakeLock(api, page);
    setVisibility("hidden");
    setVisibility("visible");
    setVisibility("hidden");
    setVisibility("visible");
    await flush();
    expect(sentinels).toHaveLength(1);
    stop();
    await flush();
    expect(sentinels.every((s) => s.released <= 1)).toBe(true);
  });

  it("releases a lock that resolves after cleanup", async () => {
    const { api, sentinels } = fakeWakeLock();
    const { page } = fakePage();
    const stop = watchWakeLock(api, page);
    stop();
    await flush();
    expect(sentinels).toHaveLength(1);
    expect(sentinels[0].released).toBe(1);
  });

  it("is a no-op when the API is unsupported", () => {
    const { page, listeners } = fakePage();
    const stop = watchWakeLock(undefined, page);
    expect(listeners.size).toBe(0);
    expect(() => stop()).not.toThrow();
  });

  it("swallows a rejected request and tries again on the next visible", async () => {
    const { api, calls } = fakeWakeLock({ reject: true });
    const { page, setVisibility } = fakePage();
    const stop = watchWakeLock(api, page);
    await flush();
    expect(calls.count).toBe(1);
    setVisibility("hidden");
    setVisibility("visible");
    await flush();
    expect(calls.count).toBe(2);
    expect(() => stop()).not.toThrow();
  });

  it("swallows a synchronous throw from request", () => {
    const api: WakeLockApi = {
      request: () => {
        throw new Error("boom");
      },
    };
    const { page } = fakePage();
    expect(() => watchWakeLock(api, page)()).not.toThrow();
  });
});
