/**
 * Caps whole-board AI generations per host so the API credit cannot be burned
 * by repeated clicks or a script: a few generations per window, then a
 * friendly "try again later".
 *
 * Soft cap only: counts live in memory, so each serverless instance has its
 * own and a restart clears them. Key it by the signed-in host id, never by a
 * value the client sends.
 */
import "server-only";

export const MAX_GENERATIONS = 3;
export const GENERATION_WINDOW_MS = 10 * 60_000;
const MAX_HOSTS = 10_000;

export const THROTTLE_MESSAGE =
  "You've made a few boards in a short time. Please wait about ten minutes before making another.";

export type GenerationThrottle = {
  /** Counts a generation before the AI call. False means the host must wait. */
  take(hostId: string): boolean;
};

export function createGenerationThrottle(now: () => number = Date.now): GenerationThrottle {
  const windows = new Map<string, { count: number; start: number }>();
  return {
    take(hostId) {
      const time = now();
      let window = windows.get(hostId);
      // A clock that moves backwards starts a fresh window rather than locking the host out.
      if (!window || time < window.start || time - window.start >= GENERATION_WINDOW_MS) {
        windows.delete(hostId);
        // Oldest first: a Map keeps insertion order.
        if (windows.size >= MAX_HOSTS) windows.delete(windows.keys().next().value!);
        window = { count: 0, start: time };
        windows.set(hostId, window);
      }
      if (window.count >= MAX_GENERATIONS) return false;
      window.count += 1;
      return true;
    },
  };
}

export const generationThrottle = createGenerationThrottle();
