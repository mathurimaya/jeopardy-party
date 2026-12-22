"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { GAME_NAME_MAX_LENGTH } from "@/lib/games/limits";
import { DEFAULT_GAME_DIFFICULTY, GAME_DIFFICULTIES, type GameDifficulty } from "@/lib/game/rules";
import { CLUE_PACKS, DEFAULT_CLUE_PACK } from "@/lib/starter-bank/packs";
import { createGameAction, type NewGameState } from "./actions";

const DIFFICULTY_LABELS: Readonly<Record<GameDifficulty, string>> = {
  mixed: "Mixed",
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

const initialState: NewGameState = { status: "idle" };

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

      <fieldset className="space-y-2" aria-describedby={errors.rounds ? "rounds-error" : undefined}>
        <legend className="text-sm text-text-soft">Rounds</legend>
        <div className="flex gap-6">
          {["1", "2"].map((rounds) => (
            <label key={rounds} className="flex items-center gap-2 text-lg">
              <input type="radio" name="rounds" className="accent-bright-amber" value={rounds} defaultChecked={(values?.rounds ?? "2") === rounds} />
              {rounds === "1" ? "1 round" : "2 rounds"}
            </label>
          ))}
        </div>
        {errors.rounds && (
          <p id="rounds-error" role="alert" className="text-sm text-bright-amber">
            {errors.rounds}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2" aria-describedby={errors.pack ? "pack-error" : undefined}>
        <legend className="text-sm text-text-soft">Clues</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {CLUE_PACKS.map((pack) => (
            <label key={pack.id} className="flex items-center gap-2 text-lg">
              <input
                type="radio"
                name="pack"
                className="accent-bright-amber"
                value={pack.id}
                defaultChecked={(values?.pack ?? DEFAULT_CLUE_PACK) === pack.id}
              />
              {pack.label}
            </label>
          ))}
        </div>
        {errors.pack && (
          <p id="pack-error" role="alert" className="text-sm text-bright-amber">
            {errors.pack}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2" aria-describedby={errors.difficulty ? "difficulty-error" : "difficulty-hint"}>
        <legend className="text-sm text-text-soft">Difficulty</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {GAME_DIFFICULTIES.map((difficulty) => (
            <label
              key={difficulty}
              className="flex cursor-pointer items-center gap-2 rounded-card bg-blue-card px-4 py-3 text-lg font-medium outline-2 outline-transparent has-checked:outline-bright-amber has-focus-visible:outline-offset-2 has-focus-visible:outline-bright-amber"
            >
              <input
                type="radio"
                name="difficulty"
                className="accent-bright-amber"
                value={difficulty}
                defaultChecked={(values?.difficulty ?? DEFAULT_GAME_DIFFICULTY) === difficulty}
              />
              {DIFFICULTY_LABELS[difficulty]}
            </label>
          ))}
        </div>
        <p id="difficulty-hint" className="text-sm text-text-soft">
          Categories match this level when there are enough; otherwise the nearest levels fill in.
        </p>
        {errors.difficulty && (
          <p id="difficulty-error" role="alert" className="text-sm text-bright-amber">
            {errors.difficulty}
          </p>
        )}
      </fieldset>

      <label className="flex items-center gap-3 text-lg">
        <input type="checkbox" name="finalRound" className="accent-bright-amber" defaultChecked={values?.finalRound ?? true} />
        Final Round
      </label>

      {errors.form && (
        <p role="alert" className="text-sm text-bright-amber">
          {errors.form}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create game"}
      </Button>
    </form>
  );
}
