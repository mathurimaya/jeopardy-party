import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AI_SIGNED_OUT_MESSAGE,
  AI_UNREACHABLE_MESSAGE,
  createAiStore,
  isBusy,
  postSuggestion,
  reduceAiRequests,
  type AiRequest,
  type SuggestionReply,
} from "@/app/games/[gameId]/edit/ai-requests";
import { AiSuggestions } from "@/app/games/[gameId]/edit/ai-suggestions";
import { createAutosaveStore, type Draft, type SaveOutcome } from "@/lib/board/autosave";

const clues: SuggestionReply = { status: "suggestions", suggestions: [{ clueText: "New clue", answer: "New answer" }] };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

describe("the AI request store", () => {
  it("sends one request for a double click, and none for another cell meanwhile", async () => {
    const reply = deferred<SuggestionReply>();
    const send = vi.fn(() => reply.promise);
    const store = createAiStore(send);

    const first = store.request("a", { kind: "clue", clueId: "1" });
    await store.request("a", { kind: "clue", clueId: "1" });
    await store.request("b", { kind: "clue", clueId: "2" });
    expect(isBusy(store.getState())).toBe(true);
    // A request in flight can't be dismissed, which would allow a second one.
    store.dismiss("a");
    expect(store.getState()).toEqual({ a: { status: "loading" } });

    reply.resolve(clues);
    await first;
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.getState().a).toEqual({ status: "ready", suggestion: clues, accepting: false, error: null });
  });

  it("shows what went wrong, and lets the host ask again", async () => {
    const replies: (() => Promise<SuggestionReply>)[] = [
      () => Promise.resolve({ status: "error", reason: "unavailable", message: "Not available." }),
      () => Promise.resolve({ status: "signed_out" }),
      () => Promise.reject(new Error("offline")),
    ];
    const store = createAiStore(() => replies.shift()!());
    for (const message of ["Not available.", AI_SIGNED_OUT_MESSAGE, AI_UNREACHABLE_MESSAGE]) {
      await store.request("a", {});
      expect(store.getState().a).toEqual({ status: "error", message });
    }
  });

  it("saves only on accept, and keeps the suggestion when the save fails", async () => {
    const store = createAiStore(() => Promise.resolve(clues));
    await store.request("a", {});

    const save = deferred<SaveOutcome>();
    const write = vi.fn(() => save.promise);
    expect(write).not.toHaveBeenCalled();
    const accepting = store.accept("a", write);
    await store.accept("a", write);
    store.dismiss("a");
    expect(write).toHaveBeenCalledTimes(1);
    save.resolve({ ok: false, message: "No luck." });
    await accepting;
    expect(store.getState().a).toMatchObject({ status: "ready", accepting: false, error: "No luck." });

    await store.accept("a", () => Promise.resolve({ ok: true }));
    expect(store.getState()).toEqual({});
  });

  it("dismisses without saving, and ignores events that don't apply", async () => {
    const store = createAiStore(() => Promise.resolve(clues));
    await store.request("a", {});
    store.dismiss("a");
    expect(store.getState()).toEqual({});

    const write = vi.fn();
    await store.accept("a", write);
    expect(write).not.toHaveBeenCalled();
    expect(reduceAiRequests(store.getState(), { type: "reply", key: "a", reply: clues })).toBe(store.getState());
  });
});

describe("leaving the editor mid-request", () => {
  it("tells no one once unsubscribed, and saves nothing", async () => {
    const reply = deferred<SuggestionReply>();
    const store = createAiStore(() => reply.promise);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const request = store.request("a", {});
    unsubscribe();
    listener.mockClear();

    reply.resolve(clues);
    await request;
    expect(listener).not.toHaveBeenCalled();
    // The answer only waits to be accepted; nothing applies it.
    expect(store.getState().a).toMatchObject({ status: "ready", accepting: false });
  });
});

describe("postSuggestion", () => {
  const answer = (response: object) => {
    const fetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("posts to the game's suggest route without following redirects", async () => {
    const fetch = answer({ ok: true, type: "basic", json: () => Promise.resolve(clues) });
    const form = new FormData();
    expect(await postSuggestion("g1", form)).toEqual(clues);
    expect(fetch).toHaveBeenCalledWith(
      "/games/g1/edit/suggest",
      expect.objectContaining({ method: "POST", body: form, redirect: "manual" }),
    );
  });

  it("reads a redirect as signed out, and throws on a failed request", async () => {
    answer({ ok: false, type: "opaqueredirect" });
    expect(await postSuggestion("g1", new FormData())).toEqual({ status: "signed_out" });
    answer({ ok: false, type: "basic", status: 500 });
    await expect(postSuggestion("g1", new FormData())).rejects.toThrow("500");
  });
});

describe("autosave around an accepted suggestion", () => {
  it("waits for running saves, and forgets replaced text so it isn't saved again", async () => {
    vi.useFakeTimers();
    const store = createAutosaveStore(10);
    const save = vi.fn<(values: Draft) => Promise<SaveOutcome>>(() => Promise.resolve({ ok: false, message: "No." }));
    store.edit("a", { title: "Old" }, save, "title", "Typed");

    let idle = false;
    const waited = store.whenIdle().then(() => (idle = true));
    expect(idle).toBe(false);
    await vi.advanceTimersByTimeAsync(10);
    await waited;
    expect(idle).toBe(true);

    store.discard(["a"]);
    store.flushAll();
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.values("a", { title: "Replaced" })).toEqual({ title: "Replaced" });
    vi.useRealTimers();
  });
});

describe("AiSuggestions", () => {
  const render = (request: AiRequest | undefined, busy = false, extra: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(AiSuggestions, {
        label: "Suggest a new clue",
        request,
        busy,
        values: [200, 400],
        onSuggest: () => {},
        onAccept: () => {},
        onDismiss: () => {},
        ...extra,
      }),
    ).replaceAll("<!-- -->", "");

  it("offers the button, and disables it while a request is in flight", () => {
    expect(render(undefined)).toContain("Suggest a new clue");
    expect(render(undefined)).not.toContain('disabled=""');
    expect(render({ status: "loading" }, true)).toMatch(/<button[^>]*disabled=""[^>]*>Thinking…/);
    expect(render(undefined, true)).toContain('disabled=""');
  });

  it("offers Easier, Similar and Harder for a clue, starting at Similar", () => {
    const html = render(undefined, false, { levels: true });
    expect(html).toContain(">Easier</option>");
    expect(html).toContain('value="similar" selected="">Similar</option>');
    expect(html).toContain(">Harder</option>");
    expect(render(undefined)).not.toContain("<select");
    expect(render(undefined, true, { levels: true })).toMatch(/<select[^>]*disabled=""/);
  });

  it("names its controls by row, and can leave out the busy note", () => {
    const html = render(undefined, true, { levels: true, context: "for $200", quiet: true });
    expect(html).toContain('Suggest a new clue<span class="sr-only"> for $200</span>');
    expect(html).not.toContain("Another suggestion is still loading.");
  });

  it("shows a friendly error with a retry", () => {
    const html = render({ status: "error", message: "Not available." });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Not available.");
    expect(html).toContain("Try again");
  });

  it("previews a category as escaped text, to accept or dismiss", () => {
    const html = render({
      status: "ready",
      accepting: false,
      error: null,
      suggestion: { status: "suggestion", title: "<img src=x>", clues: [{ clueText: "Clue one", answer: "One" }] },
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("Clue one");
    expect(html).toContain("200");
    expect(html).toContain("Accept category");
    expect(html).toContain("Dismiss");
  });
});

describe("a Final Round suggestion", () => {
  const reply = { status: "final", category: "<img src=x>", clueText: "Final clue", answer: "Final answer" } as const;

  it("is kept by the store, ready to accept", async () => {
    const store = createAiStore(() => Promise.resolve(reply));
    await store.request("f", { kind: "final" });
    expect(store.getState().f).toEqual({ status: "ready", suggestion: reply, accepting: false, error: null });
  });

  it("shows escaped category, clue and answer, to accept or dismiss", () => {
    const html = (accepting: boolean) =>
      renderToStaticMarkup(
        createElement(AiSuggestions, {
          label: "Suggest a new final question",
          levels: true,
          request: { status: "ready", suggestion: reply, accepting, error: null },
          busy: false,
          onSuggest: () => {},
          onAccept: () => {},
          onDismiss: () => {},
        }),
      );
    expect(html(false)).not.toContain("<img");
    for (const text of ["&lt;img", "Final clue", "Final answer", ">Accept<", "Dismiss"]) {
      expect(html(false)).toContain(text);
    }
    expect(html(true)).toContain("Saving…");
  });
});
