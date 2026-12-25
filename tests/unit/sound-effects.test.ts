import { describe, expect, it, vi } from "vitest";
import {
  EFFECTS,
  MAX_EFFECT_SECONDS,
  effectDuration,
  effectNotes,
  playEffect,
} from "@/lib/sound-effects";

describe("effectNotes", () => {
  it.each(EFFECTS)("%s has notes with sane values", (effect) => {
    const notes = effectNotes(effect);
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) {
      expect(n.at).toBeGreaterThanOrEqual(0);
      expect(n.length).toBeGreaterThan(0);
      expect(n.frequency).toBeGreaterThan(50);
      expect(n.volume).toBeGreaterThan(0);
      expect(n.volume).toBeLessThanOrEqual(0.2);
    }
  });

  it("keeps buzz, correct and incorrect under 2 seconds", () => {
    for (const effect of ["buzz", "correct", "incorrect"] as const) {
      expect(effectDuration(effect)).toBeLessThan(MAX_EFFECT_SECONDS);
    }
  });

  it("lets the winner effect run longer but not past 4 seconds", () => {
    expect(effectDuration("winner")).toBeGreaterThan(MAX_EFFECT_SECONDS - 0.5);
    expect(effectDuration("winner")).toBeLessThanOrEqual(4);
  });

  it("makes the four effects distinct", () => {
    const keys = EFFECTS.map((e) => JSON.stringify(effectNotes(e)));
    expect(new Set(keys).size).toBe(4);
  });
});

function fakeContext(state: AudioContextState = "running") {
  const oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const gain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), value: 0 },
    connect: vi.fn(),
  });
  const context = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(gain),
    createOscillator: vi.fn(() => {
      const o = { type: "", frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      oscillators.push(o);
      return o;
    }),
  };
  return { context: context as unknown as AudioContext, raw: context, oscillators };
}

describe("playEffect", () => {
  it("starts and stops one oscillator per note", () => {
    const { context, oscillators } = fakeContext();
    playEffect(context, "correct");
    expect(oscillators).toHaveLength(effectNotes("correct").length);
    for (const o of oscillators) {
      expect(o.start).toHaveBeenCalledTimes(1);
      expect(o.stop).toHaveBeenCalledTimes(1);
    }
    expect(oscillators[0].start).toHaveBeenCalledWith(10);
  });

  it("tries to resume a suspended context without throwing", () => {
    const { context, raw } = fakeContext("suspended");
    expect(() => playEffect(context, "buzz")).not.toThrow();
    expect(raw.resume).toHaveBeenCalled();
  });

  it("tries to resume a context Safari interrupted", () => {
    const { context, raw } = fakeContext("interrupted");
    playEffect(context, "buzz");
    expect(raw.resume).toHaveBeenCalled();
  });

  it("ignores a resume that rejects", () => {
    const { context, raw } = fakeContext("suspended");
    raw.resume.mockRejectedValue(new Error("blocked"));
    expect(() => playEffect(context, "winner")).not.toThrow();
  });
});
