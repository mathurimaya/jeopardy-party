import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const load = () => import("@/app/games/[gameId]/edit/edit-mode");

let saved: Map<string, string>;
const storage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
};

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("window", { localStorage: storage });
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

describe("edit mode preference", () => {
  it("is off until the host turns it on", async () => {
    expect((await load()).readEditMode()).toBe(false);
  });

  it("is restored after a reload, on or off", async () => {
    (await load()).setEditMode(true);
    vi.resetModules(); // A fresh page: only storage is left.
    const reloaded = await load();
    expect(reloaded.readEditMode()).toBe(true);
    reloaded.setEditMode(false);
    vi.resetModules();
    expect((await load()).readEditMode()).toBe(false);
  });

  it("still switches when storage is blocked", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("window", { localStorage: { getItem: blocked, setItem: blocked } });
    const { readEditMode, setEditMode } = await load();
    expect(readEditMode()).toBe(false);
    setEditMode(true);
    expect(readEditMode()).toBe(true);
  });

  it("tells subscribers, until they unsubscribe", async () => {
    const { setEditMode, subscribeEditMode } = await load();
    const listener = vi.fn();
    const stop = subscribeEditMode(listener);
    setEditMode(true);
    stop();
    setEditMode(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("switching Edit", () => {
  const run = async (next: boolean, open: "category" | "clue" | "settings" | null, closes: boolean) => {
    const { switchEditMode } = await load();
    const close = vi.fn(() => closes);
    const set = vi.fn();
    switchEditMode(next, open, close, set);
    return { close, set };
  };

  it("off closes an open clue or category panel", async () => {
    for (const open of ["clue", "category"] as const) {
      const { close, set } = await run(false, open, true);
      expect(close).toHaveBeenCalled();
      expect(set).toHaveBeenCalledWith(false);
    }
  });

  it("stays on when discarding unsaved changes is declined", async () => {
    expect((await run(false, "category", false)).set).not.toHaveBeenCalled();
  });

  it("leaves Settings open, and turning on closes nothing", async () => {
    for (const [next, open] of [[false, "settings"], [false, null], [true, "clue"]] as const) {
      const { close, set } = await run(next, open, true);
      expect(close).not.toHaveBeenCalled();
      expect(set).toHaveBeenCalledWith(next);
    }
  });
});
