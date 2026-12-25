"use client";

import { useActionState, useId } from "react";
import { setDoubleEurekaAction, type BoardEditState } from "./actions";

const initialState: BoardEditState = { status: "idle" };

/** The button in one cell that marks or unmarks it as Double Eureka!. */
export function DoubleEurekaToggle({
  clueId,
  isOn,
  roundFull,
  cell,
  moveNote,
  onToggled,
}: {
  clueId: string;
  isOn: boolean;
  /** The round has all its Double Eureka! cells. */
  roundFull: boolean;
  /** Which cell this is, so each button has its own name for screen readers. */
  cell: string;
  /** Where the round's mark is now, when turning this on would move it here. */
  moveNote?: string;
  /** Called once a mark or unmark has saved, with whether the cell is now on. */
  onToggled?: (on: boolean) => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (previous: BoardEditState, formData: FormData) => {
      const next = await setDoubleEurekaAction(previous, formData);
      if (next.status === "saved") onToggled?.(formData.get("on") === "true");
      return next;
    },
    initialState,
  );
  const noteId = useId();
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
      <div className="flex items-center justify-between gap-3 rounded-tile-editor bg-regal-navy px-4 py-3 shadow-[inset_0_0_0_2px_var(--french-blue)]">
        <span aria-hidden className="text-[1.0625rem]">
          Double Eureka!
        </span>
        {/* The switch: the knob sits left when off, right when on. */}
        <button
          type="submit"
          disabled={pending}
          aria-label={`${action} (${cell})`}
          title={pending ? "Saving…" : action}
          aria-describedby={moveNote ? noteId : undefined}
          className={`relative h-[26px] w-[46px] shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bright-amber disabled:opacity-60 ${isOn ? "bg-cayenne-red" : "bg-french-blue"}`}
        >
          <span
            aria-hidden
            className={`absolute top-[3px] h-5 w-5 rounded-full ${isOn ? "left-[23px] bg-bright-amber" : "left-[3px] bg-text-soft"}`}
          />
        </button>
      </div>
      {moveNote && (
        <p id={noteId} className="text-sm text-text-soft">
          {moveNote}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bright-amber">
          {error}
        </p>
      )}
    </form>
  );
}
