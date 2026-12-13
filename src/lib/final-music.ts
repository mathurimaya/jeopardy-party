/**
 * The Final Round countdown music: an original tune written for this game and
 * synthesised in the browser, so there is no audio file and nothing to license.
 */
import { FINAL_ANSWER_SECONDS } from "@/lib/game/rules";

/** `at` is seconds from the start of the countdown. */
export type Note = { at: number; frequency: number; length: number; volume: number };

const BEAT = 0.5;
// Four bars of four beats: a bass note and the three notes that answer it.
const BARS = [
  [146.83, 349.23, 440.0, 392.0],
  [116.54, 293.66, 349.23, 466.16],
  [174.61, 440.0, 523.25, 392.0],
  [110.0, 277.18, 329.63, 415.3],
];
/** The last seconds get a tick between the beats. */
const HURRY_SECONDS = 10;

export function countdownNotes(seconds: number = FINAL_ANSWER_SECONDS): Note[] {
  const notes: Note[] = [];
  const end = seconds - 1;
  for (let beat = 0; beat * BEAT < end; beat++) {
    const at = beat * BEAT;
    const frequency = BARS[Math.floor(beat / 4) % BARS.length][beat % 4];
    notes.push({ at, frequency, length: 0.45, volume: beat % 4 === 0 ? 0.2 : 0.12 });
    if (at >= seconds - HURRY_SECONDS) {
      notes.push({ at: at + BEAT / 2, frequency: 1318.5, length: 0.08, volume: 0.08 });
    }
  }
  for (const frequency of [146.83, 293.66, 440.0]) {
    notes.push({ at: end, frequency, length: 1, volume: 0.15 });
  }
  return notes;
}

/**
 * Plays the part of the tune still to come when `remaining` seconds are left, so
 * a reloaded TV picks up where it was. Returns how to stop it.
 */
export function playCountdownMusic(context: AudioContext, remaining: number): () => void {
  const elapsed = FINAL_ANSWER_SECONDS - remaining;
  const output = context.createGain();
  output.connect(context.destination);

  for (const note of countdownNotes()) {
    if (note.at < elapsed) continue;
    const start = context.currentTime + note.at - elapsed;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "triangle";
    tone.frequency.value = note.frequency;
    volume.gain.setValueAtTime(note.volume, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + note.length);
    tone.connect(volume);
    volume.connect(output);
    tone.start(start);
    tone.stop(start + note.length);
  }

  return () => output.disconnect();
}
