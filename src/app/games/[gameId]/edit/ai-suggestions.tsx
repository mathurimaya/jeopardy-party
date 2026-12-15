"use client";

import { formatValue } from "@/lib/games/format";
import type { AiRequest } from "./ai-requests";

const BUTTON =
  "rounded-lg border border-muted/40 px-3 py-1.5 text-sm font-semibold hover:border-accent hover:text-accent disabled:opacity-60";

function Pair({ clueText, answer }: { clueText: string; answer: string }) {
  return (
    <>
      <p className="break-words whitespace-pre-wrap">{clueText}</p>
      <p className="break-words text-muted">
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
    <div className="space-y-3 text-sm font-normal">
      {!suggestion && (
        <button type="button" onClick={onSuggest} disabled={busy} className={BUTTON}>
          {loading ? "Thinking…" : request?.status === "error" ? "Try again" : label}
        </button>
      )}
      {/* Kept in the page so screen readers hear it change. */}
      <p role="status" className="text-muted">
        {loading
          ? "Asking the AI. This can take up to 30 seconds."
          : suggestion
            ? "AI suggestions can be wrong, so check the facts before you accept."
            : busy
              ? "Another suggestion is still loading."
              : ""}
      </p>
      {error && (
        <p role="alert" className="text-accent">
          {error}
        </p>
      )}

      {suggestion?.status === "suggestions" && (
        <ol className="space-y-2">
          {suggestion.suggestions.map((option, index) => (
            <li key={index} className="space-y-2 rounded-xl border border-muted/30 bg-white/5 p-3">
              <Pair {...option} />
              <button type="button" onClick={() => onAccept(index)} disabled={accepting} className={BUTTON}>
                Accept<span className="sr-only"> suggestion {index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {suggestion?.status === "suggestion" && (
        <div className="space-y-2 rounded-xl border border-muted/30 bg-white/5 p-3">
          <h3 className="text-base font-bold break-words">{suggestion.title}</h3>
          <ol className="space-y-2">
            {suggestion.clues.map((clue, row) => (
              <li key={row}>
                {values[row] !== undefined && <p className="font-semibold">{formatValue(values[row])}</p>}
                <Pair {...clue} />
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => onAccept(0)} disabled={accepting} className={BUTTON}>
            {accepting ? "Saving…" : "Accept category"}
          </button>
        </div>
      )}

      {(suggestion || request?.status === "error") && (
        <button type="button" onClick={onDismiss} disabled={accepting} className={BUTTON}>
          {suggestion?.status === "suggestions" ? "Dismiss all" : "Dismiss"}
        </button>
      )}
    </div>
  );
}
