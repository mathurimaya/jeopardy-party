/**
 * Slows down guessing of join codes: each client gets a few wrong codes per
 * window, then every lookup is refused until the window ends.
 *
 * Counts are kept in memory, so each serverless instance has its own.
 */
import "server-only";

export const MAX_WRONG_CODES = 15;
export const WRONG_CODE_WINDOW_MS = 60_000;
const MAX_CLIENTS = 10_000;

export type JoinThrottle = {
  /**
   * Counts an attempt before the code is checked, so parallel requests cannot
   * all slip through. False means the client must wait.
   */
  take(client: string): boolean;
  /** Gives the attempt back: the code was right. */
  refund(client: string): void;
};

export function createJoinThrottle(now: () => number = Date.now): JoinThrottle {
  const windows = new Map<string, { count: number; until: number }>();
  return {
    take(client) {
      const time = now();
      let window = windows.get(client);
      if (!window || window.until <= time) {
        windows.delete(client);
        // Oldest first: a Map keeps insertion order.
        if (windows.size >= MAX_CLIENTS) windows.delete(windows.keys().next().value!);
        window = { count: 0, until: time + WRONG_CODE_WINDOW_MS };
        windows.set(client, window);
      }
      if (window.count >= MAX_WRONG_CODES) return false;
      window.count += 1;
      return true;
    },
    refund(client) {
      const window = windows.get(client);
      if (window && window.count > 0) window.count -= 1;
    },
  };
}

export const joinThrottle = createJoinThrottle();

/** Who to count wrong codes against. The hosting platform sets these headers. */
export function clientKey(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
