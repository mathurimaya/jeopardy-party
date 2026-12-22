"use client";

import { useEffect, useRef, useState } from "react";
import type { Save, SaveOutcome } from "@/lib/board/autosave";
import {
  ANSWER_MAX_LENGTH,
  CATEGORY_HINT_MAX_LENGTH,
  CATEGORY_TITLE_MAX_LENGTH,
  CLUE_TEXT_MAX_LENGTH,
} from "@/lib/board/edits";
import { Button } from "@/components/ui/button";
import { formatValue } from "@/lib/games/format";
import type { AiRequest } from "./ai-requests";
import { Field, SaveStatusLine } from "./clue-panel";

/** The text of one clue row, as typed. */
export type ClueText = { clueText: string; answer: string };
/** A whole column's text: the title and one entry per row. */
export type CategoryText = { title: string; clues: ClueText[] };

/** What the panel shows read-only for a row; it is never edited here. */
export type CategoryRowInfo = { value: number | null; isDoubleEureka: boolean };

export const DISCARD_PROMPT = "Discard changes?";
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
};

/** The idea as it will be sent: trimmed, and null when it is too long. */
export function ideaForAi(idea: string): string | null {
  const trimmed = idea.trim();
  return [...trimmed].length > CATEGORY_HINT_MAX_LENGTH ? null : trimmed;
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
 * The draft after an AI reply: its title and clues, row by row. Only the
 * draft; nothing is saved until the host clicks Save. The AI's text is shown
 * as text and still goes through the panel's checks on Save.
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
 * The panel's own checks before Save: every field filled in, within its
 * limit (counted in characters, so an emoji is one). A convenience for the
 * host, not a security boundary; the server checks again.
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

/** Runs the panel's checks, and only a clean draft reaches `save`. */
export async function saveIfValid(
  draft: CategoryText,
  save: (draft: CategoryText) => Promise<SaveOutcome>,
): Promise<{ checked: false; problems: DraftProblems } | { checked: true; outcome: SaveOutcome }> {
  const problems = validateDraft(draft);
  if (Object.keys(problems).length > 0) return { checked: false, problems };
  return { checked: true, outcome: await save(draft) };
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
    <p role="alert" data-field-problem className="font-medium text-sm text-berry-lipstick">
      {message}
    </p>
  );
}

/** Whether the draft differs from the text the panel opened with. */
export function isDirty(draft: CategoryText, original: CategoryText): boolean {
  if (draft.title !== original.title) return true;
  return draft.clues.some(
    (clue, row) => clue.clueText !== original.clues[row]?.clueText || clue.answer !== original.clues[row]?.answer,
  );
}

/** Whether leaving the open category panel may go ahead: asks first when there is unsaved text. */
export function mayLeave(dirty: boolean, ask: (question: string) => boolean): boolean {
  return !dirty || ask(DISCARD_PROMPT);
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
 * five clue/answer pairs, held as a local draft. Save sends them together;
 * Cancel (or closing the panel) drops them.
 */
export function CategoryPanel({
  label,
  roundLabel,
  initial,
  rows,
  onSave,
  onClose,
  onDirtyChange,
  ai,
}: {
  /** Which column this is, such as "Round 1, Films". Its accessible name. */
  label: string;
  roundLabel: string;
  initial: CategoryText;
  rows: CategoryRowInfo[];
  /** Resolves when the save finished; the parent closes the panel on success. */
  onSave: (draft: CategoryText) => Promise<SaveOutcome>;
  /** Cancel: the parent asks "Discard changes?" first when there is unsaved text. */
  onClose: () => void;
  /** So the parent can ask "Discard changes?" before Escape or an outside press. */
  onDirtyChange: (dirty: boolean) => void;
  /** Left out where AI is not offered. */
  ai?: PanelAi;
}) {
  const [draft, setDraft] = useState<CategoryText>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [idea, setIdea] = useState("");
  const [confirming, setConfirming] = useState(false);
  const dirty = isDirty(draft, initial);
  const aiRequest = ai?.request;
  const aiLoading = aiRequest?.status === "loading";
  const aiBusy = (ai?.busy ?? false) || aiLoading;
  // Read through a ref: the parent builds a new callback every render.
  const dismissRef = useRef(ai?.onDismiss);
  useEffect(() => {
    dismissRef.current = ai?.onDismiss;
  });

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  // A finished reply fills the draft (never saves it), then is forgotten.
  const reply = aiRequest?.status === "ready" ? aiRequest.suggestion : null;
  // A reply already waiting when the panel opens is old: it is dropped, never applied.
  const [applied, setApplied] = useState<unknown>(reply);
  if (reply?.status === "suggestion" && reply !== applied) {
    setApplied(reply);
    setDraft((current) => fillFromSuggestion(current, reply));
    setTried(false);
    setError(null);
  }
  useEffect(() => {
    if (reply?.status === "suggestion") dismissRef.current?.();
  }, [reply]);
  // Closing the panel forgets a finished reply; one still loading carries on.
  useEffect(() => {
    dismissRef.current?.();
    return () => dismissRef.current?.();
  }, []);

  const problems = tried ? validateDraft(draft) : {};

  async function submit() {
    if (saving) return;
    setTried(true);
    const result = await saveIfValid(draft, async (checked) => {
      setSaving(true);
      setError(null);
      return onSave(checked);
    });
    if (!result.checked) return;
    const outcome = result.outcome;
    if (outcome.ok) {
      // The parent closes the panel once saved.
      onDirtyChange(false);
      return;
    }
    setSaving(false);
    setError(outcome.message);
  }

  const setClue = (row: number, field: keyof ClueText, value: string) =>
    setDraft((current) => ({
      ...current,
      clues: current.clues.map((clue, index) => (index === row ? { ...clue, [field]: value } : clue)),
    }));

  const view = saving
    ? ({ status: "saving", error: null } as const)
    : error !== null
      ? ({ status: "error", error } as const)
      : ({ status: "idle", error: null } as const);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="sr-only">{label}</h2>
      <div aria-hidden className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <span className="max-w-full rounded-tile-editor bg-cayenne-red px-[18px] py-2 font-display text-host-category leading-none font-normal tracking-[0.02em] break-words">
          {draft.title || "Untitled"}
        </span>
        <span className="text-sm text-text-soft">{roundLabel}</span>
      </div>
      <div className="flex">
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          disabled={saving}
          onClick={() => {
            setDraft(startBlank(draft, (question) => window.confirm(question)));
            setTried(false);
            setError(null);
          }}
        >
          Start from blank
        </Button>
      </div>
      {ai && (
        <div data-panel-owned className="space-y-3">
          <Field
            label="Or describe an idea and let the AI fill the category"
            value={idea}
            max={CATEGORY_HINT_MAX_LENGTH}
            onChange={setIdea}
            onBlur={() => {}}
            onEnter={() => {}}
          />
          {!confirming && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving || aiBusy}
              onClick={() => setConfirming(true)}
            >
              {aiLoading ? "Thinking…" : "Fill with AI"}
            </Button>
          )}
          {confirming && (
            <div
              role="group"
              aria-label="Confirm AI fill"
              className="space-y-3 rounded-tile-editor bg-regal-navy p-4 shadow-[inset_0_0_0_2px_var(--french-blue)]"
            >
              <p className="font-medium text-sm text-bright-amber">{AI_RESET_WARNING}</p>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || aiBusy}
                  onClick={() => {
                    if (confirmFill(idea, ai.onFill)) setConfirming(false);
                  }}
                >
                  Reset and fill
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                  Keep my clues
                </Button>
              </div>
            </div>
          )}
          <p role="status" className="text-sm text-text-soft">
            {aiLoading
              ? "Asking the AI. This can take up to 30 seconds."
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
        value={draft.title}
        max={CATEGORY_TITLE_MAX_LENGTH}
        autoFocus
        onChange={(value) => setDraft((current) => ({ ...current, title: value }))}
        onBlur={() => {}}
      />
      <FieldProblem message={problems.title} />
      {draft.clues.map((clue, row) => {
        const info = rows[row];
        const name = info?.value != null ? formatValue(info.value) : `Row ${row + 1}`;
        const hint = rowHint(row, draft.clues.length);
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
              onChange={(value) => setClue(row, "clueText", value)}
              onBlur={() => {}}
            />
            <FieldProblem message={problems[`clueText${row}`]} />
            <Field
              label={`Answer (${name})`}
              value={clue.answer}
              max={ANSWER_MAX_LENGTH}
              onChange={(value) => setClue(row, "answer", value)}
              onBlur={() => {}}
            />
            <FieldProblem message={problems[`answer${row}`]} />
          </fieldset>
        );
      })}
      {Object.keys(problems).length > 0 && (
        <p role="alert" className="font-medium text-sm text-berry-lipstick">
          Fill in every field before saving.
        </p>
      )}
      <SaveStatusLine view={view} onRetry={() => void submit()} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving}>
          Save
        </Button>
        <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
