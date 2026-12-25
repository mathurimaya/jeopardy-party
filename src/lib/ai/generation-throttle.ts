/**
 * Caps AI requests per host so the API credit cannot be burned by repeated
 * clicks or a script: a few per window, then a friendly "try again later".
 * Whole boards and editor suggestions are counted separately.
 *
 * Soft cap only: counts live in memory, so each serverless instance has its
 * own and a restart clears them. Key it by the signed-in host id, never by a
 * value the client sends.
 */
import "server-only";

export const MAX_GENERATIONS = 3;
/** Clue, replacement-category and Final Round suggestions together. */
export const MAX_SUGGESTIONS = 30;
export const GENERATION_WINDOW_MS = 10 * 60_000;
const MAX_HOSTS = 10_000;

export const THROTTLE_MESSAGE =
  "You've made a few boards in a short time. Please wait about ten minutes before making another.";

export const SUGGESTION_THROTTLE_MESSAGE =
  "You've asked for a lot of suggestions in a short time. Please wait about ten minutes, or edit the board yourself.";

export type GenerationThrottle = {
  /** Counts a request before the AI call. False means the host must wait. */
  take(hostId: string): boolean;
};

export function createGenerationThrottle(
  now: () => number = Date.now,
  max: number = MAX_GENERATIONS,
): GenerationThrottle {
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
      if (window.count >= max) return false;
      window.count += 1;
      return true;
    },
  };
}

export const generationThrottle = createGenerationThrottle();
export const suggestionThrottle = createGenerationThrottle(Date.now, MAX_SUGGESTIONS);
