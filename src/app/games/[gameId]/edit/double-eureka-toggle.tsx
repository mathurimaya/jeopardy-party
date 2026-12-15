"use client";

import { useActionState } from "react";
import { setDoubleEurekaAction, type BoardEditState } from "./actions";

const initialState: BoardEditState = { status: "idle" };

/** The button in one cell that marks or unmarks it as Double Eureka!. */
export function DoubleEurekaToggle({
  clueId,
  isOn,
  roundFull,
  cell,
}: {
  clueId: string;
  isOn: boolean;
  /** The round has all its Double Eureka! cells. */
  roundFull: boolean;
  /** Which cell this is, so each button has its own name for screen readers. */
  cell: string;
}) {
  const [state, formAction, pending] = useActionState(setDoubleEurekaAction, initialState);
  const action = isOn ? "Unmark Double Eureka!" : "Mark Double Eureka!";
  // A "round is full" message is out of date once a cell there has been unmarked.
  const error =
    state.status === "signed_out"
      ? "You've been signed out. Sign in again to save changes."
      : state.status === "error" && (state.reason !== "limit" || roundFull)
        ? state.message
        : null;

  return (
    <form action={formAction} className="space-y-1">
      <input type="hidden" name="clueId" value={clueId} />
      <input type="hidden" name="on" value={String(!isOn)} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`${action} (${cell})`}
        className="rounded-lg border border-muted/40 px-2 py-1 text-xs font-semibold hover:border-accent hover:text-accent disabled:opacity-60"
      >
        {pending ? "Saving…" : action}
      </button>
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </form>
  );
}
