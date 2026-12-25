"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { PANEL_OWNED_ATTR } from "@/components/host/editor-side-panel";
import { BoardChoices, DIFFICULTY_LABELS } from "@/app/games/new/board-choices";
import { CUSTOM_THEME } from "@/app/games/new/theme-choice";
import { isGameDifficulty } from "@/lib/game/rules";
import type { GameSettings } from "@/lib/games/settings";
import { isCluePack, THEMES } from "@/lib/starter-bank/packs";
import { rebuildBoardAction, type BoardEditState } from "./actions";

export const NEW_BOARD_WARNING = "Changing these builds a new board and replaces your edits.";

export type BoardField = "rounds" | "pack" | "difficulty";
/** The choices a rebuild would use. Theme and difficulty are absent when not known. */
export type PendingChoices = { rounds: string; pack?: string; difficulty?: string };

const TITLES: Readonly<Record<BoardField, string>> = {
  rounds: "Change rounds",
  pack: "Change theme",
  difficulty: "Change difficulty",
};

export const boardChangeTitle = (field: BoardField) => TITLES[field];

/** The game's current choices with the one the host just picked in place. */
export function boardChange(
  roundCount: number,
  settings: GameSettings | null | undefined,
  field: BoardField,
  value: string,
): PendingChoices {
  return { rounds: String(roundCount), pack: settings?.pack, difficulty: settings?.difficulty, [field]: value };
}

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
  /** `theme` is the typed theme, sent only when the pack is the custom one. */
  choices: { rounds: string; pack: string; difficulty: string; theme?: string };
  send: (form: FormData) => Promise<BoardEditState>;
  clearHistory: () => void;
}): Promise<RebuildOutcome> {
  const form = new FormData();
  form.set("gameId", gameId);
  form.set("rounds", choices.rounds);
  form.set("pack", choices.pack);
  form.set("difficulty", choices.difficulty);
  if (choices.theme !== undefined) form.set("theme", choices.theme);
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

/** The dialog's buttons and, while AI writes a typed theme's board, what the wait is for. */
export function DialogActions({ pending, writing, onCancel }: { pending: boolean; writing: boolean; onCancel: () => void }) {
  return (
    <>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="tertiary" autoFocus onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? (writing ? "Writing your board…" : "Building…") : "Build new board"}
        </Button>
      </div>
      {pending && writing && (
        <p role="status" className="text-center text-sm text-text-soft">
          This can take up to a minute. Keep this page open.
        </p>
      )}
    </>
  );
}

/**
 * Confirms a change to Rounds, Theme or Difficulty before the board is rebuilt.
 * When a choice is not known (nothing saved) or the theme is a typed one, it
 * asks for all of them instead. Cancel changes nothing.
 */
export function NewBoardDialog({
  gameId,
  title,
  choices,
  typedTheme,
  onCancel,
  onDone,
  clearHistory,
  send = sendToServer,
}: {
  gameId: string;
  title: string;
  choices: PendingChoices;
  /** The typed theme of the current board: prefilled under "Type your own". */
  typedTheme?: string | null;
  onCancel: () => void;
  /** The board was rebuilt (history already cleared). */
  onDone: () => void;
  clearHistory: () => void;
  send?: (form: FormData) => Promise<BoardEditState>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set on submit: a typed theme takes much longer than a listed one.
  const [writing, setWriting] = useState(false);
  // A ref, so a second click before the first re-render still builds only once.
  const busy = useRef(false);
  const { rounds, pack, difficulty } = choices;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const picked = String(data.get("pack") ?? "");
    const custom = picked === CUSTOM_THEME;
    setWriting(custom);
    const outcome = await confirmRebuild({
      gameId,
      choices: {
        rounds: String(data.get("rounds") ?? ""),
        pack: picked,
        difficulty: String(data.get("difficulty") ?? ""),
        ...(custom ? { theme: String(data.get("theme") ?? "") } : {}),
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
    if (event.key !== "Escape") return;
    // Handled here, so the Settings panel behind the dialog stays open.
    event.preventDefault();
    if (!busy.current) onCancel();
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
          {title}
        </h2>
        <form onSubmit={submit} className="space-y-5" noValidate>
          {isCluePack(pack) && isGameDifficulty(difficulty) ? (
            <>
              <input type="hidden" name="rounds" value={rounds} />
              <input type="hidden" name="pack" value={pack} />
              <input type="hidden" name="difficulty" value={difficulty} />
              <p className="text-base">
                {rounds === "1" ? "1 round" : "2 rounds"}, {THEMES.find((theme) => theme.id === pack)?.label},{" "}
                {DIFFICULTY_LABELS[difficulty]} difficulty
              </p>
            </>
          ) : (
            <BoardChoices
              values={{
                rounds,
                difficulty,
                theme: typedTheme ?? undefined,
                ...(isCluePack(pack) || pack === CUSTOM_THEME ? { pack } : {}),
              }}
              idPrefix="nb-"
              allowCustomTheme
            />
          )}
          {typedTheme && pack !== CUSTOM_THEME && <p className="text-sm leading-[1.4] text-text-soft">Your typed theme “{typedTheme}” will be replaced.</p>}
          <p className="text-sm leading-[1.4] text-text-soft">{NEW_BOARD_WARNING}</p>
          {error && (
            <p role="alert" className="text-sm text-bright-amber">
              {error}
            </p>
          )}
          <DialogActions pending={pending} writing={writing} onCancel={onCancel} />
        </form>
      </div>
    </div>
  );
}
