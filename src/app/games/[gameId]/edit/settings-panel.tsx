"use client";

import { useId } from "react";
import { saveWith, type Draft, type Save, type SaveView } from "@/lib/board/autosave";
import { Button } from "@/components/ui/button";
import { GAME_NAME_MAX_LENGTH } from "@/lib/games/limits";
import { gameDateError, gameNameError } from "@/lib/games/validate";
import { GAME_DIFFICULTIES } from "@/lib/game/rules";
import type { GameSettings } from "@/lib/games/settings";
import { LISTED_THEMES, THEMES } from "@/lib/starter-bank/packs";
import { CUSTOM_THEME_LABEL, DIFFICULTY_LABELS } from "@/app/games/new/board-choices";
import { CUSTOM_THEME } from "@/app/games/new/theme-choice";
import { updateGameSettingsAction } from "./actions";
import { Field, SaveStatusLine } from "./clue-panel";
import { NEW_BOARD_WARNING, type BoardField } from "./new-board-dialog";

/** What the Settings panel edits, as the text the save action reads. */
export type SettingsDraft = { name: string; date: string; finalRound: "true" | "false" };

export const settingsDraft = (game: { name: string; scheduled_date: string; final_round_enabled: boolean }): SettingsDraft => ({
  name: game.name,
  date: game.scheduled_date,
  finalRound: game.final_round_enabled ? "true" : "false",
});

/** The messages for what is wrong with the typed settings, by field. Same rules as the New game form. */
export function settingsErrors(values: Pick<SettingsDraft, "name" | "date">): { name?: string; date?: string } {
  const name = gameNameError(values.name.trim());
  const date = gameDateError(values.date.trim());
  return { ...(name ? { name } : {}), ...(date ? { date } : {}) };
}

/**
 * Saves the settings through the server action. Invalid text is refused here
 * with the form's own message, so the action is not called for it.
 */
export function saveSettings(gameId: string, action: Parameters<typeof saveWith>[0] = updateGameSettingsAction): Save {
  const send = saveWith(action, "gameId", gameId);
  return async (values: Draft) => {
    const errors = settingsErrors({ name: values.name ?? "", date: values.date ?? "" });
    const message = errors.name ?? errors.date;
    if (message) return { ok: false, message };
    return send(values);
  };
}

const INPUT =
  "w-full rounded-tile-editor bg-regal-navy px-4 py-3 text-[1.0625rem] leading-[1.4] font-medium text-foreground shadow-[inset_0_0_0_2px_var(--french-blue)] focus:outline-2 focus:outline-offset-0 focus:outline-bright-amber";

/** One of the choices the board is built from. Picking a value only asks; the parent confirms it. */
function BoardSelect({
  label,
  field,
  value,
  options,
  onBoardChange,
}: {
  label: string;
  field: BoardField;
  /** "" when the stored value is not one of the options. */
  value: string;
  options: readonly { value: string; label: string }[];
  onBoardChange?: (field: BoardField, value: string) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm text-text-soft">
        {label}
      </label>
      <select
        id={id}
        data-settings-field={field}
        value={value}
        disabled={!onBoardChange}
        onChange={(event) => onBoardChange?.(field, event.target.value)}
        className={`${INPUT} cursor-pointer disabled:cursor-default disabled:opacity-60`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.value === ""}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * What goes inside the editor's side panel for Settings. The panel's box, Esc,
 * outside click and focus are EditorSidePanel. Changes save automatically, except
 * the Board choices, which rebuild the board and are confirmed first.
 */
export function SettingsPanel({
  values,
  roundCount,
  view,
  onChange,
  onFlush,
  onClose,
  settings,
  onBoardChange,
}: {
  values: SettingsDraft;
  roundCount: number;
  view: SaveView;
  /** `finalRound` is saved at once; the text fields when typing pauses. */
  onChange: (field: keyof SettingsDraft, value: string) => void;
  onFlush: () => void;
  onClose: () => void;
  /** What the board was built from. Null or absent when it is not known. */
  settings?: GameSettings | null;
  /** A Board choice was picked. The choices are read-only when absent. */
  onBoardChange?: (field: BoardField, value: string) => void;
}) {
  const dateId = useId();
  const errors = settingsErrors(values);
  const on = values.finalRound === "true";
  // A typed or hidden theme, or nothing saved, is shown as its own option; "Type your own" writes a new one.
  const theme = LISTED_THEMES.find((option) => option.id === settings?.pack)?.id ?? "";
  const unlisted = settings?.themeText || THEMES.find((option) => option.id === settings?.pack)?.label || "Not saved";
  const difficulty = settings?.difficulty ?? "";
  return (
    <>
      <h2 className="font-display text-host-panel-heading font-normal tracking-[0.02em]">Settings</h2>
      <Field
        label="Game name"
        value={values.name}
        max={GAME_NAME_MAX_LENGTH}
        autoFocus
        onChange={(value) => onChange("name", value)}
        onBlur={onFlush}
      />
      {errors.name && (
        <p role="alert" className="text-sm text-bright-amber">
          {errors.name}
        </p>
      )}
      <div className="space-y-1.5">
        <label htmlFor={dateId} className="block text-sm text-text-soft">
          Date
        </label>
        <input
          id={dateId}
          type="date"
          value={values.date}
          aria-invalid={errors.date ? true : undefined}
          className={INPUT}
          onChange={(event) => {
            onChange("date", event.target.value);
          }}
          onBlur={onFlush}
        />
        {errors.date && (
          <p role="alert" className="text-sm text-bright-amber">
            {errors.date}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-tile-editor bg-regal-navy px-4 py-3 shadow-[inset_0_0_0_2px_var(--french-blue)]">
        <span aria-hidden className="text-[1.0625rem]">
          Final Round
        </span>
        {/* The switch: the knob sits left when off, right when on. */}
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Final Round"
          onClick={() => {
            onChange("finalRound", on ? "false" : "true");
            onFlush();
          }}
          className={`relative h-[26px] w-[46px] shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bright-amber ${on ? "bg-cayenne-red" : "bg-french-blue"}`}
        >
          <span
            aria-hidden
            className={`absolute top-[3px] h-5 w-5 rounded-full ${on ? "left-[23px] bg-bright-amber" : "left-[3px] bg-text-soft"}`}
          />
        </button>
      </div>
      <SaveStatusLine view={view} onRetry={onFlush} />
      <h3 className="mt-1.5 font-display text-xl leading-none font-normal tracking-[0.02em] text-text-soft">Board</h3>
      <BoardSelect
        label="Rounds"
        field="rounds"
        value={String(roundCount)}
        options={[
          { value: "1", label: "1 round" },
          { value: "2", label: "2 rounds" },
        ]}
        onBoardChange={onBoardChange}
      />
      <BoardSelect
        label="Theme"
        field="pack"
        value={theme}
        options={[
          ...(theme ? [] : [{ value: "", label: unlisted }]),
          ...LISTED_THEMES.map((option) => ({ value: option.id, label: option.label })),
          { value: CUSTOM_THEME, label: CUSTOM_THEME_LABEL },
        ]}
        onBoardChange={onBoardChange}
      />
      <BoardSelect
        label="Difficulty"
        field="difficulty"
        value={difficulty}
        options={[
          ...(difficulty ? [] : [{ value: "", label: "Not saved" }]),
          ...GAME_DIFFICULTIES.map((option) => ({ value: option, label: DIFFICULTY_LABELS[option] })),
        ]}
        onBoardChange={onBoardChange}
      />
      <p className="text-sm leading-[1.4] text-text-soft">{NEW_BOARD_WARNING}</p>
      {/* Under 900px the panel covers the board, so there is no "outside" to press. */}
      <Button onClick={onClose} className="min-[901px]:hidden">
        Done
      </Button>
    </>
  );
}
