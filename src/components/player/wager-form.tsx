"use client";

/** A wager entry form, with no knowledge of which round it is for. */
import { useActionState } from "react";

/** The typed amount, or null if nothing numeric was entered. The server judges the rest. */
export function parseWager(raw: FormDataEntryValue | null): number | null {
  // Number("") is 0, which is a real wager, so blank is refused here.
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Sends the form. Returns what to tell the player, or null if the wager locked. */
export async function sendWager(
  data: FormData,
  submit: (wager: number) => Promise<string | null>,
): Promise<string | null> {
  const wager = parseWager(data.get("wager"));
  if (wager === null) return "Enter your wager as a number.";
  try {
    return await submit(wager);
  } catch {
    return "That didn't get through. Try again.";
  }
}

export function WagerFields({
  min,
  max,
  pending = false,
  error = null,
  formAction,
}: {
  /** Shown as a hint only: the server enforces the limits. */
  min: string;
  max: string;
  pending?: boolean;
  error?: string | null;
  formAction?: (data: FormData) => void;
}) {
  return (
    <form action={formAction} className="space-y-3 text-left" noValidate>
      <label htmlFor="wager" className="block text-lg font-semibold">
        Your wager
      </label>
      <p id="wager-range" className="text-muted">
        From {min} to {max}
      </p>
      <input
        id="wager"
        name="wager"
        type="number"
        inputMode="numeric"
        step={1}
        autoComplete="off"
        aria-invalid={error !== null}
        aria-describedby={error === null ? "wager-range" : "wager-range wager-error"}
        className="w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 font-mono text-2xl text-foreground focus:border-accent focus:outline-none"
      />
      {error !== null && (
        <p id="wager-error" role="alert" className="text-accent">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background disabled:opacity-60"
      >
        {pending ? "Locking…" : "Lock in wager"}
      </button>
    </form>
  );
}

export function WagerForm({
  min,
  max,
  submit,
}: {
  min: string;
  max: string;
  submit: (wager: number) => Promise<string | null>;
}) {
  const [error, formAction, pending] = useActionState(
    (_previous: string | null, data: FormData) => sendWager(data, submit),
    null,
  );
  return (
    <WagerFields min={min} max={max} pending={pending} error={error} formAction={formAction} />
  );
}
