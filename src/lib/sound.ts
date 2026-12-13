/**
 * The page's one audio context. Browsers keep audio silent until a click, so
 * unlockSound must be called from a click handler. Later sounds (such as the
 * Final Round music) play through getSoundContext.
 */
let context: AudioContext | null = null;
const listeners = new Set<() => void>();

/** Calls `listener` each time sound is unlocked. Returns how to stop listening. */
export function onSoundUnlocked(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The unlocked context, or null if sound was never enabled. */
export function getSoundContext(): AudioContext | null {
  return context;
}

/**
 * Unlocks audio and plays a short test beep. Returns false if the browser
 * cannot play sound. Nothing here awaits, so it stays inside the click.
 */
export function unlockSound(create: () => AudioContext = () => new AudioContext()): boolean {
  try {
    context ??= create();
    void context.resume().catch(() => {});

    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 660;
    volume.gain.value = 0.2;
    tone.connect(volume);
    volume.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.3);
    listeners.forEach((listener) => listener());
    return true;
  } catch (error) {
    console.error("[sound]", error instanceof Error ? error.message : error);
    return false;
  }
}
