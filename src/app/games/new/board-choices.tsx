"use client";

import { useState } from "react";
import { inputClass } from "@/components/ui/input";
import { GAME_THEME_MAX_LENGTH } from "@/lib/games/limits";
import { CUSTOM_THEME } from "./theme-choice";
import { DEFAULT_GAME_DIFFICULTY, GAME_DIFFICULTIES, type GameDifficulty } from "@/lib/game/rules";
import { DEFAULT_CLUE_PACK, THEMES } from "@/lib/starter-bank/packs";

export const DIFFICULTY_LABELS: Readonly<Record<GameDifficulty, string>> = {
  mixed: "Mixed",
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

/** The dropdown's last option, which reveals the theme field. */
export const CUSTOM_THEME_LABEL = "Type your own…";
const CUSTOM_THEME_HINT = "AI writes a whole board for it.";
const CUSTOM_DIFFICULTY_HINT = "Difficulty doesn’t apply to a typed theme.";

export type BoardChoiceValues = { rounds?: string; pack?: string; difficulty?: string; theme?: string };
export type BoardChoiceErrors = { rounds?: string; pack?: string; difficulty?: string; theme?: string };

/**
 * The Rounds, Theme and Difficulty choices that decide which board is
 * generated. Shared by the New game form and the editor's rebuild dialog. They
 * submit as `rounds`, `pack` and `difficulty`; the theme is one dropdown whose
 * chosen theme's description shows under it.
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
  /** Offer "Type your own..." (AI writes the board). */
  allowCustomTheme?: boolean;
}) {
  const [pack, setPack] = useState(values?.pack ?? DEFAULT_CLUE_PACK);
  const custom = allowCustomTheme && pack === CUSTOM_THEME;
  // A hidden theme is listed only for a game that already uses it, so its rebuild doesn't fall back to another.
  const themes = THEMES.filter((theme) => !theme.hidden || theme.id === values?.pack);
  const themeError = `${idPrefix}theme-error`;
  const themeHint = `${idPrefix}theme-hint`;
  const roundsError = `${idPrefix}rounds-error`;
  const packError = `${idPrefix}pack-error`;
  const packHint = `${idPrefix}pack-hint`;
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

      <div className="space-y-2">
        <label htmlFor={`${idPrefix}pack`} className="block text-sm text-text-soft">
          Theme
        </label>
        {/* One option per offered theme, then "Type your own..." where allowed. */}
        <select
          id={`${idPrefix}pack`}
          name="pack"
          value={pack}
          onChange={(event) => setPack(event.target.value)}
          aria-invalid={Boolean(errors.pack)}
          aria-describedby={errors.pack ? `${packError} ${packHint}` : packHint}
          className={`${inputClass} cursor-pointer`}
        >
          {themes.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.label}
            </option>
          ))}
          {allowCustomTheme && <option value={CUSTOM_THEME}>{CUSTOM_THEME_LABEL}</option>}
        </select>
        <p id={packHint} className="text-sm font-medium text-text-soft">
          {custom ? CUSTOM_THEME_HINT : (THEMES.find((theme) => theme.id === pack)?.description ?? "")}
        </p>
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
                Up to {GAME_THEME_MAX_LENGTH} characters. Writing the board can take a few minutes.
              </p>
            )}
          </div>
        )}
        {errors.pack && (
          <p id={packError} role="alert" className="text-sm text-bright-amber">
            {errors.pack}
          </p>
        )}
      </div>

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
          {custom ? CUSTOM_DIFFICULTY_HINT : "Categories match this level when there are enough; otherwise the nearest levels fill in."}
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
