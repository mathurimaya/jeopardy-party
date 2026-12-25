import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EFFECTS,
  MAX_EFFECT_SECONDS,
  effectDuration,
  effectNotes,
  BUZZER_URL,
  loadBuzzerFile,
  playEffect,
  playTvEffect,
  resetBuzzerFile,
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

  it("keeps buzz and incorrect under 2 seconds", () => {
    for (const effect of ["buzz", "incorrect"] as const) {
      expect(effectDuration(effect)).toBeLessThan(MAX_EFFECT_SECONDS);
    }
  });

  it("lets the winner effect run longer but not past 4 seconds", () => {
    expect(effectDuration("winner")).toBeGreaterThan(MAX_EFFECT_SECONDS - 0.5);
    expect(effectDuration("winner")).toBeLessThanOrEqual(4);
  });

  it("makes the effects distinct", () => {
    const keys = EFFECTS.map((e) => JSON.stringify(effectNotes(e)));
    expect(new Set(keys).size).toBe(EFFECTS.length);
  });

  it("makes the click shorter and quieter than the buzz", () => {
    expect(effectDuration("click")).toBeLessThan(effectDuration("buzz"));
    const loudest = (effect: "click" | "buzz") => Math.max(...effectNotes(effect).map((n) => n.volume));
    expect(loudest("click")).toBeLessThan(Math.min(...effectNotes("buzz").map((n) => n.volume)));
    expect(loudest("click")).toBeLessThan(loudest("buzz"));
  });
});

function fakeContext(state: AudioContextState = "running") {
  const oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const gain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), value: 0 },
    connect: vi.fn(),
  });
  const sources: { buffer: unknown; connect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn> }[] = [];
  const context = {
    decodeAudioData: vi.fn().mockResolvedValue({ duration: 1 }),
    createBufferSource: vi.fn(() => {
      const s = { buffer: null as unknown, connect: vi.fn(), start: vi.fn() };
      sources.push(s);
      return s;
    }),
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
  return { context: context as unknown as AudioContext, raw: context, oscillators, sources };
}

describe("playEffect", () => {
  it("starts and stops one oscillator per note", () => {
    const { context, oscillators } = fakeContext();
    playEffect(context, "incorrect");
    expect(oscillators).toHaveLength(effectNotes("incorrect").length);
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

const okFetch = () =>
  vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });

describe("the TV buzzer file", () => {
  afterEach(() => {
    resetBuzzerFile();
    vi.restoreAllMocks();
  });

  it("plays the file for a buzz once it is loaded", async () => {
    const { context, sources, oscillators } = fakeContext();
    const fetchAudio = okFetch();
    await loadBuzzerFile(context, fetchAudio);
    playTvEffect(context, "buzz");
    expect(fetchAudio).toHaveBeenCalledExactlyOnceWith(BUZZER_URL);
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer).toEqual({ duration: 1 });
    expect(sources[0].start).toHaveBeenCalledTimes(1);
    expect(oscillators).toHaveLength(0);
  });

  it("fetches and decodes only once", async () => {
    const { context, raw } = fakeContext();
    const fetchAudio = okFetch();
    await Promise.all([loadBuzzerFile(context, fetchAudio), loadBuzzerFile(context, fetchAudio)]);
    await loadBuzzerFile(context, fetchAudio);
    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(raw.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it("plays the old buzz while the file is still loading", () => {
    const { context, sources, oscillators } = fakeContext();
    void loadBuzzerFile(context, () => new Promise(() => {}));
    playTvEffect(context, "buzz");
    expect(sources).toHaveLength(0);
    expect(oscillators).toHaveLength(effectNotes("buzz").length);
  });

  it.each([
    ["is missing", () => Promise.resolve({ ok: false, arrayBuffer: async () => new ArrayBuffer(0) })],
    ["cannot be fetched", () => Promise.reject(new Error("offline"))],
  ])("plays the old buzz when the file %s", async (_, fetchAudio) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { context, sources, oscillators } = fakeContext();
    await loadBuzzerFile(context, fetchAudio);
    playTvEffect(context, "buzz");
    expect(sources).toHaveLength(0);
    expect(oscillators).toHaveLength(effectNotes("buzz").length);
  });

  it("plays the old buzz when decoding fails, and tries again on the next load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { context, raw, sources, oscillators } = fakeContext();
    raw.decodeAudioData.mockRejectedValueOnce(new Error("bad file"));
    await loadBuzzerFile(context, okFetch());
    playTvEffect(context, "buzz");
    expect(oscillators).toHaveLength(effectNotes("buzz").length);
    await loadBuzzerFile(context, okFetch());
    playTvEffect(context, "buzz");
    expect(sources).toHaveLength(1);
  });

  it("plays the old buzz when the file cannot be played", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { context, raw, oscillators } = fakeContext();
    await loadBuzzerFile(context, okFetch());
    raw.createBufferSource.mockImplementation(() => {
      throw new Error("no source");
    });
    playTvEffect(context, "buzz");
    expect(oscillators).toHaveLength(effectNotes("buzz").length);
  });

  it("keeps the file away from other effects and from playEffect (phones)", async () => {
    const { context, sources } = fakeContext();
    await loadBuzzerFile(context, okFetch());
    playTvEffect(context, "incorrect");
    playEffect(context, "buzz");
    expect(sources).toHaveLength(0);
  });
});
