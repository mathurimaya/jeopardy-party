import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachSoundUnlock,
  confirmSound,
  detectSound,
  getSoundContext,
  isSoundRunning,
  resetSound,
  runSoundGate,
  unlockSound,
  type SoundStatus,
} from "@/lib/sound";

const fakeContext = (state: string, resume: () => Promise<void> = () => new Promise(() => {})) => ({
  state,
  resume: vi.fn(resume),
  close: vi.fn(() => Promise.resolve()),
});

const fakeTarget = () => {
  const handlers = new Map<string, () => void>();
  return {
    handlers,
    visibilityState: "visible",
    addEventListener: (type: string, listener: () => void) => void handlers.set(type, listener),
    removeEventListener: (type: string, listener: () => void) => {
      if (handlers.get(type) === listener) handlers.delete(type);
    },
  };
};

/** A context whose clock moves, as a really playing one does. */
const playingContext = () => {
  let time = 0;
  const listeners: (() => void)[] = [];
  const node = { connect: () => {}, start: () => {}, stop: () => {}, frequency: {}, gain: {} };
  return {
    state: "running",
    get currentTime() {
      return (time += 0.01);
    },
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    addEventListener: (_type: string, listener: () => void) => void listeners.push(listener),
    change: (state: string, context: { state: string }) => {
      context.state = state;
      listeners.forEach((listener) => listener());
    },
    createOscillator: vi.fn(() => node),
    createGain: () => node,
    destination: {},
  };
};

const as = (context: object) => () => context as unknown as AudioContext;
const settle = () => new Promise<void>((done) => setTimeout(done, 0));

beforeEach(() => resetSound());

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
    const context = playingContext();
    expect(await detectSound(as(context), 5)).toBe("allowed");
    expect(getSoundContext()).toBe(context);
    expect(isSoundRunning()).toBe(true);
    // Already running: a second check makes no new context.
    const create = vi.fn();
    expect(await detectSound(create as unknown as () => AudioContext)).toBe("allowed");
    expect(create).not.toHaveBeenCalled();
  });

  it("sound: running but never confirmed stays blocked", async () => {
    const context = { ...fakeContext("running"), currentTime: 0 };
    expect(await detectSound(as(context), 5)).toBe("blocked");
    expect(context.close).toHaveBeenCalled();
    expect(getSoundContext()).toBeNull();
  });

  it("sound: a kept context that is interrupted is blocked, then throws away a stuck one", async () => {
    const context = playingContext();
    await detectSound(as(context), 5);
    context.state = "interrupted";
    expect(await detectSound(as(context), 5)).toBe("blocked");
    expect(context.resume).toHaveBeenCalled();
    expect(getSoundContext()).toBe(context);

    Object.defineProperty(context, "currentTime", { get: () => 1 });
    context.state = "running";
    expect(await detectSound(as(context), 5)).toBe("blocked");
    expect(getSoundContext()).toBeNull();
  });

  it("sound: a gesture that never starts the clock is not confirmed", async () => {
    const stuck = { ...playingContext(), currentTime: 0 };
    Object.defineProperty(stuck, "currentTime", { get: () => 0 });
    expect(unlockSound(as(stuck))).toBe(true);
    expect(await confirmSound(5)).toBe(false);
    expect(getSoundContext()).toBeNull();

    const playing = playingContext();
    unlockSound(as(playing));
    expect(await confirmSound(50)).toBe(true);
  });
});

describe("sound: gesture unlock", () => {
  it("sound: any pointer or key unlocks and hides", () => {
    for (const type of ["click", "touchend", "keydown"]) {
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
    expect(target.handlers.size).toBe(3);
  });

  it("stops listening when cleaned up", () => {
    const target = fakeTarget();
    attachSoundUnlock(target, vi.fn(), () => true)();
    expect(target.handlers.size).toBe(0);
  });

  it("does not listen for pointerdown, which touch screens do not count as a gesture", () => {
    const target = fakeTarget();
    attachSoundUnlock(target, vi.fn(), () => true);
    expect(target.handlers.has("pointerdown")).toBe(false);
  });

  it("waits for confirmation, and beeps once for the events of one tap", async () => {
    const target = fakeTarget();
    const onUnlocked = vi.fn();
    let confirm: (ok: boolean) => void = () => {};
    const unlock = vi.fn<(quiet: boolean) => Promise<boolean>>(() => new Promise((done) => (confirm = done)));
    attachSoundUnlock(target, onUnlocked, unlock);

    target.handlers.get("touchend")?.();
    target.handlers.get("click")?.();
    expect(unlock.mock.calls).toEqual([[false], [true]]);
    expect(onUnlocked).not.toHaveBeenCalled();
    // An unlock that is never confirmed keeps listening.
    confirm(false);
    await settle();
    expect(onUnlocked).not.toHaveBeenCalled();
    expect(target.handlers.size).toBe(3);

    target.handlers.get("click")?.();
    confirm(true);
    await settle();
    expect(onUnlocked).toHaveBeenCalledTimes(1);
    expect(target.handlers.size).toBe(0);
  });
});

describe("sound: the gate behind the button", () => {
  const start = (statuses: SoundStatus[], unlock = () => false) => {
    const gestures = fakeTarget();
    const page = fakeTarget();
    const onBlocked = vi.fn();
    const stop = runSoundGate(onBlocked, gestures, page, async () => statuses.shift() ?? "blocked", unlock);
    return { gestures, page, onBlocked, stop };
  };

  it("hides the button only after a successful unlock", async () => {
    let works = false;
    const gate = start(["blocked"], () => works);
    await settle();
    expect(gate.onBlocked).toHaveBeenLastCalledWith(true);

    gate.gestures.handlers.get("touchend")?.();
    expect(gate.onBlocked).toHaveBeenLastCalledWith(true);
    expect(gate.gestures.handlers.size).toBe(3);

    works = true;
    gate.gestures.handlers.get("touchend")?.();
    expect(gate.onBlocked).toHaveBeenLastCalledWith(false);
    expect(gate.gestures.handlers.size).toBe(0);
    gate.stop();
  });

  it("shows the button again when the tab comes back silent", async () => {
    const gate = start(["allowed", "blocked"]);
    await settle();
    expect(gate.onBlocked).toHaveBeenLastCalledWith(false);

    gate.page.handlers.get("visibilitychange")?.();
    await settle();
    expect(gate.onBlocked).toHaveBeenLastCalledWith(true);
    expect(gate.gestures.handlers.size).toBe(3);

    gate.stop();
    expect(gate.gestures.handlers.size).toBe(0);
    expect(gate.page.handlers.size).toBe(0);
  });

  it("shows the button when the context is interrupted", async () => {
    const context = playingContext();
    unlockSound(as(context));
    const onBlocked = vi.fn();
    const stop = runSoundGate(onBlocked, fakeTarget(), fakeTarget(), () => detectSound(as(context), 5));
    await vi.waitFor(() => expect(onBlocked).toHaveBeenLastCalledWith(false));

    context.change("interrupted", context);
    await vi.waitFor(() => expect(onBlocked).toHaveBeenLastCalledWith(true));
    stop();
  });
});
