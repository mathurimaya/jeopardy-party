/**
 * The page's one audio context. Browsers keep audio silent until a click, so
 * unlockSound must be called from a click handler. Later sounds (such as the
 * Final Round music) play through getSoundContext.
 */
let context: AudioContext | null = null;
const listeners = new Set<() => void>();
const stateListeners = new Set<() => void>();

/** Calls `listener` each time sound is unlocked. Returns how to stop listening. */
export function onSoundUnlocked(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The unlocked context, or null if sound was never enabled. */
export function getSoundContext(): AudioContext | null {
  return context;
}

/** Makes `next` the shared context and reports its later state changes. */
function keep(next: AudioContext): AudioContext {
  context = next;
  // Safari moves a context to "interrupted" (a call, the screen sleeping).
  next.addEventListener?.("statechange", () => {
    if (context === next) stateListeners.forEach((listener) => listener());
  });
  return next;
}

/** Closes a context that will not play, so the next gesture makes a fresh one. */
function discard(dead: AudioContext): void {
  if (context === dead) context = null;
  void Promise.resolve(dead.close?.()).catch(() => {});
}

/** Forgets the shared context. Only tests need this. */
export function resetSound(): void {
  context = null;
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * True once the context says it is running and its clock moves. Safari can
 * report "running" for a context that plays nothing and whose clock is stuck.
 */
async function isAdvancing(audio: AudioContext, waitMs: number): Promise<boolean> {
  const from = audio.currentTime;
  const step = Math.max(1, Math.min(25, waitMs));
  for (let waited = 0; waited < waitMs; waited += step) {
    await pause(step);
    if (audio.state === "running" && audio.currentTime > from) return true;
  }
  return false;
}

/** Asks a context to resume. Without a gesture this can stay pending, so don't wait long. */
async function tryResume(audio: AudioContext, waitMs: number): Promise<void> {
  try {
    await Promise.race([audio.resume().catch(() => {}), pause(waitMs)]);
  } catch {
    // The caller reads the state.
  }
}

/**
 * Starts unlocking audio and plays a short test beep (not when `quiet`, for the
 * later events of one tap). Returns false if the browser cannot play sound.
 * Nothing here awaits, so it stays inside the gesture. True does not prove the
 * browser accepted it: confirmSound does.
 */
export function unlockSound(
  create: () => AudioContext = () => new AudioContext(),
  quiet = false,
): boolean {
  try {
    if (context?.state === "closed") context = null;
    const audio = context ?? keep(create());
    void audio.resume().catch(() => {});
    if (quiet) return true;

    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 660;
    volume.gain.value = 0.2;
    tone.connect(volume);
    volume.connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.3);
    listeners.forEach((listener) => listener());
    return true;
  } catch (error) {
    console.error("[sound]", error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * After a gesture: true once the shared context really plays. One that never
 * does is thrown away, so the next gesture starts again with a new one.
 */
export async function confirmSound(waitMs = 1000): Promise<boolean> {
  const audio = context;
  if (!audio) return false;
  if (await isAdvancing(audio, waitMs)) return true;
  discard(audio);
  return false;
}

export type SoundStatus = "allowed" | "blocked" | "unavailable";

/** True once the shared context exists and the browser lets it play. */
export function isSoundRunning(): boolean {
  return context?.state === "running";
}

/**
 * Checks, without a click and without making any noise, whether the browser
 * really lets this page play audio. A context that runs with a moving clock is
 * kept as the shared one (and listeners are told); any other new one is closed
 * so getSoundContext stays null until a real unlock.
 */
export async function detectSound(
  create: () => AudioContext = () => new AudioContext(),
  waitMs = 250,
): Promise<SoundStatus> {
  const kept = context;
  if (kept) {
    if (kept.state !== "running") await tryResume(kept, waitMs);
    // Suspended or interrupted: keep it, the next gesture resumes it.
    if (kept.state !== "running") return "blocked";
    if (await isAdvancing(kept, waitMs * 2)) return "allowed";
    discard(kept);
    return "blocked";
  }
  let probe: AudioContext;
  try {
    probe = create();
  } catch {
    return "unavailable";
  }
  if (probe.state !== "running") await tryResume(probe, waitMs);
  if (probe.state === "running" && (await isAdvancing(probe, waitMs * 2))) {
    // A gesture may have made the shared context while this was waiting.
    if (context) {
      discard(probe);
    } else {
      keep(probe);
      listeners.forEach((listener) => listener());
    }
    return "allowed";
  }
  discard(probe);
  return "blocked";
}

/** The slice of window that attachSoundUnlock needs. */
export type GestureTarget = {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

/**
 * Unlocks on a gesture and resolves once sound is confirmed. `quiet` skips the
 * beep while an earlier attempt is still being confirmed.
 */
function unlockAndConfirm(quiet: boolean): boolean | Promise<boolean> {
  return unlockSound(undefined, quiet) && confirmSound();
}

export type Unlock = (quiet: boolean) => boolean | Promise<boolean>;

/**
 * Unlocks sound on a tap, click or key press anywhere on the page (F for full
 * screen counts), then calls `onUnlocked` and stops listening, but only once
 * sound is confirmed. Otherwise the listeners stay, so the next gesture tries
 * again. Returns how to stop listening.
 *
 * On touch screens only the end of a tap counts as a gesture, not pointerdown.
 * iOS Safari does not send clicks on plain content up to window, so touchend is
 * listened for as well as click.
 */
export function attachSoundUnlock(
  target: GestureTarget,
  onUnlocked: () => void,
  unlock: Unlock = unlockAndConfirm,
): () => void {
  const events = ["click", "touchend", "keydown"];
  let pending = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    events.forEach((type) => target.removeEventListener(type, handle));
  };
  const finish = () => {
    if (stopped) return;
    stop();
    onUnlocked();
  };
  function handle() {
    const result = unlock(pending > 0);
    if (typeof result === "boolean") {
      if (result) finish();
      return;
    }
    pending += 1;
    void result
      .catch(() => false)
      .then((unlocked) => {
        pending -= 1;
        if (unlocked) finish();
      });
  }
  events.forEach((type) => target.addEventListener(type, handle));
  return stop;
}

/** The slice of document that runSoundGate needs. */
export type VisibilityTarget = GestureTarget & { visibilityState: string };

/**
 * Drives the "Tap for sound" button: calls `onBlocked(true)` while the page
 * cannot be heard and `onBlocked(false)` once it can. It checks on load, when
 * the context changes state and when the tab is shown again. Returns how to stop.
 */
export function runSoundGate(
  onBlocked: (blocked: boolean) => void,
  gestures: GestureTarget,
  page: VisibilityTarget,
  detect: () => Promise<SoundStatus> = detectSound,
  unlock: Unlock = unlockAndConfirm,
): () => void {
  let active = true;
  let latest = 0;
  let detach: (() => void) | null = null;
  const open = () => {
    latest += 1;
    detach?.();
    detach = null;
    onBlocked(false);
  };
  const check = () => {
    const turn = ++latest;
    void detect().then((status) => {
      if (!active || turn !== latest) return;
      if (status !== "blocked") return open();
      onBlocked(true);
      detach ??= attachSoundUnlock(gestures, open, unlock);
    });
  };
  const shown = () => {
    if (page.visibilityState === "visible") check();
  };

  page.addEventListener("visibilitychange", shown);
  stateListeners.add(check);
  check();
  return () => {
    active = false;
    stateListeners.delete(check);
    page.removeEventListener("visibilitychange", shown);
    detach?.();
  };
}
