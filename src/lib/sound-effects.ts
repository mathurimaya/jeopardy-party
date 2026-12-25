/**
 * Short game sound effects: original sounds synthesised in the browser, so
 * there is no audio file and nothing to license. Same approach as final-music.
 */
import type { Note } from "@/lib/final-music";

export type Effect = "buzz" | "correct" | "incorrect" | "winner";

export const EFFECTS: readonly Effect[] = ["buzz", "correct", "incorrect", "winner"];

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

/** A rising major arpeggio (C, E, G, C). */
function correctNotes(): EffectNote[] {
  return [523.25, 659.25, 783.99, 1046.5].map((frequency, i) =>
    note(i * 0.1, frequency, i === 3 ? 0.5 : 0.18, 0.18, "triangle"),
  );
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
    case "correct":
      return correctNotes();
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
  if (context.state === "suspended" || context.state === "interrupted") void context.resume().catch(() => {});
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
