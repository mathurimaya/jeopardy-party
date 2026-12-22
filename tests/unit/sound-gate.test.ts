import { describe, expect, it, vi } from "vitest";
import { attachSoundUnlock, detectSound, getSoundContext, isSoundRunning } from "@/lib/sound";

const fakeContext = (state: string, resume: () => Promise<void> = () => new Promise(() => {})) => ({
  state,
  resume: vi.fn(resume),
  close: vi.fn(() => Promise.resolve()),
});

const fakeTarget = () => {
  const handlers = new Map<string, () => void>();
  return {
    handlers,
    addEventListener: (type: string, listener: () => void) => void handlers.set(type, listener),
    removeEventListener: (type: string, listener: () => void) => {
      if (handlers.get(type) === listener) handlers.delete(type);
    },
  };
};

describe("sound: auto-detect", () => {
  it("sound: button when suspended", async () => {
    const context = fakeContext("suspended");
    const status = await detectSound(() => context as unknown as AudioContext, 5);
    expect(status).toBe("blocked");
    expect(context.close).toHaveBeenCalled();
    // A blocked probe must not become the shared context.
    expect(getSoundContext()).toBeNull();
    expect(isSoundRunning()).toBe(false);
  });

  it("sound: unlock promise rejects keeps the button", async () => {
    const context = fakeContext("suspended", () => Promise.reject(new Error("blocked")));
    expect(await detectSound(() => context as unknown as AudioContext, 5)).toBe("blocked");
  });

  it("sound: no AudioContext shows no button", async () => {
    const status = await detectSound(() => {
      throw new Error("unsupported");
    });
    expect(status).toBe("unavailable");
  });

  it("sound: no button when context running", async () => {
    const context = fakeContext("running");
    expect(await detectSound(() => context as unknown as AudioContext, 5)).toBe("allowed");
    expect(getSoundContext()).toBe(context);
    expect(isSoundRunning()).toBe(true);
    // Already running: a second check makes no new context.
    const create = vi.fn();
    expect(await detectSound(create as unknown as () => AudioContext)).toBe("allowed");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("sound: gesture unlock", () => {
  it("sound: any pointer or key unlocks and hides", () => {
    for (const type of ["pointerdown", "keydown"]) {
      const target = fakeTarget();
      const unlock = vi.fn(() => true);
      const onUnlocked = vi.fn();
      attachSoundUnlock(target, onUnlocked, unlock);
      target.handlers.get(type)?.();
      expect(unlock).toHaveBeenCalledTimes(1);
      expect(onUnlocked).toHaveBeenCalledTimes(1);
      expect(target.handlers.size).toBe(0);
    }
  });

  it("keeps listening when the unlock fails", () => {
    const target = fakeTarget();
    const onUnlocked = vi.fn();
    attachSoundUnlock(target, onUnlocked, () => false);
    target.handlers.get("keydown")?.();
    expect(onUnlocked).not.toHaveBeenCalled();
    expect(target.handlers.size).toBe(2);
  });

  it("stops listening when cleaned up", () => {
    const target = fakeTarget();
    attachSoundUnlock(target, vi.fn(), () => true)();
    expect(target.handlers.size).toBe(0);
  });
});
