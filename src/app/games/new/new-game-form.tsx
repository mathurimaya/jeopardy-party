"use client";

import { useActionState, useState } from "react";
import { GAME_NAME_MAX_LENGTH } from "@/lib/games/limits";
import { CLUE_PACKS, DEFAULT_CLUE_PACK } from "@/lib/starter-bank/packs";
import { createGameAction, type NewGameState } from "./actions";

const initialState: NewGameState = { status: "idle" };

const inputClass =
  "w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 text-lg text-foreground placeholder:text-muted/70 focus:border-accent focus:outline-none";

/** Today's date in the host's own time zone, as YYYY-MM-DD. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function NewGameForm({ requestId }: { requestId: string }) {
  const [state, formAction, pending] = useActionState(createGameAction, initialState);
  const errors = state.status === "invalid" ? state.errors : {};
  const values = state.status === "invalid" ? state.values : undefined;
  // Tracks what the host picked, for the past-date note (the field itself stays uncontrolled).
  const [date, setDate] = useState("");
  const isPast = date !== "" && date < localToday();

  // The key resets the uncontrolled fields to the values echoed back after an error.
  return (
    <form
      key={state.status === "invalid" ? JSON.stringify(state.values) : "new"}
      action={formAction}
      className="space-y-6 text-left"
      noValidate
    >
      <input type="hidden" name="requestId" value={requestId} />

      <div className="space-y-2">
        <label htmlFor="name" className="block text-sm font-medium">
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
          <p id="name-error" role="alert" className="text-sm text-accent">
            {errors.name}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="date" className="block text-sm font-medium">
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
          <p id="date-error" role="alert" className="text-sm text-accent">
            {errors.date}
          </p>
        ) : (
          isPast && (
            <p id="date-past" className="text-sm text-muted">
              This date is in the past. That&apos;s fine for a practice game.
            </p>
          )
        )}
      </div>

      <fieldset className="space-y-2" aria-describedby={errors.rounds ? "rounds-error" : undefined}>
        <legend className="text-sm font-medium">Rounds</legend>
        <div className="flex gap-6">
          {["1", "2"].map((rounds) => (
            <label key={rounds} className="flex items-center gap-2 text-lg">
              <input type="radio" name="rounds" value={rounds} defaultChecked={(values?.rounds ?? "2") === rounds} />
              {rounds === "1" ? "1 round" : "2 rounds"}
            </label>
          ))}
        </div>
        {errors.rounds && (
          <p id="rounds-error" role="alert" className="text-sm text-accent">
            {errors.rounds}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2" aria-describedby={errors.pack ? "pack-error" : undefined}>
        <legend className="text-sm font-medium">Clues</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {CLUE_PACKS.map((pack) => (
            <label key={pack.id} className="flex items-center gap-2 text-lg">
              <input
                type="radio"
                name="pack"
                value={pack.id}
                defaultChecked={(values?.pack ?? DEFAULT_CLUE_PACK) === pack.id}
              />
              {pack.label}
            </label>
          ))}
        </div>
        {errors.pack && (
          <p id="pack-error" role="alert" className="text-sm text-accent">
            {errors.pack}
          </p>
        )}
      </fieldset>

      <label className="flex items-center gap-3 text-lg">
        <input type="checkbox" name="finalRound" defaultChecked={values?.finalRound ?? true} />
        Final Round
      </label>

      {errors.form && (
        <p role="alert" className="text-sm text-accent">
          {errors.form}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create game"}
      </button>
    </form>
  );
}
