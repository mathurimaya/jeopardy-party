"use client";

import { Button } from "@/components/ui/button";
import { formatValue } from "@/lib/games/format";
import type { AiRequest } from "./ai-requests";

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
 * One clue's or category's AI suggestions: the button, the wait, then what came
 * back, to accept or dismiss. The AI's words are only ever shown as text.
 */
export function AiSuggestions({
  label,
  request,
  busy,
  values = [],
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
  onSuggest: () => void;
  /** `index` says which clue alternative; a category has only one. */
  onAccept: (index: number) => void;
  onDismiss: () => void;
}) {
  const suggestion = request?.status === "ready" ? request.suggestion : null;
  const accepting = request?.status === "ready" && request.accepting;
  const error = request?.status === "error" ? request.message : request?.status === "ready" ? request.error : null;
  const loading = request?.status === "loading";

  return (
    <div data-panel-owned className="space-y-3 text-sm">
      {!suggestion && (
        <Button variant="secondary" size="sm" onClick={onSuggest} disabled={busy}>
          {loading ? "Thinking…" : request?.status === "error" ? "Try again" : label}
        </Button>
      )}
      {/* Kept in the page so screen readers hear it change. */}
      <p role="status" className="text-text-soft">
        {loading
          ? "Asking the AI. This can take up to 30 seconds."
          : suggestion
            ? "AI suggestions can be wrong, so check the facts before you accept."
            : busy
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
                Accept<span className="sr-only"> suggestion {index + 1}</span>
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

      {(suggestion || request?.status === "error") && (
        <Button variant="secondary" size="sm" onClick={onDismiss} disabled={accepting}>
          {suggestion?.status === "suggestions" ? "Dismiss all" : "Dismiss"}
        </Button>
      )}
    </div>
  );
}
