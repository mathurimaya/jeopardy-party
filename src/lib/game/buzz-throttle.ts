/**
 * Stops a held-down or scripted BUZZ button from flooding the buzz entry point:
 * each player gets a few buzzes per short window. The window is short so that
 * reopened buzzers are never blocked for long.
 *
 * Counts are kept in memory, so each serverless instance has its own.
 */
import "server-only";

export const MAX_BUZZES = 5;
export const BUZZ_WINDOW_MS = 1_000;
const MAX_PLAYERS = 10_000;

/** `take` counts a buzz; false means this player has to wait. */
export function createBuzzThrottle(now: () => number = Date.now) {
  const windows = new Map<string, { count: number; until: number }>();
  return {
    take(player: string): boolean {
      const time = now();
      let window = windows.get(player);
      if (!window || window.until <= time) {
        windows.delete(player);
        // Oldest first: a Map keeps insertion order.
        if (windows.size >= MAX_PLAYERS) windows.delete(windows.keys().next().value!);
        window = { count: 0, until: time + BUZZ_WINDOW_MS };
        windows.set(player, window);
      }
      if (window.count >= MAX_BUZZES) return false;
      window.count += 1;
      return true;
    },
  };
}

export const buzzThrottle = createBuzzThrottle();
