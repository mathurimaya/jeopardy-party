"use client";

import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createAutosaveStore, saveWith, type AutosaveStore, type Draft, type SaveView } from "@/lib/board/autosave";
import { createHistory, type History, type HistoryStep } from "@/lib/board/history";
import { attachUndoKeys } from "@/lib/board/undo-keys";
import { canMoveDoubleEureka, countDoubleEureka, doubleEurekaMoveNote } from "@/lib/board/double-eureka";
import { ANSWER_MAX_LENGTH, CATEGORY_TITLE_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH, CLUES_PER_CATEGORY } from "@/lib/board/edits";
import type { Board, BoardCategory, BoardClue, BoardRound } from "@/lib/board/load";
import { DOUBLE_EUREKA_COUNTS, type SuggestionLevel } from "@/lib/game/rules";
import { EditorSidePanel, PANEL_TRIGGER_ATTR } from "@/components/host/editor-side-panel";
import { cellPress, type Selection } from "./selection";
import { Button } from "@/components/ui/button";
import { formatValue } from "@/lib/games/format";
import {
  replaceCategoryAction,
  setDoubleEurekaAction,
  updateCategoryTitleAction,
  updateClueAction,
  updateFinalRoundAction,
} from "./actions";
import { createAiStore, isBusy, postSuggestion, type AiRequest, type AiStore } from "./ai-requests";
import { AiSuggestions } from "./ai-suggestions";
import { acceptText, combinedView, flushThen, replaceColumn, typeField } from "./category-edits";
import { CategoryPanel, type CategoryText } from "./category-panel";
import { CluePanel, Field, SaveStatusLine } from "./clue-panel";
import { boardChange, boardChangeTitle, NewBoardDialog, type BoardField, type PendingChoices } from "./new-board-dialog";
import { saveSettings, SettingsPanel, settingsDraft } from "./settings-panel";
import { stepName, UndoRedo } from "./undo-redo";
import { CluePhoto } from "./clue-photo";
import { ClueVideo } from "./clue-video";
import { DoubleEurekaToggle } from "./double-eureka-toggle";
import { switchEditMode, useEditMode } from "./edit-mode";
import { CUSTOM_PACK } from "@/lib/games/settings";
import { applyCategory, applyDoubleEureka, applyFields, doubleEurekaStep } from "./history-steps";

// Not load.ts's CLUE_ROWS: that file reads the database, so only its types come here.
const ROWS = Array.from({ length: CLUES_PER_CATEGORY }, (_, row) => row);

/** The category, clue or game settings whose panel is open. */

const categoryKey = (id: string) => `category:${id}`;
const clueKey = (id: string) => `clue:${id}`;
/** The panel's own AI-fill entry. */
const fillKey = (id: string) => `categoryfill:${id}`;
const finalKey = (gameId: string) => `final:${gameId}`;
/** Tied to this board's first column, so a rebuild drops an old Final Round suggestion, even one still loading. */
const finalAiKey = (board: Board) =>
  `finalfill:${board.game.id}:${board.rounds[0]?.categories.find((category) => category !== null)?.id ?? ""}`;
const settingsKey = (gameId: string) => `settings:${gameId}`;

const categoryDraft = (category: BoardCategory) => ({ title: category.title });
const clueDraft = (clue: BoardClue) => ({ clueText: clue.clue_text, answer: clue.answer });
const finalDraft = (final: NonNullable<Board["finalRound"]>) => ({
  category: final.category,
  clueText: final.clue_text,
  answer: final.answer,
});

/** What the game page puts into the editor's sticky bar. */
export type EditorHeader = {
  title: string;
  subtitle?: ReactNode;
  /** Show the Settings button, which opens the Settings panel. */
  settings?: boolean;
  launch?: ReactNode;
};

/** What the editor hands to whatever shows undo and redo (W70's buttons and shortcuts). */
export type BoardHistoryControls = {
  history: History;
  /** Waits for saves under way, writes the earlier values back through the save actions. */
  undo: () => boolean | Promise<boolean>;
  redo: () => boolean | Promise<boolean>;
};

/** What the panel's trigger buttons carry, so a press on them is never "outside". */
const TRIGGER = { [PANEL_TRIGGER_ATTR]: "" };

const CELL_FACE = "flex h-full min-h-[110px] w-full flex-col items-start gap-1.5 rounded-tile-editor p-[10px_12px] text-left";

/** `trigger` is the button pressed, so focus can go back to it when the panel closes. */
type SelectFn = (selection: NonNullable<Selection>, trigger: HTMLElement) => void;
type CellProps = { store: AutosaveStore; onSelect: SelectFn; editing: boolean };

/** The cue that a cell can be changed. Always drawn, so touch screens get it too. */
function PencilIcon({ className }: { className: string }) {
  return (
    <svg
      data-edit-cue
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3.5 w-3.5 text-bright-amber ${className}`}
    >
      <path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />
    </svg>
  );
}

export function CategoryHeading({
  store,
  onSelect,
  editing,
  category,
  place,
}: CellProps & { category: BoardCategory; place: string }) {
  const key = categoryKey(category.id);
  const server = categoryDraft(category);
  const { title } = store.values(key, server);
  const view = store.view(key);

  return (
    <div className="flex flex-col items-center gap-2">
      {editing ? (
        <button
          type="button"
          {...TRIGGER}
          onClick={(event) => onSelect({ kind: "category", id: category.id }, event.currentTarget)}
          className="w-full cursor-pointer rounded-lg break-words hover:outline-2 hover:outline-bright-amber focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-bright-amber"
        >
          <span className="sr-only">Rename category ({place}): </span>
          {title || <span className="text-text-soft">Untitled</span>}
          <PencilIcon className="ml-1.5 inline-block align-middle" />
        </button>
      ) : (
        <span className="w-full break-words">{title || <span className="text-text-soft">Untitled</span>}</span>
      )}
      {view.status === "error" && <SaveStatusLine view={view} onRetry={() => store.flush(key)} />}
    </div>
  );
}

export function ClueCell({
  store,
  onSelect,
  editing,
  clue,
  selected,
}: CellProps & { clue: BoardClue | null; selected: boolean }) {
  if (!clue) {
    return (
      <td className="h-[110px] rounded-tile-editor bg-regal-navy p-[10px_12px] align-top text-sm text-text-soft shadow-[inset_0_0_0_2px_var(--french-blue)]">
        Empty
      </td>
    );
  }
  const key = clueKey(clue.id);
  const { clueText, answer } = store.values(key, clueDraft(clue));
  const view = store.view(key);
  const face = (
    <>
      <span className="number-shadow font-display text-[1.375rem] leading-none font-normal text-golden-orange">
        {formatValue(clue.value)}
      </span>
      <span className="line-clamp-3 text-[0.8125rem] leading-[1.3] break-words">{clueText}</span>
      {/* The answer is for screen readers here: the tile stays a quick look at the clue. */}
      <span className="sr-only">Answer: {answer}</span>
      {(clue.has_image || clue.has_video || clue.is_double_eureka) && (
        <span className="mt-auto flex flex-wrap items-center gap-1.5">
          {clue.has_image && (
            <span
              data-clue-image
              className="rounded-full bg-french-blue px-2 py-[3px] text-xs leading-none font-medium text-text-soft"
            >
              <span aria-hidden>Photo</span>
              <span className="sr-only">Has a picture</span>
            </span>
          )}
          {clue.has_video && (
            <span
              data-clue-video
              className="rounded-full bg-french-blue px-2 py-[3px] text-xs leading-none font-medium text-text-soft"
            >
              <span aria-hidden>Video</span>
              <span className="sr-only">Has a video</span>
            </span>
          )}
          {clue.is_double_eureka && (
            <span data-double-eureka className="rounded-full bg-celebration px-2 py-[3px] font-display text-xs leading-none font-normal text-bright-amber">
              Double Eureka!
            </span>
          )}
        </span>
      )}
    </>
  );
  return (
    <td
      className={`h-[110px] rounded-tile-editor bg-cobalt-blue p-0 align-top ${selected ? "shadow-[inset_0_0_0_4px_var(--bright-amber)]" : ""}`}
    >
      {editing ? (
        <button
          type="button"
          {...TRIGGER}
          data-clue-id={clue.id}
          aria-expanded={selected}
          onClick={(event) => onSelect({ kind: "clue", id: clue.id }, event.currentTarget)}
          className={`${CELL_FACE} relative cursor-pointer hover:bg-white/10 hover:outline-2 hover:-outline-offset-2 hover:outline-bright-amber`}
        >
          <span className="sr-only">Edit clue: </span>
          {face}
          <PencilIcon className="absolute top-2.5 right-2.5" />
        </button>
      ) : (
        <div className={CELL_FACE}>{face}</div>
      )}
      {view.status === "error" && (
        <p className="px-3 pb-2 text-sm text-bright-amber">
          {editing ? "Not saved. Open the clue to try again." : "Not saved. Turn on Edit to try again."}
        </p>
      )}
    </td>
  );
}

const columnName = (store: AutosaveStore, round: BoardRound, position: number) => {
  const category = round.categories[position];
  const title = category && store.values(categoryKey(category.id), categoryDraft(category)).title;
  return `Round ${round.round}, ${title || `column ${position + 1}`}`;
};

function RoundGrid({
  store,
  onSelect,
  editing,
  round,
  selection,
}: CellProps & { round: BoardRound; selection: Selection }) {
  const chosen = countDoubleEureka(round);
  const limit = DOUBLE_EUREKA_COUNTS[round.round];
  return (
    <section aria-labelledby={`round-${round.round}`} className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h2
          id={`round-${round.round}`}
          className="font-display text-host-panel-heading font-normal tracking-[0.02em]"
        >
          Round {round.round}
        </h2>
        <p role="status" className="text-text-soft">
          Double Eureka!: {chosen} of {limit} chosen
        </p>
      </div>
      {/* Six columns don't fit a narrow screen, so the grid scrolls sideways. */}
      <div role="region" aria-labelledby={`round-${round.round}`} tabIndex={0} className="overflow-x-auto">
        <table
          aria-labelledby={`round-${round.round}`}
          className="w-full min-w-[56rem] table-fixed border-separate border-spacing-2"
        >
          <thead>
            <tr>
              {round.categories.map((category, position) => (
                <th
                  key={position}
                  scope="col"
                  className="h-24 rounded-tile-editor bg-cayenne-red p-2 text-center align-middle font-display text-xl leading-[1.05] font-normal tracking-[0.02em] break-words"
                >
                  {category ? (
                    <CategoryHeading
                      store={store}
                      onSelect={onSelect}
                      editing={editing}
                      category={category}
                      place={`Round ${round.round}, column ${position + 1}`}
                    />
                  ) : (
                    <span className="text-text-soft">Empty</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row}>
                {round.categories.map((category, position) => {
                  const clue = category?.clues[row] ?? null;
                  return (
                    <ClueCell
                      key={clue?.id ?? position}
                      store={store}
                      onSelect={onSelect}
                      editing={editing}
                      clue={clue}
                      selected={!!clue && selection?.kind === "clue" && selection.id === clue.id}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FinalRoundCard({
  store,
  gameId,
  finalRound,
  editing,
  onChanged,
  request,
  busy,
  onSuggest,
  onAccept,
  onDismiss,
}: {
  request: AiRequest | undefined;
  busy: boolean;
  onSuggest: (level: SuggestionLevel) => void;
  onAccept: () => void;
  onDismiss: () => void;
  editing: boolean;
  store: AutosaveStore;
  gameId: string;
  finalRound: Board["finalRound"];
  /** A field was typed in: its text before and after, for the history. */
  onChanged: (field: string, before: string, after: string) => void;
}) {
  const heading = (
    <h2 id="final-round" className="font-display text-host-panel-heading font-normal tracking-[0.02em]">
      Final Round
    </h2>
  );
  if (!finalRound) {
    return (
      <section aria-labelledby="final-round" className="space-y-3">
        {heading}
        <p className="text-text-soft">No Final Round clue yet.</p>
      </section>
    );
  }

  const key = finalKey(gameId);
  const server = finalDraft(finalRound);
  const values = store.values(key, server);
  const flush = () => store.flush(key);
  const field = (name: keyof typeof server, label: string, max: number, multiline = false) => (
    <Field
      label={label}
      value={values[name]}
      max={max}
      multiline={multiline}
      readOnly={!editing}
      onChange={(value) => {
        store.edit(key, server, saveWith(updateFinalRoundAction, "gameId", gameId), name, value);
        onChanged(name, values[name], value);
      }}
      onBlur={flush}
    />
  );

  return (
    <section aria-labelledby="final-round" className="space-y-3">
      {heading}
      <div className="bg-blue-card space-y-4 rounded-card p-6">
        {field("category", "Final Round category", CATEGORY_TITLE_MAX_LENGTH)}
        {field("clueText", "Final Round clue", CLUE_TEXT_MAX_LENGTH, true)}
        {field("answer", "Final Round answer", ANSWER_MAX_LENGTH)}
        <SaveStatusLine view={store.view(key)} onRetry={flush} />
        {editing && (
          <AiSuggestions
            label="Suggest a new final question"
            levels
            request={request}
            busy={busy}
            onSuggest={onSuggest}
            onAccept={onAccept}
            onDismiss={onDismiss}
          />
        )}
      </div>
    </section>
  );
}

/**
 * The board, editable. Typed text lives in the store above the grid and the
 * panel, so it is kept when a panel closes, including after a failed save.
 */
export function BoardEditor({
  board,
  historyRef,
  header,
}: {
  board: Board;
  /**
   * The game page's header: title and subtitle on the left; Settings and Launch
   * after Saved, Undo and Redo on the right. Without it the bar keeps its plain
   * "Edit board" title (the dev preview).
   */
  header?: EditorHeader;
  /** Filled with the undo and redo controls once the editor is showing. */
  historyRef?: RefObject<BoardHistoryControls | null>;
}) {
  const { game, rounds, finalRound } = board;
  const [store] = useState(() => createAutosaveStore());
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const [ai] = useState<AiStore>(() => createAiStore((form) => postSuggestion(game.id, form)));
  const requests = useSyncExternalStore(ai.subscribe, ai.getState, ai.getState);
  const [history] = useState(() => createHistory());
  useSyncExternalStore(history.subscribe, history.getVersion, history.getVersion);
  /** Why the last undo or redo did not save, when the auto-save status can't say. */
  const [historyError, setHistoryError] = useState<string | null>(null);
  /** The latest board, for steps that run after the page has changed. */
  const [latest] = useState(() => {
    let current = board;
    return { get: () => current, set: (next: Board) => void (current = next) };
  });
  const [selection, setSelection] = useState<Selection>(null);
  /** Off: the board is look-only. */
  const [editing, setEditing] = useEditMode();
  /** A Board choice waiting for the host to confirm the rebuild. */
  const [change, setChange] = useState<{ field: BoardField; choices: PendingChoices } | null>(null);
  /** The select that was changed, for focus to return to. */
  const changeTriggerRef = useRef<HTMLElement | null>(null);
  /** The tile or button that opened the panel, for focus to return to. */
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    latest.set(board);
    for (const round of board.rounds) {
      for (const category of round.categories) {
        if (!category) continue;
        store.sync(categoryKey(category.id), categoryDraft(category));
        for (const clue of category.clues) {
          if (clue) store.sync(clueKey(clue.id), clueDraft(clue));
        }
      }
    }
    if (board.finalRound) store.sync(finalKey(board.game.id), finalDraft(board.finalRound));
    store.sync(settingsKey(board.game.id), settingsDraft(board.game));
  }, [store, board, latest]);

  /** Whole-column saves (AI fill, Start from blank) under way or failed, by category id. */
  const [replacing, setReplacing] = useState<Record<string, { next: CategoryText; error: string | null }>>({});
  const replacingRef = useRef(new Set<string>());
  const anyReplacing = Object.values(replacing).some((entry) => entry.error === null);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!store.hasUnsaved() && replacingRef.current.size === 0) return;
      store.flushAll();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      // Leaving the page inside the app: don't wait for typing to pause.
      store.flushAll();
    };
  }, [store]);

  function findClue(clueId: string): BoardClue | null {
    for (const round of latest.get().rounds) {
      for (const category of round.categories) {
        const clue = category?.clues.find((c) => c?.id === clueId);
        if (clue) return clue;
      }
    }
    return null;
  }

  function findCategory(categoryId: string): BoardCategory | null {
    for (const round of latest.get().rounds) {
      for (const category of round.categories) if (category?.id === categoryId) return category;
    }
    return null;
  }

  const gone = (what: string) => {
    setHistoryError(`${what} is no longer on the board.`);
    return Promise.resolve(false);
  };

  /** Records an edit already made, as one step that puts its values back through the same save. */
  function pushFields(
    key: string,
    before: Draft,
    after: Draft,
    put: (values: Draft) => Promise<boolean>,
    coalesce = true,
  ) {
    if (Object.keys(after).every((field) => before[field] === after[field])) return;
    setHistoryError(null);
    history.push<Draft>({ key, before, after, apply: put, coalesce });
  }

  function putClue(clueId: string, values: Draft) {
    const clue = findClue(clueId);
    if (!clue) return gone("That clue");
    return applyFields({
      store,
      key: clueKey(clueId),
      server: clueDraft(clue),
      save: saveWith(updateClueAction, "clueId", clueId),
      values,
    });
  }

  function putFinal(values: Draft) {
    const final = latest.get().finalRound;
    if (!final) return gone("The Final Round clue");
    return applyFields({
      store,
      key: finalKey(game.id),
      server: finalDraft(final),
      save: saveWith(updateFinalRoundAction, "gameId", game.id),
      values,
    });
  }

  function putTitle(categoryId: string, values: Draft) {
    const category = findCategory(categoryId);
    if (!category) return gone("That column");
    return applyFields({
      store,
      key: categoryKey(categoryId),
      server: categoryDraft(category),
      save: saveWith(updateCategoryTitleAction, "categoryId", categoryId),
      values,
    });
  }

  const dropReplacing = (categoryId: string) =>
    setReplacing((current) => {
      if (!(categoryId in current)) return current;
      const rest = { ...current };
      delete rest[categoryId];
      return rest;
    });

  /** The column's text as typed, or as the page has it. */
  function columnText(category: BoardCategory): CategoryText {
    return {
      title: store.values(categoryKey(category.id), categoryDraft(category)).title,
      clues: ROWS.map((row) => {
        const clue = category.clues[row];
        return clue ? store.values(clueKey(clue.id), clueDraft(clue)) : { clueText: "", answer: "" };
      }),
    };
  }

  /** Saves a whole column over what is there, as one undo step. */
  async function replace(category: BoardCategory, next: CategoryText) {
    const id = category.id;
    if (replacingRef.current.has(id)) return;
    replacingRef.current.add(id);
    const key = categoryKey(id);
    const keys = [key, ...category.clues.flatMap((c) => (c ? [clueKey(c.id)] : []))];
    const before = columnText(category);
    setReplacing((current) => ({ ...current, [id]: { next, error: null } }));
    setHistoryError(null);
    store.flushAll();
    const outcome = await replaceColumn({
      before,
      next,
      whenIdle: () => store.whenIdle(),
      save: saveWith(replaceCategoryAction, "categoryId", id),
      onSaved: () => {
        store.discard(keys);
        // Alternatives for the old text no longer fit.
        ai.dismiss(...keys);
      },
      // A column with an empty cell can't be put back by a save, so it gets no step.
      record: category.clues.every(Boolean)
        ? (from, to) =>
            history.push<CategoryText>({
              key,
              before: from,
              after: to,
              coalesce: false,
              apply: (text) => putCategory(id, text),
            })
        : undefined,
    });
    replacingRef.current.delete(id);
    if (outcome.ok) {
      // With the refreshed board, so the old text doesn't flash back.
      startTransition(() => dropReplacing(id));
    } else {
      setReplacing((current) => ({ ...current, [id]: { next, error: outcome.message } }));
      // Shown in the header too, in case the panel has been closed.
      setHistoryError(outcome.message);
    }
  }

  function putCategory(categoryId: string, text: CategoryText) {
    const category = findCategory(categoryId);
    if (!category) return gone("That column");
    const keys = [categoryKey(categoryId), ...category.clues.flatMap((c) => (c ? [clueKey(c.id)] : []))];
    return applyCategory({
      text,
      whenIdle: () => store.whenIdle(),
      save: saveWith(replaceCategoryAction, "categoryId", categoryId),
      onSaved: () => {
        store.discard(keys);
        ai.dismiss(...keys);
      },
      onFail: setHistoryError,
    });
  }

  function putDoubleEureka(clueId: string, on: boolean) {
    return applyDoubleEureka({
      save: saveWith(setDoubleEurekaAction, "clueId", clueId),
      on,
      onFail: setHistoryError,
    });
  }

  // What the last undo or redo did, for screen readers.
  const [announcement, setAnnouncement] = useState("");
  const move = useCallback(
    async (direction: "undo" | "redo") => {
      // A whole-column save is on its way; undoing now could land on top of it.
      if (replacingRef.current.size > 0) return;
      // A failed one must not be retried over what this puts back.
      setReplacing({});
      const name = stepName(direction === "undo" ? history.undoKey() : history.redoKey());
      setHistoryError(null);
      const ok = await (direction === "undo" ? history.undo() : history.redo());
      if (ok) setAnnouncement(`${direction === "undo" ? "Undid" : "Redid"} ${name}`);
    },
    [history],
  );

  // Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes, except while typing in a field.
  useEffect(() => attachUndoKeys(window, (direction) => void move(direction)), [move]);

  // Undo and redo are also offered to whatever holds historyRef; the editor keeps the history.
  useEffect(() => {
    if (!historyRef) return;
    const run = (move: () => boolean | Promise<boolean>) => {
      setHistoryError(null);
      return move();
    };
    historyRef.current = { history, undo: () => run(() => history.undo()), redo: () => run(() => history.redo()) };
    return () => {
      historyRef.current = null;
    };
  }, [history, historyRef]);

  function select(next: Selection, trigger?: HTMLElement) {
    // Closing or swapping a panel saves what was just typed.
    flushThen(store, () => {
      if (trigger) triggerRef.current = trigger;
      setSelection(next);
    });
  }

  /** Saves pending edits first, so nothing is still on its way when the board is replaced. */
  async function openNewBoard(field: BoardField, value: string) {
    changeTriggerRef.current = document.activeElement as HTMLElement | null;
    store.flushAll();
    await store.whenIdle();
    setChange({ field, choices: boardChange(game.round_count, board.settings, field, value) });
  }

  function closeNewBoard() {
    setChange(null);
    changeTriggerRef.current?.focus();
  }

  /** The board was rebuilt: every old category and clue is gone, so their drafts go too. Settings stays open. */
  function newBoardDone() {
    setReplacing({});
    setHistoryError(null);
    closeNewBoard();
  }

  /** A board cell was pressed: the cell whose panel is open closes it (same path as clicking outside), any other opens its own. */
  function pressCell(next: NonNullable<Selection>, trigger: HTMLElement) {
    if (cellPress(selection, next) === "open") return select(next, trigger);
    triggerRef.current = trigger;
    closePanel(true);
  }

  /** Closes the panel; focus goes back to what opened it unless the user moved on. */
  function closePanel(restoreFocus: boolean) {
    const trigger = triggerRef.current;
    select(null);
    if (restoreFocus && trigger?.isConnected) trigger.focus();
  }

  function suggest(clueId: string, level: SuggestionLevel) {
    store.flushAll();
    void ai.request(clueKey(clueId), { kind: "clue", clueId, level }, () => store.whenIdle());
  }

  function suggestFill(categoryId: string, hint: string) {
    store.flushAll();
    void ai.request(fillKey(categoryId), { kind: "category", categoryId, hint }, () => store.whenIdle());
  }

  function suggestFinal(level: SuggestionLevel) {
    store.flushAll();
    void ai.request(finalAiKey(board), { kind: "final", gameId: game.id, level }, () => store.whenIdle());
  }

  /** Saved like typed text, so it can't be overtaken by an older auto-save. */
  function acceptFinal() {
    const key = finalAiKey(board);
    const entry = ai.getState()[key];
    const final = latest.get().finalRound;
    if (entry?.status !== "ready" || entry.suggestion.status !== "final" || !final) return;
    const { category, clueText, answer } = entry.suggestion;
    void ai.accept(key, async () => {
      // The card's save status takes it from here, including "Try again".
      acceptText({
        store,
        key: finalKey(game.id),
        server: finalDraft(final),
        save: saveWith(updateFinalRoundAction, "gameId", game.id),
        chosen: { category, clueText, answer },
        record: (step, before, after) => pushFields(step, before, after, putFinal, false),
      });
      return { ok: true };
    });
  }

  /** Saved like typed text, so it can't be overtaken by an older auto-save. */
  function acceptClue(clue: BoardClue, index: number) {
    const key = clueKey(clue.id);
    const entry = ai.getState()[key];
    if (entry?.status !== "ready" || entry.suggestion.status !== "suggestions") return;
    const chosen = entry.suggestion.suggestions[index];
    if (!chosen) return;
    void ai.accept(key, async () => {
      // The panel's save status takes it from here, including "Try again".
      acceptText({
        store,
        key,
        server: clueDraft(clue),
        save: saveWith(updateClueAction, "clueId", clue.id),
        chosen,
        record: (step, before, after) => pushFields(step, before, after, (values) => putClue(clue.id, values), false),
      });
      return { ok: true };
    });
  }

  /** The panel content for the selected category: its title and five clues, saved as they are typed. */
  function categoryPanel() {
    if (selection?.kind !== "category") return null;
    for (const round of rounds) {
      for (const [position, category] of round.categories.entries()) {
        if (category?.id !== selection.id) continue;
        const id = category.id;
        const key = categoryKey(id);
        const keys = [key, ...category.clues.flatMap((clue) => (clue ? [clueKey(clue.id)] : []))];
        const pending = replacing[id];
        const busy = pending !== undefined && pending.error === null;
        const flush = () => keys.forEach((each) => store.flush(each));
        const label = columnName(store, round, position);
        return {
          label,
          content: (
            <CategoryPanel
              key={id}
              label={label}
              roundLabel={`Round ${round.round}`}
              values={busy ? pending.next : columnText(category)}
              rows={ROWS.map((row) => ({
                value: category.clues[row]?.value ?? null,
                isDoubleEureka: category.clues[row]?.is_double_eureka ?? false,
                missing: !category.clues[row],
              }))}
              view={
                busy
                  ? { status: "saving", error: null }
                  : pending?.error != null
                    ? { status: "error", error: pending.error }
                    : combinedView(keys.map((each) => store.view(each)))
              }
              busy={busy}
              onChange={(target, value) => {
                // Newer typing wins over a failed whole-column save.
                dropReplacing(id);
                if (target === "title") {
                  typeField({
                    store,
                    key,
                    server: categoryDraft(category),
                    save: saveWith(updateCategoryTitleAction, "categoryId", id),
                    field: "title",
                    value,
                    record: (step, before, after) => pushFields(step, before, after, (values) => putTitle(id, values)),
                  });
                  return;
                }
                const clue = category.clues[target.row];
                if (!clue) return;
                typeField({
                  store,
                  key: clueKey(clue.id),
                  server: clueDraft(clue),
                  save: saveWith(updateClueAction, "clueId", clue.id),
                  field: target.field,
                  value,
                  record: (step, before, after) => pushFields(step, before, after, (values) => putClue(clue.id, values)),
                });
              }}
              onFlush={flush}
              onRetry={() => (pending?.error != null ? void replace(category, pending.next) : flush())}
              onReplace={(next) => void replace(category, next)}
              ai={{
                request: requests[fillKey(id)],
                busy: isBusy(requests),
                onFill: (idea) => suggestFill(id, idea),
                onDismiss: () => ai.dismiss(fillKey(id)),
                clues: ROWS.map((row) => {
                  const clue = category.clues[row];
                  if (!clue) return undefined;
                  return {
                    request: requests[clueKey(clue.id)],
                    onSuggest: (level: SuggestionLevel) => suggest(clue.id, level),
                    onAccept: (index: number) => {
                      // As with typing: a failed whole-column save must not be retried over this.
                      dropReplacing(id);
                      acceptClue(clue, index);
                    },
                    onDismiss: () => ai.dismiss(clueKey(clue.id)),
                  };
                }),
              }}
              onClose={() => closePanel(true)}
            />
          ),
        };
      }
    }
    return null;
  }

  /** The panel content for the selected clue, if the board still has it. */
  function cluePanel() {
    if (selection?.kind !== "clue") return null;
    for (const round of rounds) {
      const chosen = countDoubleEureka(round);
      const limit = DOUBLE_EUREKA_COUNTS[round.round];
      for (const [position, category] of round.categories.entries()) {
        const clue = category?.clues.find((c) => c?.id === selection.id);
        if (!clue) continue;
        const key = clueKey(clue.id);
        const server = clueDraft(clue);
        const { clueText, answer } = store.values(key, server);
        const cell = `${columnName(store, round, position)}, ${formatValue(clue.value)}`;
        // The cell that would lose its mark if this one were turned on.
        const moveFrom =
          !clue.is_double_eureka && chosen >= limit && canMoveDoubleEureka(round.round)
            ? round.categories
                .flatMap((from, column) => (from?.clues ?? []).map((c) => ({ from, column, c })))
                .find(({ c }) => c?.is_double_eureka)
            : undefined;
        const moveNote =
          moveFrom?.from && moveFrom.c
            ? doubleEurekaMoveNote(
                round.round,
                store.values(categoryKey(moveFrom.from.id), categoryDraft(moveFrom.from)).title ||
                  `column ${moveFrom.column + 1}`,
                formatValue(moveFrom.c.value),
              )
            : undefined;
        const moveFromId = moveFrom?.c?.id;
        return {
          label: cell,
          content: (
            <CluePanel
              key={clue.id}
              cell={cell}
              category={category ? store.values(categoryKey(category.id), categoryDraft(category)).title : ""}
              valueLabel={formatValue(clue.value)}
              roundLabel={`Round ${round.round}`}
              clueText={clueText}
              answer={answer}
              view={store.view(key)}
              // Its column is being replaced, which would drop anything typed now.
              busy={category !== null && replacing[category.id]?.error === null}
              onChange={(field, value) => {
                const before = store.values(key, server)[field];
                store.edit(key, server, saveWith(updateClueAction, "clueId", clue.id), field, value);
                pushFields(`${key}:${field}`, { [field]: before }, { [field]: value }, (values) => putClue(clue.id, values));
              }}
              onFlush={() => store.flush(key)}
              onClose={() => closePanel(true)}
              photo={<CluePhoto clueId={clue.id} cell={cell} hasImage={clue.has_image === true} imageUrl={clue.image_url} />}
              video={<ClueVideo clueId={clue.id} cell={cell} hasVideo={clue.has_video === true} videoUrl={clue.video_url} />}
              doubleEureka={
                <DoubleEurekaToggle
                  clueId={clue.id}
                  isOn={clue.is_double_eureka}
                  roundFull={chosen >= limit}
                  cell={cell}
                  moveNote={moveNote}
                  onToggled={(on) => {
                    setHistoryError(null);
                    const step = doubleEurekaStep({ clueId: clue.id, on, movedFrom: moveFromId, put: putDoubleEureka });
                    history.push(step as HistoryStep);
                  }}
                />
              }
            >
              <AiSuggestions
                label="Suggest a new clue"
                levels
                request={requests[key]}
                busy={isBusy(requests)}
                onSuggest={(level) => suggest(clue.id, level)}
                onAccept={(index) => acceptClue(clue, index)}
                onDismiss={() => ai.dismiss(key)}
              />
            </CluePanel>
          ),
        };
      }
    }
    return null;
  }

  /** The panel content for Settings: name, date, Final Round and the board facts. Not part of the undo history. */
  function settingsPanel() {
    if (selection?.kind !== "settings") return null;
    const key = settingsKey(game.id);
    const server = settingsDraft(game);
    return {
      label: "Settings",
      content: (
        <SettingsPanel
          key="settings"
          values={store.values(key, server) as ReturnType<typeof settingsDraft>}
          roundCount={game.round_count}
          view={store.view(key)}
          onChange={(field, value) => store.edit(key, server, saveSettings(game.id), field, value)}
          onFlush={() => store.flush(key)}
          settings={board.settings}
          onBoardChange={(field, value) => void openNewBoard(field, value)}
          onClose={() => closePanel(true)}
        />
      ),
    };
  }

  // One panel at a time: the clue or category editor, or Settings, takes the one slot.
  const panel = cluePanel() ?? categoryPanel() ?? settingsPanel();
  const settingsOpen = selection?.kind === "settings";

  // One status for the header: an undo that failed, then the auto-save's own, with an undo under way as "Saving…".
  const summary = store.summary();
  const status: SaveView =
    historyError !== null
      ? { status: "error", error: historyError }
      : summary.status === "error" || summary.status === "saving"
        ? summary
        : history.busy() || anyReplacing
          ? { status: "saving", error: null }
          : summary;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] items-start gap-7 px-6 py-6 sm:px-10">
      {/* With the panel open the board narrows and sits to its left; closed, it takes the full width. */}
      <div className="min-w-0 flex-1 space-y-6">
        <div className="sticky top-0 z-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 bg-regal-navy py-2">
          {header ? (
            <div className="min-w-0 space-y-1">
              <h1 className="font-display text-host-title leading-[1.05] font-normal tracking-[0.01em] break-words">
                {header.title}
              </h1>
              {header.subtitle && <p className="text-host-body text-text-soft">{header.subtitle}</p>}
            </div>
          ) : (
            <h1 className="font-display text-host-panel-heading font-normal tracking-[0.02em]">Edit board</h1>
          )}
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <SaveStatusLine
              view={status}
              onRetry={historyError === null ? () => store.flushAll() : undefined}
              idle={header ? "Saved" : "Changes save automatically."}
            />
            <UndoRedo
              canUndo={history.canUndo()}
              canRedo={history.canRedo()}
              undoKey={history.undoKey()}
              redoKey={history.redoKey()}
              busy={history.busy() || anyReplacing}
              onUndo={() => void move("undo")}
              onRedo={() => void move("redo")}
              announcement={announcement}
            />
            {/* One button, so a press on the word is inside the trigger too. */}
            <button
              type="button"
              role="switch"
              aria-checked={editing}
              {...TRIGGER}
              onClick={() => switchEditMode(!editing, selection?.kind ?? null, () => select(null), setEditing)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full text-host-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bright-amber"
            >
              Edit
              <span
                aria-hidden
                className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors ${editing ? "bg-cayenne-red" : "bg-french-blue"}`}
              >
                <span
                  className={`absolute top-[3px] h-5 w-5 rounded-full ${editing ? "left-[23px] bg-bright-amber" : "left-[3px] bg-text-soft"}`}
                />
              </span>
            </button>
            {header?.settings && (
              <Button
                variant="secondary"
                size="sm"
                aria-expanded={settingsOpen}
                className={settingsOpen ? "!bg-french-blue" : ""}
                {...TRIGGER}
                onClick={(event) => {
                  if (settingsOpen) closePanel(true);
                  else select({ kind: "settings", id: game.id }, event.currentTarget);
                }}
              >
                Settings
              </Button>
            )}
            {header?.launch}
          </div>
        </div>

        {rounds.map((round) => (
          <RoundGrid
            key={round.round}
            store={store}
            onSelect={pressCell}
            editing={editing}
            round={round}
            selection={selection}
          />
        ))}
        {game.final_round_enabled && (
          <FinalRoundCard
            store={store}
            gameId={game.id}
            finalRound={finalRound}
            editing={editing}
            request={requests[finalAiKey(board)]}
            busy={isBusy(requests)}
            onSuggest={suggestFinal}
            onAccept={acceptFinal}
            onDismiss={() => ai.dismiss(finalAiKey(board))}
            onChanged={(field, before, after) =>
              pushFields(`final:${game.id}:${field}`, { [field]: before }, { [field]: after }, putFinal)
            }
          />
        )}
      </div>

      {panel && (
        <EditorSidePanel label={panel.label} onClose={closePanel}>
          {panel.content}
        </EditorSidePanel>
      )}

      {change && (
        <NewBoardDialog
          gameId={game.id}
          title={boardChangeTitle(change.field)}
          choices={change.choices}
          typedTheme={board.settings?.pack === CUSTOM_PACK ? board.settings.themeText : null}
          onCancel={closeNewBoard}
          onDone={newBoardDone}
          clearHistory={() => history.clear()}
        />
      )}
    </div>
  );
}
