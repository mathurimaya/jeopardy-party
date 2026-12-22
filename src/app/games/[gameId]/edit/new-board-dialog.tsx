"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { PANEL_OWNED_ATTR } from "@/components/host/editor-side-panel";
import { BoardChoices } from "@/app/games/new/board-choices";
import { rebuildBoardAction, type BoardEditState } from "./actions";

export const NEW_BOARD_WARNING = "Changing these builds a new board and replaces your edits.";

export type RebuildOutcome = { ok: true } | { ok: false; message: string };

/**
 * Sends the choices and, only when the board was rebuilt, clears the undo
 * history: its steps point at categories and clues that no longer exist. A
 * failure leaves the history alone, since nothing changed.
 */
export async function confirmRebuild({
  gameId,
  choices,
  send,
  clearHistory,
}: {
  gameId: string;
  choices: { rounds: string; pack: string; difficulty: string };
  send: (form: FormData) => Promise<BoardEditState>;
  clearHistory: () => void;
}): Promise<RebuildOutcome> {
  const form = new FormData();
  form.set("gameId", gameId);
  form.set("rounds", choices.rounds);
  form.set("pack", choices.pack);
  form.set("difficulty", choices.difficulty);
  let state: BoardEditState;
  try {
    state = await send(form);
  } catch {
    return { ok: false, message: "The new board couldn't be built. Please try again." };
  }
  if (state.status === "saved") {
    clearHistory();
    return { ok: true };
  }
  if (state.status === "signed_out") return { ok: false, message: "You've been signed out. Sign in again to continue." };
  if (state.status === "error") return { ok: false, message: state.message };
  return { ok: false, message: "The new board couldn't be built. Please try again." };
}

const sendToServer = (form: FormData) => rebuildBoardAction({ status: "idle" }, form);

/** Confirm dialog for "New board...": the board choices and the warning. Cancel changes nothing. */
export function NewBoardDialog({
  gameId,
  roundCount,
  onCancel,
  onDone,
  clearHistory,
  send = sendToServer,
}: {
  gameId: string;
  roundCount: number;
  onCancel: () => void;
  /** The board was rebuilt (history already cleared). */
  onDone: () => void;
  clearHistory: () => void;
  send?: (form: FormData) => Promise<BoardEditState>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, so a second click before the first re-render still builds only once.
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const outcome = await confirmRebuild({
      gameId,
      choices: {
        rounds: String(data.get("rounds") ?? ""),
        pack: String(data.get("pack") ?? ""),
        difficulty: String(data.get("difficulty") ?? ""),
      },
      send,
      clearHistory,
    });
    if (outcome.ok) {
      onDone();
      return;
    }
    setError(outcome.message);
    setPending(false);
    busy.current = false;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !busy.current) onCancel();
  }

  return (
    <div
      {...{ [PANEL_OWNED_ATTR]: "" }}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-regal-navy/80 p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-board-title"
        className="w-full max-w-lg space-y-5 rounded-tile-editor bg-blue-card p-6 text-left shadow-[inset_0_0_0_2px_var(--french-blue)]"
      >
        <h2 id="new-board-title" className="font-display text-host-panel-heading font-normal tracking-[0.02em]">
          New board
        </h2>
        <form onSubmit={submit} className="space-y-5" noValidate>
          <BoardChoices values={{ rounds: String(roundCount) }} idPrefix="nb-" />
          <p className="text-sm leading-[1.4] text-text-soft">{NEW_BOARD_WARNING}</p>
          {error && (
            <p role="alert" className="text-sm text-bright-amber">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="tertiary" onClick={onCancel} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Building…" : "Build new board"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
