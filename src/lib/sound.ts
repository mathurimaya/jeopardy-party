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

export type SoundStatus = "allowed" | "blocked" | "unavailable";

/** True once the shared context exists and the browser lets it play. */
export function isSoundRunning(): boolean {
  return context?.state === "running";
}

/**
 * Checks, without a click and without making any noise, whether the browser
 * already lets this page play audio. A context that starts running is kept as
 * the shared one (and listeners are told); a suspended one is closed so
 * getSoundContext stays null until a real unlock.
 */
export async function detectSound(
  create: () => AudioContext = () => new AudioContext(),
  waitMs = 250,
): Promise<SoundStatus> {
  if (isSoundRunning()) return "allowed";
  let probe: AudioContext;
  try {
    probe = create();
  } catch {
    return "unavailable";
  }
  try {
    if (probe.state !== "running") {
      // Without a gesture resume() usually stays pending, so don't wait long.
      await Promise.race([
        probe.resume().catch(() => {}),
        new Promise<void>((done) => setTimeout(done, waitMs)),
      ]);
    }
  } catch {
    // Treated as blocked below.
  }
  if (probe.state === "running") {
    context ??= probe;
    listeners.forEach((listener) => listener());
    return "allowed";
  }
  void Promise.resolve(probe.close?.()).catch(() => {});
  return "blocked";
}

/** The slice of window that attachSoundUnlock needs. */
export type GestureTarget = {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

/**
 * Unlocks sound on the first pointer press or key press anywhere on the page
 * (F for full screen counts), then calls `onUnlocked` and stops listening. If
 * the unlock fails the listeners stay, so the next gesture tries again.
 * Returns how to stop listening.
 */
export function attachSoundUnlock(
  target: GestureTarget,
  onUnlocked: () => void,
  unlock: () => boolean = unlockSound,
): () => void {
  const events = ["pointerdown", "keydown"];
  const stop = () => events.forEach((type) => target.removeEventListener(type, handle));
  function handle() {
    if (!unlock()) return;
    stop();
    onUnlocked();
  }
  events.forEach((type) => target.addEventListener(type, handle));
  return stop;
}
