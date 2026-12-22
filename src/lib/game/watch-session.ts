/**
 * Keeps a copy of a session's public view up to date in the browser.
 *
 * A broadcast is treated only as a signal to reload from the server: the channel
 * is public, so its payload could have been sent by anyone who knows the id. It
 * also reloads on (re)subscribe, when the tab wakes and when the network returns,
 * because messages sent in between are lost.
 *
 * A view loaded for any reason but a broadcast may skip over what happened, so
 * onCatchUp is called just before it is shown.
 *
 * Only one reload runs at a time, with at most one more queued behind it, and
 * every answer is shown. So a flood of messages can neither hold the screen back
 * nor pile up requests.
 */
import { SESSION_EVENT, sessionChannel, type PublicView } from "./projection";

type Channel = {
  on(type: "broadcast", filter: { event: string }, callback: () => void): Channel;
  subscribe(callback: (status: string) => void): Channel;
};

export type WatchEnvironment = {
  supabase: {
    channel(name: string): Channel;
    removeChannel(channel: never): unknown;
  };
  page: EventTarget & { visibilityState: string };
  network: EventTarget;
  fetch: typeof fetch;
  onView: (view: PublicView) => void;
  onCatchUp?: () => void;
  /** Ask for the on-screen clue's picture link too (the TV only). */
  images?: boolean;
};

const TIMEOUT_MS = 8000;

/** Starts watching; call the returned function to stop. */
export function watchSession(
  sessionId: string,
  { supabase, page, network, fetch, onView, onCatchUp, images }: WatchEnvironment,
): () => void {
  let active = true;
  let running = false;
  let queued = false;
  // True until a view loaded after the latest (re)connect has been shown.
  let behind = true;

  async function load() {
    const catchingUp = behind;
    behind = false;
    let shown = false;
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/view${images ? "?display=1" : ""}`, {
        cache: "no-store",
        // A request that never answers must not block every later reload.
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return;
      const view = (await response.json()) as PublicView;
      if (!active) return;
      if (catchingUp || behind) onCatchUp?.();
      onView(view);
      shown = true;
    } catch {
      // Offline: the next signal, or coming back online, reloads again.
    } finally {
      if (catchingUp && !shown) behind = true;
    }
  }

  async function reload() {
    queued = true;
    if (running) return;
    running = true;
    while (active && queued) {
      queued = false;
      await load();
    }
    running = false;
  }

  const signal = () => void reload();
  const catchUp = () => {
    behind = true;
    signal();
  };
  const wake = () => {
    if (page.visibilityState === "visible") catchUp();
  };

  const channel = supabase
    .channel(sessionChannel(sessionId))
    .on("broadcast", { event: SESSION_EVENT }, signal)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") catchUp();
    });
  page.addEventListener("visibilitychange", wake);
  network.addEventListener("online", catchUp);
  signal();

  return () => {
    active = false;
    page.removeEventListener("visibilitychange", wake);
    network.removeEventListener("online", catchUp);
    void supabase.removeChannel(channel as never);
  };
}
