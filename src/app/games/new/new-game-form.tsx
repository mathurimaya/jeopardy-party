"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { GAME_NAME_MAX_LENGTH } from "@/lib/games/limits";
import { BoardChoices } from "./board-choices";
import { createAnyGameAction, type NewGameState } from "./actions";
import { CUSTOM_THEME } from "./theme-choice";

const initialState: NewGameState = { status: "idle" };

/** Today's date in the host's own time zone, as YYYY-MM-DD. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function NewGameForm({ requestId }: { requestId: string }) {
  const [state, formAction, pending] = useActionState(createAnyGameAction, initialState);
  const errors = state.status === "invalid" ? state.errors : {};
  const values = state.status === "invalid" ? state.values : undefined;
  // Tracks what the host picked, for the past-date note (the field itself stays uncontrolled).
  const [date, setDate] = useState("");
  const isPast = date !== "" && date < localToday();
  // Which theme card is picked, so the button can say what the wait is for.
  const [writing, setWriting] = useState(false);
  const customError = values?.pack === CUSTOM_THEME && Boolean(errors.form);

  // The key resets the uncontrolled fields to the values echoed back after an error.
  return (
    <form
      key={state.status === "invalid" ? JSON.stringify(state.values) : "new"}
      action={formAction}
      onSubmit={(event) => setWriting(new FormData(event.currentTarget).get("pack") === CUSTOM_THEME)}
      className="space-y-6 text-left"
      noValidate
    >
      <input type="hidden" name="requestId" value={requestId} />

      <div className="space-y-2">
        <label htmlFor="name" className="block text-sm text-text-soft">
          Game name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={GAME_NAME_MAX_LENGTH}
          defaultValue={values?.name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "name-error" : undefined}
          className={inputClass}
          placeholder="Christmas Party 2026"
        />
        {errors.name && (
          <p id="name-error" role="alert" className="text-sm text-bright-amber">
            {errors.name}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="date" className="block text-sm text-text-soft">
          Date
        </label>
        <input
          id="date"
          name="date"
          type="date"
          required
          defaultValue={values?.date}
          onChange={(event) => setDate(event.target.value)}
          aria-invalid={Boolean(errors.date)}
          aria-describedby={errors.date ? "date-error" : isPast ? "date-past" : undefined}
          className={inputClass}
        />
        {errors.date ? (
          <p id="date-error" role="alert" className="text-sm text-bright-amber">
            {errors.date}
          </p>
        ) : (
          isPast && (
            <p id="date-past" className="text-sm text-text-soft">
              This date is in the past. That&apos;s fine for a practice game.
            </p>
          )
        )}
      </div>

      <BoardChoices values={values} errors={errors} allowCustomTheme />

      <label className="flex items-center gap-3 text-lg">
        <input type="checkbox" name="finalRound" className="accent-bright-amber" defaultChecked={values?.finalRound ?? true} />
        Final Round
      </label>

      {errors.form && (
        <p role="alert" className={customError ? "text-sm text-berry-lipstick" : "text-sm text-bright-amber"}>
          {errors.form}
          {customError && " Try again, or pick one of the listed themes."}
        </p>
      )}

      <Button type="submit" disabled={pending} aria-disabled={pending} className="w-full">
        {pending ? (writing ? "Writing your board…" : "Creating…") : "Create game"}
      </Button>
      {pending && writing && (
        <p role="status" className="text-center text-sm text-text-soft">
          This can take up to a minute. Keep this page open.
        </p>
      )}
    </form>
  );
}
