import { describe, expect, it, vi } from "vitest";
import { watchSession } from "@/lib/game/watch-session";

/** A page, a network and a channel to poke, and fetches answered by hand. */
function setup() {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const network = new EventTarget();
  const handlers: { broadcast: () => void; status: (status: string) => void } = {
    broadcast: () => {},
    status: () => {},
  };
  const channel = {
    on(_type: "broadcast", _filter: { event: string }, callback: () => void) {
      handlers.broadcast = callback;
      return channel;
    },
    subscribe(callback: (status: string) => void) {
      handlers.status = callback;
      return channel;
    },
  };
  const supabase = { channel: vi.fn(() => channel), removeChannel: vi.fn() };
  const pending: ((response: Response) => void)[] = [];
  const fetcher = vi.fn<typeof fetch>(() => new Promise((resolve) => pending.push(resolve)));
  const onView = vi.fn();
  const onCatchUp = vi.fn();
  const stop = watchSession("s1", { supabase, page, network, fetch: fetcher, onView, onCatchUp });

  /** Answers the oldest waiting fetch and lets the watcher react. */
  async function answer(version: number, status = 200) {
    pending.shift()!(Response.json({ version }, { status }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { page, network, handlers, supabase, fetcher, onView, onCatchUp, stop, answer };
}

describe("watchSession", () => {
  it("loads the view from the server on start", async () => {
    const { fetcher, onView, answer, supabase } = setup();
    expect(supabase.channel).toHaveBeenCalledWith("session:s1");
    expect(fetcher.mock.calls[0][0]).toBe("/api/sessions/s1/view");
    await answer(1);
    expect(onView).toHaveBeenCalledExactlyOnceWith({ version: 1 });
  });

  it("flags views loaded after a (re)connect, not those a broadcast asked for", async () => {
    const { page, network, handlers, onCatchUp, answer } = setup();
    await answer(1);
    expect(onCatchUp).toHaveBeenCalledTimes(1);

    handlers.broadcast();
    await answer(2);
    expect(onCatchUp).toHaveBeenCalledTimes(1);

    handlers.status("SUBSCRIBED");
    await answer(3);
    network.dispatchEvent(new Event("online"));
    await answer(4);
    page.dispatchEvent(new Event("visibilitychange"));
    await answer(5);
    expect(onCatchUp).toHaveBeenCalledTimes(4);
  });

  it("keeps the catch-up flag until a view is shown", async () => {
    const { handlers, onCatchUp, onView, answer } = setup();
    await answer(1, 500);
    expect(onView).not.toHaveBeenCalled();
    handlers.broadcast();
    await answer(2);
    expect(onCatchUp).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it("reloads when the channel subscribes again", async () => {
    const { handlers, fetcher, answer } = setup();
    await answer(1);
    handlers.status("CHANNEL_ERROR");
    expect(fetcher).toHaveBeenCalledTimes(1);
    handlers.status("SUBSCRIBED");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("reloads when the tab wakes, not when it sleeps", async () => {
    const { page, fetcher, answer } = setup();
    await answer(1);
    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("reloads when the network returns", async () => {
    const { network, fetcher, answer } = setup();
    await answer(1);
    network.dispatchEvent(new Event("online"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("still shows answers during a flood of messages, one request at a time", async () => {
    const { handlers, fetcher, onView, answer } = setup();
    for (let i = 0; i < 50; i++) handlers.broadcast();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await answer(1);
    expect(onView).toHaveBeenLastCalledWith({ version: 1 });
    expect(fetcher).toHaveBeenCalledTimes(2);
    handlers.broadcast();
    await answer(2);
    expect(onView).toHaveBeenLastCalledWith({ version: 2 });
    await answer(3);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("keeps going after a failed request", async () => {
    const { handlers, fetcher, onView, answer } = setup();
    await answer(1, 500);
    expect(onView).not.toHaveBeenCalled();
    handlers.broadcast();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("stops listening and ignores a late answer", async () => {
    const { page, network, supabase, fetcher, onView, stop, answer } = setup();
    stop();
    await answer(1);
    page.dispatchEvent(new Event("visibilitychange"));
    network.dispatchEvent(new Event("online"));
    expect(onView).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(supabase.removeChannel).toHaveBeenCalledOnce();
  });
});
