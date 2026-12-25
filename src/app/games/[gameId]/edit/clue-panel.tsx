"use client";

import { useId, type ReactNode } from "react";
import type { SaveView } from "@/lib/board/autosave";
import { ANSWER_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH } from "@/lib/board/edits";
import { Button } from "@/components/ui/button";

const INPUT =
  "w-full rounded-tile-editor bg-regal-navy px-4 py-3 text-[1.0625rem] leading-[1.4] font-medium text-foreground shadow-[inset_0_0_0_2px_var(--french-blue)] focus:outline-2 focus:outline-offset-0 focus:outline-bright-amber read-only:cursor-default read-only:shadow-none";

/** A text input or box that stops at its limit and shows how much is used. */
export function Field({
  label,
  value,
  max,
  multiline = false,
  autoFocus = false,
  readOnly = false,
  onChange,
  onBlur,
  onEnter,
}: {
  label: string;
  value: string;
  max: number;
  multiline?: boolean;
  autoFocus?: boolean;
  /** Shown but not changeable. */
  readOnly?: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
  onEnter?: () => void;
}) {
  const id = useId();
  const shared = {
    id,
    value,
    maxLength: max,
    autoFocus,
    readOnly,
    onBlur,
    "aria-describedby": `${id}-count`,
    className: INPUT,
  };
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm text-text-soft">
        {label}
      </label>
      {multiline ? (
        <textarea {...shared} rows={4} className={`${INPUT} min-h-[7.5rem]`} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input
          {...shared}
          type="text"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (onEnter && (event.key === "Enter" || event.key === "Escape")) {
              event.preventDefault();
              onEnter();
            }
          }}
        />
      )}
      <p
        id={`${id}-count`}
        className={`text-right text-xs ${value.length >= max ? "text-bright-amber" : "text-text-soft"}`}
      >
        {value.length}/{max} characters
      </p>
    </div>
  );
}

/** Saving, Saved, or what went wrong, with a way to try again. */
export function SaveStatusLine({
  view,
  onRetry,
  idle = "",
}: {
  view: SaveView;
  onRetry?: () => void;
  idle?: string;
}) {
  return (
    <div className="space-y-1 text-sm">
      {/* Kept in the page so screen readers hear it change. */}
      <p role="status" className="text-text-soft">
        {view.status === "saving" ? "Saving…" : view.status === "saved" ? "Saved" : view.status === "idle" ? idle : ""}
      </p>
      {view.status === "error" && (
        <>
          <p role="alert" className="text-bright-amber">
            Not saved. {view.error}
          </p>
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Try again
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/**
 * What goes inside the editor's side panel for one clue. The panel itself (its
 * box, Escape, outside click, focus) is EditorSidePanel.
 */
export function CluePanel({
  cell,
  category,
  valueLabel,
  roundLabel,
  clueText,
  answer,
  view,
  busy = false,
  onChange,
  onFlush,
  onClose,
  doubleEureka,
  photo,
  video,
  children,
}: {
  /** Which cell this is, such as "Round 1, Films, 200". Its accessible name. */
  cell: string;
  /** For the top row: the category chip, the value and the round. */
  category?: string;
  valueLabel?: string;
  roundLabel?: string;
  clueText: string;
  answer: string;
  view: SaveView;
  /** Its whole column is being saved, so nothing can be typed. */
  busy?: boolean;
  onChange: (field: "clueText" | "answer", value: string) => void;
  onFlush: () => void;
  onClose: () => void;
  /** The Double Eureka! switch, between the fields and the save status. */
  doubleEureka?: ReactNode;
  /** The picture controls, after the answer. */
  photo?: ReactNode;
  /** The video controls, after the picture controls. */
  video?: ReactNode;
  /** More for the same cell, such as AI suggestions. */
  children?: ReactNode;
}) {
  const heading = category !== undefined && valueLabel !== undefined && roundLabel !== undefined;
  return (
    <>
      <h2 className="sr-only">{cell}</h2>
      {heading ? (
        <div aria-hidden className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <span className="max-w-full rounded-tile-editor bg-cayenne-red px-[18px] py-2 font-display text-host-category leading-none font-normal tracking-[0.02em] break-words">
            {category || "Untitled"}
          </span>
          <span className="number-shadow font-display text-host-value leading-none font-normal text-golden-orange">
            {valueLabel}
          </span>
          <span className="text-sm text-text-soft">{roundLabel}</span>
        </div>
      ) : (
        <p aria-hidden className="font-display text-host-category font-normal break-words">
          {cell}
        </p>
      )}
      <Field
        label="Clue"
        value={clueText}
        max={CLUE_TEXT_MAX_LENGTH}
        multiline
        autoFocus
        readOnly={busy}
        onChange={(value) => onChange("clueText", value)}
        onBlur={onFlush}
      />
      <Field
        label="Answer"
        value={answer}
        max={ANSWER_MAX_LENGTH}
        readOnly={busy}
        onChange={(value) => onChange("answer", value)}
        onBlur={onFlush}
      />
      {photo}
      {video}
      {doubleEureka}
      <SaveStatusLine view={view} onRetry={onFlush} />
      {children}
      {/* Under 900px the panel covers the board, so there is no "outside" to press. */}
      <Button onClick={onClose} className="min-[901px]:hidden">
        Done
      </Button>
    </>
  );
}
