"use client";

import { useId, type ReactNode } from "react";
import type { SaveView } from "@/lib/board/autosave";
import { ANSWER_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH } from "@/lib/board/edits";
import { Dialog } from "./dialog";

const INPUT =
  "w-full rounded-xl border border-muted/40 bg-white/5 px-3 py-2 text-base font-normal text-foreground focus:border-accent focus:outline-none";

/** A text input or box that stops at its limit and shows how much is used. */
export function Field({
  label,
  value,
  max,
  multiline = false,
  autoFocus = false,
  onChange,
  onBlur,
  onEnter,
}: {
  label: string;
  value: string;
  max: number;
  multiline?: boolean;
  autoFocus?: boolean;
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
    onBlur,
    "aria-describedby": `${id}-count`,
    className: INPUT,
  };
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {multiline ? (
        <textarea {...shared} rows={4} onChange={(event) => onChange(event.target.value)} />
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
        className={`text-right text-xs font-normal ${value.length >= max ? "text-accent" : "text-muted"}`}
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
    <div className="space-y-1 text-sm font-normal">
      {/* Kept in the page so screen readers hear it change. */}
      <p role="status" className="text-muted">
        {view.status === "saving" ? "Saving…" : view.status === "saved" ? "Saved" : view.status === "idle" ? idle : ""}
      </p>
      {view.status === "error" && (
        <>
          <p role="alert" className="text-accent">
            Not saved. {view.error}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-muted/40 px-2 py-1 text-xs font-semibold text-foreground hover:border-accent hover:text-accent"
            >
              Try again
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** The edit panel for one clue. */
export function CluePanel({
  cell,
  clueText,
  answer,
  view,
  onChange,
  onFlush,
  onClose,
  children,
}: {
  /** Which cell this is, such as "Round 1, Films, 200". */
  cell: string;
  clueText: string;
  answer: string;
  view: SaveView;
  onChange: (field: "clueText" | "answer", value: string) => void;
  onFlush: () => void;
  onClose: () => void;
  /** More for the same cell, such as AI suggestions. */
  children?: ReactNode;
}) {
  return (
    <Dialog title={cell} onClose={onClose}>
      <Field
        label="Clue"
        value={clueText}
        max={CLUE_TEXT_MAX_LENGTH}
        multiline
        autoFocus
        onChange={(value) => onChange("clueText", value)}
        onBlur={onFlush}
      />
      <Field
        label="Answer"
        value={answer}
        max={ANSWER_MAX_LENGTH}
        onChange={(value) => onChange("answer", value)}
        onBlur={onFlush}
      />
      <SaveStatusLine view={view} onRetry={onFlush} />
      {children}
    </Dialog>
  );
}
