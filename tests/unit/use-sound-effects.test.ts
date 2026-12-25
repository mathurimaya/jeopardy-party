import { describe, expect, it, vi } from "vitest";
import type { PublicView } from "@/lib/game/projection";
import { playViewEffects, preloadSoundFiles } from "@/lib/game/use-sound-effects";
import { loadBuzzerFile, resetBuzzerFile } from "@/lib/sound-effects";

const view = (version: number, changes: Partial<PublicView> = {}): PublicView => ({
  sessionId: "s1",
  version,
  phase: "buzzers_open",
  round: 1,
  roundCount: 2,
  finalRoundEnabled: true,
  board: [],
  currentClue: { clueId: "c1", category: "Trees", value: 400, text: "A clue" },
  buzz: null,
  lockedOutPlayerIds: [],
  players: [{ id: "p1", name: "Ana", score: 0 }],
  final: null,
  ...changes,
});
const buzzed = view(2, { phase: "buzz_won", buzz: { playerId: "p1", name: "Ana" } });
const context = {} as AudioContext;

describe("playViewEffects", () => {
  it("plays the cue for a live change when sound is enabled", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, false, context, play);
    expect(play).toHaveBeenCalledExactlyOnceWith(context, "buzz");
  });

  it("plays nothing before sound is enabled", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, false, null, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays nothing for a reload or resync", () => {
    const play = vi.fn();
    playViewEffects(view(1), buzzed, true, context, play);
    playViewEffects(null, buzzed, false, context, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays nothing when a version was skipped (rapid events)", () => {
    const play = vi.fn();
    playViewEffects(view(1), { ...buzzed, version: 4 }, false, context, play);
    expect(play).not.toHaveBeenCalled();
  });

  it("plays each cue and survives an effect that throws", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const play = vi.fn(() => {
      throw new Error("audio failed");
    });
    expect(() => playViewEffects(view(1), buzzed, false, context, play)).not.toThrow();
    expect(play).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("plays the winner fanfare when the game ends", () => {
    const play = vi.fn();
    const over = view(3, { phase: "game_over", currentClue: null });
    playViewEffects(view(2, { phase: "final_reveal", currentClue: null }), over, false, context, play);
    expect(play).toHaveBeenCalledExactlyOnceWith(context, "winner");
  });
});

describe("the buzzer file on the TV", () => {
  it("plays the file once for a buzz in the view change", async () => {
    const source = { buffer: null, connect: vi.fn(), start: vi.fn() };
    const audio = {
      state: "running",
      destination: {},
      decodeAudioData: vi.fn().mockResolvedValue({}),
      createBufferSource: vi.fn(() => source),
    } as unknown as AudioContext;
    await loadBuzzerFile(audio, async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    playViewEffects(view(1), buzzed, false, audio);
    playViewEffects(buzzed, { ...buzzed, version: 3 }, false, audio);
    expect(source.start).toHaveBeenCalledTimes(1);
    resetBuzzerFile();
  });

  it("decodes only once sound is unlocked", () => {
    let current: AudioContext | null = null;
    let unlocked = () => {};
    const stop = vi.fn();
    const load = vi.fn();
    const stopPreload = preloadSoundFiles(
      () => current,
      (listener) => {
        unlocked = listener;
        return stop;
      },
      load,
    );
    expect(load).not.toHaveBeenCalled();
    current = context;
    unlocked();
    expect(load).toHaveBeenCalledExactlyOnceWith(context);
    stopPreload();
    expect(stop).toHaveBeenCalled();
  });

  it("decodes at once when sound is already unlocked", () => {
    const load = vi.fn();
    preloadSoundFiles(() => context, () => () => {}, load);
    expect(load).toHaveBeenCalledExactlyOnceWith(context);
  });
});
