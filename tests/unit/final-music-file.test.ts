import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FINAL_MUSIC_START_OFFSET_SECONDS,
  FINAL_MUSIC_URL,
  loadFinalMusicFile,
  playFinalMusicFile,
  resetFinalMusicFile,
  startCountdownMusic,
  type CountdownMusicParts,
} from "@/lib/final-music-file";

const buffer = { duration: 120 } as AudioBuffer;

const fakePlayer = () => {
  const source = {
    buffer: null as AudioBuffer | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const context = {
    destination: {},
    createBufferSource: vi.fn(() => source),
    decodeAudioData: vi.fn(() => Promise.resolve(buffer)),
  };
  return { source, context };
};

const okFetch = () =>
  vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }));

beforeEach(() => {
  resetFinalMusicFile();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("final music file: loading", () => {
  it("loads and decodes the track", async () => {
    const { context } = fakePlayer();
    const fetchAudio = okFetch();
    const result = await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio);
    expect(result).toBe(buffer);
    expect(fetchAudio).toHaveBeenCalledWith(FINAL_MUSIC_URL);
  });

  it("loads only once", async () => {
    const { context } = fakePlayer();
    const fetchAudio = okFetch();
    await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio);
    await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio);
    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it("a missing file gives no player and is not requested again", async () => {
    const { context } = fakePlayer();
    const fetchAudio = vi.fn(() => Promise.resolve({ ok: false, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));
    expect(await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio)).toBeNull();
    expect(await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio)).toBeNull();
    expect(fetchAudio).toHaveBeenCalledTimes(1);
  });

  it("a failed request reports an error and gives no player", async () => {
    const { context } = fakePlayer();
    const fetchAudio = vi.fn(() => Promise.reject(new Error("offline")));
    expect(await loadFinalMusicFile(context as unknown as AudioContext, fetchAudio)).toBeNull();
    expect(console.error).toHaveBeenCalledWith("[final-music]", "offline");
  });

  it("a file that cannot be decoded gives no player", async () => {
    const { context } = fakePlayer();
    context.decodeAudioData.mockRejectedValueOnce(new Error("bad audio"));
    expect(await loadFinalMusicFile(context as unknown as AudioContext, okFetch())).toBeNull();
    expect(console.error).toHaveBeenCalledWith("[final-music]", "bad audio");
  });
});

describe("final music file: playing", () => {
  it("starts at the start offset when the countdown begins", () => {
    const { context, source } = fakePlayer();
    playFinalMusicFile(context as unknown as AudioContext, buffer, 60, 5);
    expect(source.buffer).toBe(buffer);
    expect(source.connect).toHaveBeenCalledWith(context.destination);
    expect(source.start).toHaveBeenCalledWith(0, 5);
  });

  it("uses the default start offset", () => {
    const { context, source } = fakePlayer();
    playFinalMusicFile(context as unknown as AudioContext, buffer, 60);
    expect(source.start).toHaveBeenCalledWith(0, FINAL_MUSIC_START_OFFSET_SECONDS);
  });

  it("picks up where a reloaded TV is in the countdown", () => {
    const { context, source } = fakePlayer();
    playFinalMusicFile(context as unknown as AudioContext, buffer, 45, 5);
    expect(source.start).toHaveBeenCalledWith(0, 20);
  });

  it("plays nothing when the countdown is past the end of the file", () => {
    const { context, source } = fakePlayer();
    expect(playFinalMusicFile(context as unknown as AudioContext, buffer, 10, 100)).toBeNull();
    expect(source.start).not.toHaveBeenCalled();
  });

  it("stop ends the track once", () => {
    const { context, source } = fakePlayer();
    const stop = playFinalMusicFile(context as unknown as AudioContext, buffer, 60)!;
    stop();
    stop();
    expect(source.stop).toHaveBeenCalledTimes(1);
    expect(source.disconnect).toHaveBeenCalledTimes(1);
  });

  it("stop is safe when the track already ended", () => {
    const { context, source } = fakePlayer();
    source.stop.mockImplementation(() => {
      throw new Error("InvalidStateError");
    });
    const stop = playFinalMusicFile(context as unknown as AudioContext, buffer, 60)!;
    expect(() => stop()).not.toThrow();
    expect(source.disconnect).toHaveBeenCalled();
  });
});

describe("final music: starting the countdown music", () => {
  const context = {} as AudioContext;
  const parts = (loaded: AudioBuffer | null, fileStop: (() => void) | null = vi.fn()) => {
    const synthStop = vi.fn();
    const mocks = {
      load: vi.fn(() => Promise.resolve(loaded)),
      playFile: vi.fn(() => fileStop),
      playSynth: vi.fn(() => synthStop),
    };
    return { mocks, fileStop, synthStop, parts: mocks as unknown as CountdownMusicParts };
  };

  it("plays the track at the elapsed offset and never the synthesised tune", async () => {
    const { mocks, parts: p } = parts(buffer);
    startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playFile).toHaveBeenCalled());
    const [, played, left] = mocks.playFile.mock.calls[0] as unknown as [unknown, AudioBuffer, number];
    expect(played).toBe(buffer);
    expect(left).toBeLessThanOrEqual(20);
    expect(left).toBeGreaterThan(19);
    expect(mocks.playSynth).not.toHaveBeenCalled();
  });

  it("falls back to the synthesised tune when the file is missing", async () => {
    const { mocks, parts: p } = parts(null);
    startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playSynth).toHaveBeenCalled());
    expect(mocks.playFile).not.toHaveBeenCalled();
  });

  it("falls back to the synthesised tune when the track cannot be played", async () => {
    const { mocks, parts: p } = parts(buffer, null);
    startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playSynth).toHaveBeenCalled());
    expect(mocks.playFile).toHaveBeenCalled();
  });

  it("falls back when loading itself rejects", async () => {
    const { mocks, parts: p } = parts(buffer);
    mocks.load.mockImplementation(() => Promise.reject(new Error("boom")));
    startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playSynth).toHaveBeenCalled());
  });

  it("stops the track when told to", async () => {
    const { mocks, fileStop, parts: p } = parts(buffer);
    const stop = startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playFile).toHaveBeenCalled());
    stop();
    expect(fileStop).toHaveBeenCalledTimes(1);
  });

  it("stops the synthesised tune when told to", async () => {
    const { mocks, synthStop, parts: p } = parts(null);
    const stop = startCountdownMusic(context, 20, p);
    await vi.waitFor(() => expect(mocks.playSynth).toHaveBeenCalled());
    stop();
    expect(synthStop).toHaveBeenCalledTimes(1);
  });

  it("plays nothing if stopped before the file finished loading", async () => {
    const { mocks, parts: p } = parts(buffer);
    const stop = startCountdownMusic(context, 20, p);
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.playFile).not.toHaveBeenCalled();
    expect(mocks.playSynth).not.toHaveBeenCalled();
  });

  it("plays nothing when the countdown has already run out", async () => {
    const { mocks, parts: p } = parts(buffer);
    startCountdownMusic(context, 0, p);
    await vi.waitFor(() => expect(mocks.load).toHaveBeenCalled());
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.playFile).not.toHaveBeenCalled();
    expect(mocks.playSynth).not.toHaveBeenCalled();
  });
});
