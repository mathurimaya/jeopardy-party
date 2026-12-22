/**
 * The Final Round track as a file (public/audio/final-round.mp3), played through
 * the page's shared sound context. Nothing is fetched until the TV asks for it
 * after sound is unlocked, and the result is kept so the file loads only once.
 * If the file is missing or cannot be decoded there is no file player and the
 * caller falls back to the synthesised tune in final-music.ts.
 */
import { playCountdownMusic } from "@/lib/final-music";
import { FINAL_ANSWER_SECONDS } from "@/lib/game/rules";

export const FINAL_MUSIC_URL = "/audio/final-round.mp3";

/**
 * Seconds into the file where playback starts when the countdown begins, so the
 * music lines up with the clue reveal. A starting guess: tune it by listening.
 */
export const FINAL_MUSIC_START_OFFSET_SECONDS = 0;

/** The slice of the fetch API that loading needs. */
export type FetchAudio = (url: string) => Promise<{
  ok: boolean;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

let loading: Promise<AudioBuffer | null> | null = null;

/**
 * Loads and decodes the track once; later calls share the first result, even a
 * failed one (null), so a missing file is not requested again and again.
 * Call it only after sound is unlocked (browsers block audio before a click).
 */
export function loadFinalMusicFile(
  context: Pick<AudioContext, "decodeAudioData">,
  fetchAudio: FetchAudio = (url) => fetch(url),
): Promise<AudioBuffer | null> {
  loading ??= (async () => {
    try {
      const response = await fetchAudio(FINAL_MUSIC_URL);
      if (!response.ok) throw new Error("track not found");
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.error("[final-music]", error instanceof Error ? error.message : error);
      return null;
    }
  })();
  return loading;
}

/** Forgets the loaded track. Only tests need this. */
export function resetFinalMusicFile(): void {
  loading = null;
}

/**
 * Plays the track as it should sound when `remaining` seconds are left, so a
 * reloaded TV picks up where it was. Returns how to stop it, or null if the
 * countdown is already past the end of the file.
 */
export function playFinalMusicFile(
  context: AudioContext,
  buffer: AudioBuffer,
  remaining: number,
  startOffset: number = FINAL_MUSIC_START_OFFSET_SECONDS,
): (() => void) | null {
  const elapsed = Math.max(0, FINAL_ANSWER_SECONDS - remaining);
  const offset = startOffset + elapsed;
  if (offset >= buffer.duration) return null;

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start(0, offset);

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    try {
      source.stop();
    } catch {
      // Already ended.
    }
    source.disconnect();
  };
}

/** What startCountdownMusic plays with; tests swap these. */
export type CountdownMusicParts = {
  load: (context: AudioContext) => Promise<AudioBuffer | null>;
  playFile: (context: AudioContext, buffer: AudioBuffer, remaining: number) => (() => void) | null;
  playSynth: (context: AudioContext, remaining: number) => () => void;
};

/**
 * Starts the Final Round music for a countdown with `remaining` seconds left:
 * the track from its matching offset, or the synthesised tune when the file is
 * missing, cannot be decoded or cannot be played. Only one of them ever plays.
 * Returns how to stop it, which also cancels a start still waiting on the file.
 */
export function startCountdownMusic(
  context: AudioContext,
  remaining: number,
  parts: CountdownMusicParts = {
    load: (audio) => loadFinalMusicFile(audio),
    playFile: playFinalMusicFile,
    playSynth: playCountdownMusic,
  },
): () => void {
  let stopped = false;
  let stopCurrent: (() => void) | null = null;
  const requestedAt = Date.now();

  void parts
    .load(context)
    .catch(() => null)
    .then((buffer) => {
      if (stopped) return;
      // Loading took time, so the countdown has moved on.
      const left = remaining - (Date.now() - requestedAt) / 1000;
      if (left <= 0) return;
      stopCurrent = (buffer && parts.playFile(context, buffer, left)) || parts.playSynth(context, left);
    });

  return () => {
    stopped = true;
    stopCurrent?.();
    stopCurrent = null;
  };
}
