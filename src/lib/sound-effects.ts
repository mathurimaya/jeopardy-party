/**
 * Short game sound effects, synthesised in the browser (same approach as
 * final-music). The exception is the TV's buzz, which plays a file
 * (public/audio/buzzer.mp3) and falls back to the synthesised buzz. Phones
 * call playEffect, so they never load or play the file.
 */
import type { Note } from "@/lib/final-music";
import type { FetchAudio } from "@/lib/final-music-file";

export type Effect = "buzz" | "click" | "incorrect" | "winner";

export const EFFECTS: readonly Effect[] = ["buzz", "click", "incorrect", "winner"];

/** The longest any effect except the winner fanfare may last, in seconds. */
export const MAX_EFFECT_SECONDS = 2;

type Wave = OscillatorType;

/** A note plus the wave it is played with. */
export type EffectNote = Note & { wave: Wave };

function note(at: number, frequency: number, length: number, volume: number, wave: Wave): EffectNote {
  return { at, frequency, length, volume, wave };
}

/** A quick two-tone ping: someone pressed their buzzer. */
function buzzNotes(): EffectNote[] {
  return [note(0, 880, 0.12, 0.18, "square"), note(0.09, 1174.66, 0.2, 0.16, "square")];
}

/** A tiny, quiet tick: the phone's own press. The TV plays the buzz. */
function clickNotes(): EffectNote[] {
  return [note(0, 1800, 0.03, 0.05, "triangle")];
}

/** A low, falling two-note buzz. */
function incorrectNotes(): EffectNote[] {
  return [
    note(0, 196, 0.3, 0.16, "sawtooth"),
    note(0.25, 138.59, 0.6, 0.16, "sawtooth"),
  ];
}

/** A short fanfare ending on a held chord. */
function winnerNotes(): EffectNote[] {
  const run = [523.25, 523.25, 523.25, 659.25, 783.99].map((frequency, i) =>
    note(i * 0.16, frequency, i === 4 ? 0.3 : 0.14, 0.17, "triangle"),
  );
  const chord = [523.25, 659.25, 783.99, 1046.5].map((frequency) =>
    note(0.9, frequency, 1.6, 0.12, "triangle"),
  );
  return [...run, ...chord];
}

/** The notes of one effect. Pure, so tests can check them without audio. */
export function effectNotes(effect: Effect): EffectNote[] {
  switch (effect) {
    case "buzz":
      return buzzNotes();
    case "click":
      return clickNotes();
    case "incorrect":
      return incorrectNotes();
    case "winner":
      return winnerNotes();
  }
}

/** Seconds from the start until the last note of the effect ends. */
export function effectDuration(effect: Effect): number {
  return Math.max(...effectNotes(effect).map((n) => n.at + n.length));
}

/**
 * Plays one effect now. A suspended or interrupted context is asked to resume; the notes are
 * scheduled either way and a context that stays locked is simply silent.
 */
export function playEffect(context: AudioContext, effect: Effect): void {
  resumeIfAsleep(context);
  const output = context.createGain();
  output.connect(context.destination);
  const now = context.currentTime;

  for (const n of effectNotes(effect)) {
    const start = now + n.at;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = n.wave;
    tone.frequency.value = n.frequency;
    volume.gain.setValueAtTime(n.volume, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + n.length);
    tone.connect(volume);
    volume.connect(output);
    tone.start(start);
    tone.stop(start + n.length);
  }
}

export const BUZZER_URL = "/audio/buzzer.mp3";

let buzzer: AudioBuffer | null = null;
let buzzerLoading: Promise<void> | null = null;

/**
 * Fetches and decodes the TV's buzzer file ahead of the first buzz. Calls share
 * one load; a failed one is forgotten, so the next unlock tries again. Never
 * rejects. Call it only after sound is unlocked.
 */
export function loadBuzzerFile(
  context: Pick<AudioContext, "decodeAudioData">,
  fetchAudio: FetchAudio = (url) => fetch(url),
): Promise<void> {
  buzzerLoading ??= (async () => {
    try {
      const response = await fetchAudio(BUZZER_URL);
      if (!response.ok) throw new Error("buzzer file not found");
      buzzer = await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      buzzerLoading = null;
      console.error("[sound-effects]", error instanceof Error ? error.message : error);
    }
  })();
  return buzzerLoading;
}

/** Forgets the loaded buzzer file. Only tests need this. */
export function resetBuzzerFile(): void {
  buzzer = null;
  buzzerLoading = null;
}

/**
 * Plays one effect on the TV. The buzz is the file once it is decoded; while it
 * is still loading, or if it cannot load or play, the synthesised buzz plays at
 * once instead.
 */
export function playTvEffect(context: AudioContext, effect: Effect): void {
  if (effect === "buzz" && buzzer) {
    try {
      resumeIfAsleep(context);
      const source = context.createBufferSource();
      source.buffer = buzzer;
      source.connect(context.destination);
      source.start();
      return;
    } catch (error) {
      console.error("[sound-effects]", error instanceof Error ? error.message : error);
    }
  }
  playEffect(context, effect);
}

/** Asks a suspended or interrupted context to resume, without waiting. */
function resumeIfAsleep(context: AudioContext): void {
  if (context.state === "suspended" || context.state === "interrupted") void context.resume().catch(() => {});
}
