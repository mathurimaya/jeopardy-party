"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { MAX_DISPLAY_NAME_LENGTH, randomFunName } from "@/lib/game/names";
import { JOIN_ERRORS } from "../messages";
import { joinGame, type JoinState } from "./actions";
import { readRememberedName } from "./remembered-name";

const initialState: JoinState = { error: null };
const noSubscription = () => () => {};

export function JoinForm({ code, gameTitle, notice }: { code: string; gameTitle: string; notice?: string }) {
  const [state, formAction, pending] = useActionState(joinGame, initialState);
  const remembered = useSyncExternalStore(noSubscription, readRememberedName, () => "");
  const [typed, setTyped] = useState<string | null>(null);

  return (
    <form action={formAction} className="space-y-4 text-left" noValidate>
      {gameTitle && <h1 className="break-words text-center text-2xl font-bold">{gameTitle}</h1>}
      <input type="hidden" name="code" value={code} />
      {notice && !state.error && (
        <p role="alert" className="rounded-xl border border-accent/50 px-4 py-3 text-accent">
          {notice}
        </p>
      )}
      <label htmlFor="name" className="block text-sm font-medium">
        Your name
      </label>
      <input
        id="name"
        name="name"
        value={typed ?? remembered}
        onChange={(event) => setTyped(event.target.value)}
        autoComplete="nickname"
        // Counts UTF-16 units, so emoji stop a little early; the server has the real check.
        maxLength={MAX_DISPLAY_NAME_LENGTH}
        aria-invalid={state.error !== null}
        aria-describedby={state.error ? "join-error" : undefined}
        className="w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 text-lg text-foreground focus:border-accent focus:outline-none"
      />
      {state.error && (
        <p id="join-error" role="alert" className="text-sm text-accent">
          {JOIN_ERRORS[state.error]}
        </p>
      )}
      <button
        type="button"
        onClick={() => setTyped(randomFunName())}
        className="w-full rounded-xl border border-muted/40 px-4 py-3 text-lg font-semibold"
      >
        Give me a fun name
      </button>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background disabled:opacity-60"
      >
        {pending ? "Joining…" : "Join"}
      </button>
    </form>
  );
}
