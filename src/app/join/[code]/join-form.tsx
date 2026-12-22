"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { phoneInputClass } from "@/components/ui/input";
import { MAX_DISPLAY_NAME_LENGTH, randomFunName } from "@/lib/game/names";
import { KeepOpenTip } from "@/components/player/keep-open-tip";
import { RetentionNote } from "@/components/player/retention-note";
import { JOIN_ALERT_CLASS } from "../join-screen";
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
    <form action={formAction} className="flex flex-col gap-5 text-left" noValidate>
      {gameTitle && <h1 className="break-words text-center text-[1.75rem] leading-tight">{gameTitle}</h1>}
      <input type="hidden" name="code" value={code} />
      {notice && !state.error && (
        <p role="alert" className={JOIN_ALERT_CLASS}>
          {notice}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor="name" className="text-lg">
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
          className={phoneInputClass}
        />
        {state.error && (
          <p id="join-error" role="alert" className="text-lg text-bright-amber">
            {JOIN_ERRORS[state.error]}
          </p>
        )}
      </div>
      <Button
        variant="secondary"
        size="phone"
        // Mockup ghost button: 20px label, 3px outline.
        className="w-full text-[1.25rem]! shadow-[inset_0_0_0_3px_var(--french-blue)]!"
        onClick={() => setTyped(randomFunName())}
      >
        Give me a fun name
      </Button>
      <Button type="submit" size="phone" className="w-full" disabled={pending}>
        {pending ? "Joining…" : "Join"}
      </Button>
      <KeepOpenTip />
      <RetentionNote />
    </form>
  );
}
