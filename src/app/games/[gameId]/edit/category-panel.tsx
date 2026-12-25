"use client";

import { useEffect, useRef, useState } from "react";
import type { Save, SaveOutcome, SaveView } from "@/lib/board/autosave";
import {
  ANSWER_MAX_LENGTH,
  CATEGORY_HINT_MAX_LENGTH,
  CATEGORY_TITLE_MAX_LENGTH,
  CLUE_TEXT_MAX_LENGTH,
} from "@/lib/board/edits";
import { Button } from "@/components/ui/button";
import type { SuggestionLevel } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import type { AiRequest } from "./ai-requests";
import { AiSuggestions } from "./ai-suggestions";
import { Field, SaveStatusLine } from "./clue-panel";

/** The text of one clue row, as typed. */
export type ClueText = { clueText: string; answer: string };
/** A whole column's text: the title and one entry per row. */
export type CategoryText = { title: string; clues: ClueText[] };

/** What the panel shows read-only for a row; it is never edited here. `missing` marks a row with no clue. */
export type CategoryRowInfo = { value: number | null; isDoubleEureka: boolean; missing?: boolean };

/** Which field was typed in. */
export type CategoryField = "title" | { row: number; field: keyof ClueText };

export const AUTOSAVE_NOTE = "Changes save automatically. Use Undo to go back.";
export const BLANK_PROMPT = "Clear the title and all five clues and answers?";

/** A draft with every field empty, for writing a custom category by hand. */
export function blankDraft(rowCount: number): CategoryText {
  return { title: "", clues: Array.from({ length: rowCount }, () => ({ clueText: "", answer: "" })) };
}

/** Whether any field holds text, so clearing it would lose something. */
export function hasText(draft: CategoryText): boolean {
  return draft.title !== "" || draft.clues.some((clue) => clue.clueText !== "" || clue.answer !== "");
}

/**
 * The draft to show after "Start from blank": an empty one, once the host
 * confirms. Nothing to lose means no question; a "no" keeps the old draft.
 */
export function startBlank(draft: CategoryText, ask: (question: string) => boolean): CategoryText {
  if (hasText(draft) && !ask(BLANK_PROMPT)) return draft;
  return blankDraft(draft.clues.length);
}

export const AI_RESET_WARNING = "This resets the clues in this category and loses your changes";

/** One row's own AI suggestions, the same entry its clue panel uses. */
export type PanelClueAi = {
  request: AiRequest | undefined;
  onSuggest: (level: SuggestionLevel) => void;
  onAccept: (index: number) => void;
  onDismiss: () => void;
};

/** The AI part of the panel: one request at a time for the whole board. */
export type PanelAi = {
  /** This panel's own request entry, if any. */
  request: AiRequest | undefined;
  /** Any AI request on the board is in flight. */
  busy: boolean;
  /** Asks the AI for a whole category, with the host's idea as the hint. */
  onFill: (idea: string) => void;
  /** Forgets a finished reply once it has been used or dismissed. */
  onDismiss: () => void;
  /** By row. A missing row has none. */
  clues?: readonly (PanelClueAi | undefined)[];
};

/** The idea as it will be sent: trimmed, and null when it is too long. */
export function ideaForAi(idea: string): string | null {
  const trimmed = idea.trim();
  return [...trimmed].length > CATEGORY_HINT_MAX_LENGTH ? null : trimmed;
}

/** The two ways to fill a category: from the host's idea, or the AI picks the topic. */
export type FillChoice = "populate" | "suggest";

/**
 * The hint a choice sends. "suggest" ignores the box; "populate" needs an idea
 * that fits, so null means it can't be used yet.
 */
export function hintFor(choice: FillChoice, idea: string): string | null {
  return choice === "suggest" ? "" : ideaForAi(idea) || null;
}

/**
 * What the confirm button does: sends the (trimmed) idea to the AI once and
 * reports whether it did. An idea over the limit sends nothing.
 */
export function confirmFill(idea: string, onFill: (idea: string) => void): boolean {
  const hint = ideaForAi(idea);
  if (hint === null) return false;
  onFill(hint);
  return true;
}

/**
 * The column's text after an AI reply: its title and clues, row by row. The
 * AI's text is shown as text and the server checks it again when it is saved.
 */
export function fillFromSuggestion(
  draft: CategoryText,
  suggestion: { title: string; clues: ClueText[] },
): CategoryText {
  return {
    title: suggestion.title,
    clues: draft.clues.map((_, row) => ({
      clueText: suggestion.clues[row]?.clueText ?? "",
      answer: suggestion.clues[row]?.answer ?? "",
    })),
  };
}

/** Field problems keyed "title", "clueText0", "answer0" and so on. */
export type DraftProblems = Record<string, string>;

/**
 * The panel's warnings: a field left empty, or over its limit (counted in
 * characters, so an emoji is one). They never stop a save; the server checks
 * what it stores.
 */
export function validateDraft(draft: CategoryText): DraftProblems {
  const problems: DraftProblems = {};
  const check = (key: string, value: string, max: number, name: string) => {
    if (value.trim() === "") problems[key] = `${name} can't be empty.`;
    else if ([...value].length > max) problems[key] = `${name} must be ${max} characters or fewer.`;
  };
  check("title", draft.title, CATEGORY_TITLE_MAX_LENGTH, "The category title");
  draft.clues.forEach((clue, row) => {
    check(`clueText${row}`, clue.clueText, CLUE_TEXT_MAX_LENGTH, `Clue ${row + 1}`);
    check(`answer${row}`, clue.answer, ANSWER_MAX_LENGTH, `Answer ${row + 1}`);
  });
  return problems;
}

/** A short easiest-to-hardest hint for a row. */
export function rowHint(row: number, rowCount: number): string | null {
  if (row === 0) return "Easiest";
  if (row === rowCount - 1) return "Hardest";
  return null;
}

function FieldProblem({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    // Not an alert: a blank column would read out eleven of them at once.
    <p data-field-problem className="font-medium text-sm text-bright-amber">
      {message}
    </p>
  );
}

/** The form fields replaceCategoryAction reads, apart from the category id. */
export function buildFields(draft: CategoryText): Record<string, string> {
  const fields: Record<string, string> = { title: draft.title };
  draft.clues.forEach((clue, row) => {
    fields[`clueText${row}`] = clue.clueText;
    fields[`answer${row}`] = clue.answer;
  });
  return fields;
}

/**
 * Saves the whole column at once. Typed text still queued for auto-save settles
 * first, so an older title can't land on top of this save. Only on success are
 * the column's auto-save entries and AI alternatives dropped: on failure
 * nothing is touched and the draft stays.
 */
export async function saveCategoryDraft(deps: {
  draft: CategoryText;
  whenIdle: () => Promise<void>;
  save: Save;
  onSaved: () => void;
}): Promise<SaveOutcome> {
  await deps.whenIdle();
  const outcome = await deps.save(buildFields(deps.draft));
  if (outcome.ok) deps.onSaved();
  return outcome;
}

/**
 * What goes inside the editor's side panel for one column: the title and the
 * five clue/answer pairs. There is no Save button: typed text saves as it goes
 * (`onChange`), and a whole-column change is saved by `onReplace`.
 */
export function CategoryPanel({
  label,
  roundLabel,
  values,
  rows,
  view,
  busy = false,
  onChange,
  onFlush,
  onRetry,
  onReplace,
  onClose,
  ai,
}: {
  /** Which column this is, such as "Round 1, Films". Its accessible name. */
  label: string;
  roundLabel: string;
  values: CategoryText;
  rows: CategoryRowInfo[];
  view: SaveView;
  /** A whole-column change is being saved, so nothing can be typed. */
  busy?: boolean;
  onChange: (target: CategoryField, value: string) => void;
  /** Saves typed text now instead of waiting for typing to pause. */
  onFlush: () => void;
  onRetry: () => void;
  /** Start from blank and AI fill: the whole column at once. */
  onReplace: (next: CategoryText) => void;
  onClose: () => void;
  /** Left out where AI is not offered. */
  ai?: PanelAi;
}) {
  const [idea, setIdea] = useState("");
  // The idea waiting for the host to confirm: "" when the AI picks, null when nothing was pressed.
  const [asked, setAsked] = useState<string | null>(null);
  const ask = (choice: FillChoice) => setAsked(hintFor(choice, idea));
  const aiRequest = ai?.request;
  const aiLoading = aiRequest?.status === "loading";
  const aiBusy = (ai?.busy ?? false) || aiLoading;
  // Read through refs: the parent builds new callbacks every render.
  const dismissRef = useRef(ai?.onDismiss);
  const fillRef = useRef<(suggestion: { title: string; clues: ClueText[] }) => void>(() => {});
  useEffect(() => {
    dismissRef.current = ai?.onDismiss;
    fillRef.current = (suggestion) => onReplace(fillFromSuggestion(values, suggestion));
  });

  // A finished reply is saved over the column (the host confirmed), then forgotten.
  const reply = aiRequest?.status === "ready" ? aiRequest.suggestion : null;
  // A reply already waiting when the panel opens is old: it is dropped, never applied.
  const seen = useRef(reply);
  useEffect(() => {
    if (reply?.status !== "suggestion" || reply === seen.current) return;
    seen.current = reply;
    fillRef.current(reply);
    dismissRef.current?.();
  }, [reply]);
  // Closing the panel forgets a finished reply; one still loading carries on.
  useEffect(() => {
    dismissRef.current?.();
    return () => dismissRef.current?.();
  }, []);

  const problems = validateDraft(values);

  return (
    <div className="space-y-4">
      <h2 className="sr-only">{label}</h2>
      <div aria-hidden className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <span className="max-w-full rounded-tile-editor bg-cayenne-red px-[18px] py-2 font-display text-host-category leading-none font-normal tracking-[0.02em] break-words">
          {values.title || "Untitled"}
        </span>
        <span className="text-sm text-text-soft">{roundLabel}</span>
      </div>
      <div className="space-y-1">
        <p className="text-sm text-text-soft">{AUTOSAVE_NOTE}</p>
        <SaveStatusLine view={view} onRetry={onRetry} />
      </div>
      <div className="flex">
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          disabled={busy || aiLoading}
          onClick={() => {
            if (!hasText(values)) return;
            const next = startBlank(values, (question) => window.confirm(question));
            if (next !== values) onReplace(next);
          }}
        >
          Start from blank
        </Button>
      </div>
      {ai && (
        <div data-panel-owned className="space-y-3">
          {/* A form, so Enter in the box is the same as pressing its button. */}
          <form
            className="flex flex-wrap items-center gap-x-3 gap-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask("populate");
            }}
          >
            <div className="min-w-0 flex-[1_1_12rem]">
              <Field
                label="Have an idea? Describe your category"
                value={idea}
                max={CATEGORY_HINT_MAX_LENGTH}
                onChange={(value) => {
                  setIdea(value);
                  // The question was about the old idea.
                  setAsked(null);
                }}
                onBlur={() => {}}
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={busy || aiBusy || hintFor("populate", idea) === null}
            >
              AI populate
            </Button>
          </form>
          <p className="flex items-center gap-3 text-sm text-text-soft before:h-px before:flex-1 before:bg-text-soft/40 after:h-px after:flex-1 after:bg-text-soft/40">
            or
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy || aiBusy}
            onClick={() => ask("suggest")}
          >
            Suggest a new category
          </Button>
          {asked !== null && (
            <div
              role="group"
              aria-label="Confirm new category"
              className="space-y-3 rounded-tile-editor bg-regal-navy p-4 shadow-[inset_0_0_0_2px_var(--french-blue)]"
            >
              <p className="font-medium text-sm text-bright-amber">{AI_RESET_WARNING}</p>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || aiBusy}
                  onClick={() => {
                    if (confirmFill(asked, ai.onFill)) setAsked(null);
                  }}
                >
                  Reset and fill
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setAsked(null)}>
                  Keep my clues
                </Button>
              </div>
            </div>
          )}
          <p role="status" className="text-sm text-text-soft">
            {aiLoading
              ? "Asking the AI. This can take up to a minute."
              : aiBusy
                ? "Another suggestion is still loading."
                : ""}
          </p>
          {aiRequest?.status === "error" && (
            <p role="alert" className="text-sm text-bright-amber">
              {aiRequest.message}
            </p>
          )}
        </div>
      )}
      <Field
        label="Category title"
        value={values.title}
        max={CATEGORY_TITLE_MAX_LENGTH}
        autoFocus
        readOnly={busy}
        onChange={(value) => onChange("title", value)}
        onBlur={onFlush}
      />
      <FieldProblem message={problems.title} />
      {values.clues.map((clue, row) => {
        const info = rows[row];
        const name = info?.value != null ? formatValue(info.value) : `Row ${row + 1}`;
        const hint = rowHint(row, values.clues.length);
        const locked = busy || info?.missing === true;
        const rowAi = ai?.clues?.[row];
        return (
          <fieldset key={row} data-clue-row={row} className="space-y-3 rounded-tile-editor bg-cobalt-blue p-4">
            <legend className="flex items-center gap-3 px-1">
              <span className="number-shadow font-display text-host-value leading-none font-normal text-golden-orange">
                {name}
              </span>
              {hint && <span className="text-sm text-text-soft">{hint}</span>}
              {info?.isDoubleEureka && (
                <span
                  data-double-eureka
                  className="rounded-full bg-celebration px-2 py-[3px] font-display text-xs leading-none font-normal text-bright-amber"
                >
                  Double Eureka!
                </span>
              )}
            </legend>
            <Field
              label={`Clue (${name})`}
              value={clue.clueText}
              max={CLUE_TEXT_MAX_LENGTH}
              multiline
              readOnly={locked}
              onChange={(value) => onChange({ row, field: "clueText" }, value)}
              onBlur={onFlush}
            />
            <FieldProblem message={problems[`clueText${row}`]} />
            <Field
              label={`Answer (${name})`}
              value={clue.answer}
              max={ANSWER_MAX_LENGTH}
              readOnly={locked}
              onChange={(value) => onChange({ row, field: "answer" }, value)}
              onBlur={onFlush}
            />
            <FieldProblem message={problems[`answer${row}`]} />
            {ai && rowAi && !locked && (
              <AiSuggestions
                label="Suggest a new clue"
                context={`for ${name}`}
                levels
                quiet
                busy={aiBusy}
                {...rowAi}
              />
            )}
          </fieldset>
        );
      })}
      {/* Under 900px the panel covers the board, so there is no "outside" to press. */}
      <Button onClick={onClose} className="min-[901px]:hidden">
        Done
      </Button>
    </div>
  );
}
