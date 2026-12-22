"use client";

import { useEffect } from "react";

/** The slice of a screen wake lock sentinel the hook uses. */
export type WakeLockSentinelLike = { release(): Promise<void> };

/** The slice of navigator.wakeLock the hook uses. */
export type WakeLockApi = {
  request(type: "screen"): Promise<WakeLockSentinelLike>;
};

/** The slice of document the hook uses. */
export type WakeLockPage = {
  visibilityState: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

/**
 * Keep the screen awake: request a screen wake lock now, ask again whenever the
 * page becomes visible (the browser drops the lock when it is hidden), and
 * release it on cleanup. Does nothing when the API is unsupported, and swallows
 * a rejected request (for example low battery). Returns a cleanup function.
 */
export function watchWakeLock(wakeLock: WakeLockApi | undefined, page: WakeLockPage): () => void {
  if (!wakeLock) return () => {};

  let stopped = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let pending = false;

  const acquire = () => {
    if (stopped || pending || sentinel) return;
    pending = true;
    let request: Promise<WakeLockSentinelLike>;
    try {
      request = wakeLock.request("screen");
    } catch {
      pending = false;
      return;
    }
    request.then(
      (next) => {
        pending = false;
        if (stopped) {
          next.release().catch(() => {});
        } else {
          sentinel = next;
        }
      },
      () => {
        pending = false;
      },
    );
  };

  const onVisibilityChange = () => {
    if (page.visibilityState === "visible") {
      // The browser released the lock when the page was hidden.
      sentinel = null;
      acquire();
    }
  };

  page.addEventListener("visibilitychange", onVisibilityChange);
  if (page.visibilityState === "visible") acquire();

  return () => {
    stopped = true;
    page.removeEventListener("visibilitychange", onVisibilityChange);
    const held = sentinel;
    sentinel = null;
    held?.release().catch(() => {});
  };
}

/** Keeps the screen awake while the component is mounted and `active` is true. */
export function useWakeLock(active = true): void {
  useEffect(() => {
    if (!active) return undefined;
    return watchWakeLock(
      typeof navigator === "undefined" ? undefined : (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock,
      document,
    );
  }, [active]);
}
