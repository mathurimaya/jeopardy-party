"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DEFAULT_SUGGESTION_LEVEL, isSuggestionLevel, SUGGESTION_LEVELS, type SuggestionLevel } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import type { AiRequest } from "./ai-requests";

export const LEVEL_LABELS: Record<SuggestionLevel, string> = {
  easier: "Easier",
  similar: "Similar",
  harder: "Harder",
};

function Pair({ clueText, answer }: { clueText: string; answer: string }) {
  return (
    <>
      <p className="break-words whitespace-pre-wrap">{clueText}</p>
      <p className="break-words text-text-soft">
        Answer: <span className="font-medium text-foreground">{answer}</span>
      </p>
    </>
  );
}

/**
 * One clue's, category's or Final Round's AI suggestions: the button, the wait, then what came
 * back, to accept or dismiss. The AI's words are only ever shown as text.
 */
export function AiSuggestions({
  label,
  request,
  busy,
  values = [],
  levels = false,
  context,
  quiet = false,
  onSuggest,
  onAccept,
  onDismiss,
}: {
  /** What the button says. */
  label: string;
  request: AiRequest | undefined;
  /** A request is in flight somewhere on the board. */
  busy: boolean;
  /** The column's values by row, shown beside a suggested category. */
  values?: readonly number[];
  /** Offers the Easier / Similar / Harder choice, for one clue. */
  levels?: boolean;
  /** Read out after each control's name, to tell several rows apart, such as "for $200". */
  context?: string;
  /** Leaves out "Another suggestion is still loading.", for when it would repeat on every row. */
  quiet?: boolean;
  onSuggest: (level: SuggestionLevel) => void;
  /** `index` says which clue alternative; a category or Final Round has only one. */
  onAccept: (index: number) => void;
  onDismiss: () => void;
}) {
  const suggestion = request?.status === "ready" ? request.suggestion : null;
  const accepting = request?.status === "ready" && request.accepting;
  const error = request?.status === "error" ? request.message : request?.status === "ready" ? request.error : null;
  const loading = request?.status === "loading";
  const id = useId();
  const [level, setLevel] = useState<SuggestionLevel>(DEFAULT_SUGGESTION_LEVEL);
  const named = context ? <span className="sr-only"> {context}</span> : null;

  return (
    <div data-panel-owned className="space-y-3 text-sm">
      {!suggestion && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => onSuggest(level)} disabled={busy}>
            {loading ? "Thinking…" : request?.status === "error" ? "Try again" : label}
            {named}
          </Button>
          {levels && (
            <div className="flex items-center gap-2">
              <label htmlFor={id} className="text-text-soft">
                Difficulty{named}
              </label>
              <select
                id={id}
                value={level}
                disabled={busy}
                onChange={(event) => {
                  if (isSuggestionLevel(event.target.value)) setLevel(event.target.value);
                }}
                className="cursor-pointer rounded-tile-editor bg-regal-navy px-3 py-2 font-medium text-foreground shadow-[inset_0_0_0_2px_var(--french-blue)] focus:outline-2 focus:outline-offset-0 focus:outline-bright-amber disabled:cursor-default disabled:opacity-60"
              >
                {SUGGESTION_LEVELS.map((option) => (
                  <option key={option} value={option}>
                    {LEVEL_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {/* Kept in the page so screen readers hear it change. */}
      <p role="status" className="text-text-soft">
        {loading
          ? "Asking the AI. This can take up to a minute."
          : suggestion
            ? "AI suggestions can be wrong, so check the facts before you accept."
            : busy && !quiet
              ? "Another suggestion is still loading."
              : ""}
      </p>
      {error && (
        <p role="alert" className="text-bright-amber">
          {error}
        </p>
      )}

      {suggestion?.status === "suggestions" && (
        <ol className="space-y-2">
          {suggestion.suggestions.map((option, index) => (
            <li key={index} className="space-y-2 rounded-tile-editor bg-regal-navy p-3 shadow-[inset_0_0_0_2px_var(--french-blue)]">
              <Pair {...option} />
              <Button variant="secondary" size="sm" onClick={() => onAccept(index)} disabled={accepting}>
                Accept
                <span className="sr-only">
                  {" "}
                  suggestion {index + 1}
                  {context ? ` ${context}` : ""}
                </span>
              </Button>
            </li>
          ))}
        </ol>
      )}

      {suggestion?.status === "suggestion" && (
        <div className="space-y-2 rounded-tile-editor bg-regal-navy p-3 shadow-[inset_0_0_0_2px_var(--french-blue)]">
          <h3 className="text-base font-bold break-words">{suggestion.title}</h3>
          <ol className="space-y-2">
            {suggestion.clues.map((clue, row) => (
              <li key={row}>
                {values[row] !== undefined && <p className="font-semibold">{formatValue(values[row])}</p>}
                <Pair {...clue} />
              </li>
            ))}
          </ol>
          <Button variant="secondary" size="sm" onClick={() => onAccept(0)} disabled={accepting}>
            {accepting ? "Saving…" : "Accept category"}
          </Button>
        </div>
      )}

      {suggestion?.status === "final" && (
        <div className="space-y-2 rounded-tile-editor bg-regal-navy p-3 shadow-[inset_0_0_0_2px_var(--french-blue)]">
          <h3 className="text-base font-bold break-words">{suggestion.category}</h3>
          <Pair clueText={suggestion.clueText} answer={suggestion.answer} />
          <Button variant="secondary" size="sm" onClick={() => onAccept(0)} disabled={accepting}>
            {accepting ? "Saving…" : "Accept"}
          </Button>
        </div>
      )}

      {(suggestion || request?.status === "error") && (
        <Button variant="secondary" size="sm" onClick={onDismiss} disabled={accepting}>
          {suggestion?.status === "suggestions" ? "Dismiss all" : "Dismiss"}
          {named}
        </Button>
      )}
    </div>
  );
}
