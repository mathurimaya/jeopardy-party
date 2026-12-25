/**
 * The state of the board editor's AI suggestions, one entry per clue, Final Round or
 * category. It lives above the dialogs, so closing one neither forgets an
 * answer the host paid for nor lets them ask twice. Nothing here saves: the
 * caller's `save` does, and only when the host accepts.
 */
import type { SaveOutcome } from "@/lib/board/autosave";
import type { CategorySuggestionState, ClueSuggestionState, FinalSuggestionState } from "./ai-actions";

/** Longer than the server's own limit, so this only catches a hung request. */
const REQUEST_TIMEOUT_MS = 90_000;

export const AI_UNREACHABLE_MESSAGE = "Couldn't get a suggestion. Check your connection, then try again.";
export const AI_SIGNED_OUT_MESSAGE = "You've been signed out. Sign in again to get suggestions.";

export type SuggestionReply = ClueSuggestionState | CategorySuggestionState | FinalSuggestionState;
export type Suggestion = Extract<SuggestionReply, { status: "suggestions" | "suggestion" | "final" }>;

export type AiRequest =
  | { status: "loading" }
  /** `error` is why the last accept didn't save. */
  | { status: "ready"; suggestion: Suggestion; accepting: boolean; error: string | null }
  | { status: "error"; message: string };

export type AiRequests = Readonly<Record<string, AiRequest>>;

export type AiEvent =
  | { type: "request"; key: string }
  | { type: "reply"; key: string; reply: SuggestionReply }
  | { type: "fail"; key: string; message: string }
  | { type: "accept"; key: string }
  | { type: "accepted"; key: string; outcome: SaveOutcome }
  | { type: "dismiss"; keys: readonly string[] };

/** One request at a time for the whole board, to protect the shared budget. */
export const isBusy = (state: AiRequests) => Object.values(state).some((entry) => entry.status === "loading");

const isWorking = (entry: AiRequest | undefined) =>
  entry?.status === "loading" || (entry?.status === "ready" && entry.accepting);

function without(state: AiRequests, keys: readonly string[]): AiRequests {
  return Object.fromEntries(Object.entries(state).filter(([key]) => !keys.includes(key)));
}

function fromReply(reply: SuggestionReply): AiRequest {
  switch (reply.status) {
    case "suggestions":
    case "suggestion":
    case "final":
      return { status: "ready", suggestion: reply, accepting: false, error: null };
    case "signed_out":
      return { status: "error", message: AI_SIGNED_OUT_MESSAGE };
    case "error":
      return { status: "error", message: reply.message };
    default:
      return { status: "error", message: AI_UNREACHABLE_MESSAGE };
  }
}

/** Returns the same object when an event doesn't apply. */
export function reduceAiRequests(state: AiRequests, event: AiEvent): AiRequests {
  if (event.type === "dismiss") {
    // Work in progress stays, or its button would come back and run it twice.
    const keys = event.keys.filter((key) => state[key] && !isWorking(state[key]));
    return keys.length ? without(state, keys) : state;
  }
  const entry = state[event.key];
  const set = (next: AiRequest) => ({ ...state, [event.key]: next });
  switch (event.type) {
    case "request":
      return isBusy(state) || isWorking(entry) ? state : set({ status: "loading" });
    case "reply":
      return entry?.status === "loading" ? set(fromReply(event.reply)) : state;
    case "fail":
      return entry?.status === "loading" ? set({ status: "error", message: event.message }) : state;
    case "accept":
      return entry?.status === "ready" && !entry.accepting ? set({ ...entry, accepting: true, error: null }) : state;
    case "accepted":
      if (entry?.status !== "ready" || !entry.accepting) return state;
      return event.outcome.ok
        ? without(state, [event.key])
        : set({ ...entry, accepting: false, error: event.outcome.message });
  }
}

/** Posts one request to the editor's suggest route. */
export async function postSuggestion(gameId: string, form: FormData): Promise<SuggestionReply> {
  const response = await fetch(`/games/${encodeURIComponent(gameId)}/edit/suggest`, {
    method: "POST",
    body: form,
    // A signed-out host is redirected to sign-in; don't post the form there.
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.type === "opaqueredirect") return { status: "signed_out" };
  if (!response.ok) throw new Error(`Suggestion request failed: ${response.status}`);
  return (await response.json()) as SuggestionReply;
}

export function createAiStore(send: (form: FormData) => Promise<SuggestionReply>) {
  let state: AiRequests = {};
  const listeners = new Set<() => void>();

  /** False when the event didn't apply. */
  function dispatch(event: AiEvent): boolean {
    const next = reduceAiRequests(state, event);
    if (next === state) return false;
    state = next;
    for (const listener of listeners) listener();
    return true;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    /** `ready` resolves once the board's own saves are done, so the AI reads them. */
    async request(key: string, fields: Record<string, string>, ready?: () => Promise<void>) {
      // Checked before any await, so a double click sends one request.
      if (!dispatch({ type: "request", key })) return;
      try {
        await ready?.();
        const form = new FormData();
        for (const [field, value] of Object.entries(fields)) form.set(field, value);
        dispatch({ type: "reply", key, reply: await send(form) });
      } catch {
        dispatch({ type: "fail", key, message: AI_UNREACHABLE_MESSAGE });
      }
    },

    async accept(key: string, save: () => Promise<SaveOutcome>) {
      if (!dispatch({ type: "accept", key })) return;
      let outcome: SaveOutcome;
      try {
        outcome = await save();
      } catch {
        outcome = { ok: false, message: "Couldn't reach the server. Check your connection, then try again." };
      }
      dispatch({ type: "accepted", key, outcome });
    },

    dismiss: (...keys: string[]) => void dispatch({ type: "dismiss", keys }),
  };
}

export type AiStore = ReturnType<typeof createAiStore>;
