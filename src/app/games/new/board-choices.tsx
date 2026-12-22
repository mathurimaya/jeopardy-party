"use client";

import { useState } from "react";
import { inputClass } from "@/components/ui/input";
import { GAME_THEME_MAX_LENGTH } from "@/lib/games/limits";
import { CUSTOM_THEME } from "./theme-choice";
import { DEFAULT_GAME_DIFFICULTY, GAME_DIFFICULTIES, type GameDifficulty } from "@/lib/game/rules";
import { DEFAULT_CLUE_PACK, THEMES } from "@/lib/starter-bank/packs";

const DIFFICULTY_LABELS: Readonly<Record<GameDifficulty, string>> = {
  mixed: "Mixed",
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export type BoardChoiceValues = { rounds?: string; pack?: string; difficulty?: string; theme?: string };
export type BoardChoiceErrors = { rounds?: string; pack?: string; difficulty?: string; theme?: string };

/**
 * The Rounds, Theme and Difficulty choices that decide which board is
 * generated. Shared by the New game form and the "New board..." dialog. The
 * radios are uncontrolled and submit as `rounds`, `pack` and `difficulty`.
 * `idPrefix` keeps the error and hint ids unique when two forms are on a page.
 */
export function BoardChoices({
  values,
  errors = {},
  idPrefix = "",
  allowCustomTheme = false,
}: {
  values?: BoardChoiceValues;
  errors?: BoardChoiceErrors;
  idPrefix?: string;
  /** Offer "Type any theme" (New game only; New board keeps the listed themes). */
  allowCustomTheme?: boolean;
}) {
  const [pack, setPack] = useState(values?.pack ?? DEFAULT_CLUE_PACK);
  const custom = allowCustomTheme && pack === CUSTOM_THEME;
  const themeError = `${idPrefix}theme-error`;
  const themeHint = `${idPrefix}theme-hint`;
  const roundsError = `${idPrefix}rounds-error`;
  const packError = `${idPrefix}pack-error`;
  const difficultyError = `${idPrefix}difficulty-error`;
  const difficultyHint = `${idPrefix}difficulty-hint`;
  return (
    <>
      <fieldset className="space-y-2" aria-describedby={errors.rounds ? roundsError : undefined}>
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
          <p id={roundsError} role="alert" className="text-sm text-bright-amber">
            {errors.rounds}
          </p>
        )}
      </fieldset>

      <fieldset
        className="space-y-2"
        aria-describedby={errors.pack ? packError : undefined}
        onChange={(event) => {
          const target = event.target as unknown as HTMLInputElement;
          if (target.name === "pack") setPack(target.value);
        }}
      >
        <legend className="text-sm text-text-soft">Theme</legend>
        {/* One card per registry theme. "Type any theme" (Future 2.0) joins this list as a last card. */}
        <div className="grid gap-3 sm:grid-cols-3">
          {THEMES.map((theme) => (
            <label
              key={theme.id}
              className="flex cursor-pointer items-start gap-3 rounded-card bg-blue-card px-4 py-3 outline-2 outline-transparent has-checked:outline-bright-amber has-focus-visible:outline-offset-2 has-focus-visible:outline-bright-amber"
            >
              <input
                type="radio"
                name="pack"
                className="mt-1.5 accent-bright-amber"
                value={theme.id}
                defaultChecked={(values?.pack ?? DEFAULT_CLUE_PACK) === theme.id}
              />
              <span className="flex flex-col gap-1">
                <span className="font-display text-xl tracking-[0.02em]">{theme.label}</span>
                <span className="text-sm font-medium text-text-soft">{theme.description}</span>
              </span>
            </label>
          ))}
          {allowCustomTheme && (
            <label className="flex cursor-pointer items-start gap-3 rounded-card bg-blue-card px-4 py-3 outline-2 outline-transparent has-checked:outline-bright-amber has-focus-visible:outline-offset-2 has-focus-visible:outline-bright-amber">
              <input
                type="radio"
                name="pack"
                className="mt-1.5 accent-bright-amber"
                value={CUSTOM_THEME}
                defaultChecked={values?.pack === CUSTOM_THEME}
              />
              <span className="flex flex-col gap-1">
                <span className="font-display text-xl tracking-[0.02em]">Type any theme</span>
                <span className="text-sm font-medium text-text-soft">AI writes a whole board for it.</span>
              </span>
            </label>
          )}
        </div>
        {custom && (
          <div className="space-y-2">
            <label htmlFor={`${idPrefix}theme`} className="block text-sm text-text-soft">
              Your theme
            </label>
            <input
              id={`${idPrefix}theme`}
              name="theme"
              type="text"
              required
              maxLength={GAME_THEME_MAX_LENGTH}
              defaultValue={values?.theme}
              aria-invalid={Boolean(errors.theme)}
              aria-describedby={errors.theme ? themeError : themeHint}
              className={inputClass}
              placeholder="Harry Potter night"
            />
            {errors.theme ? (
              <p id={themeError} role="alert" className="text-sm text-berry-lipstick">
                {errors.theme}
              </p>
            ) : (
              <p id={themeHint} className="text-sm text-text-soft">
                Up to {GAME_THEME_MAX_LENGTH} characters. Writing the board takes up to a minute.
              </p>
            )}
          </div>
        )}
        {errors.pack && (
          <p id={packError} role="alert" className="text-sm text-bright-amber">
            {errors.pack}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2" aria-describedby={errors.difficulty ? difficultyError : difficultyHint}>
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
        <p id={difficultyHint} className="text-sm text-text-soft">
          Categories match this level when there are enough; otherwise the nearest levels fill in.
        </p>
        {errors.difficulty && (
          <p id={difficultyError} role="alert" className="text-sm text-bright-amber">
            {errors.difficulty}
          </p>
        )}
      </fieldset>
    </>
  );
}
