"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createAutosaveStore, saveWith, type AutosaveStore } from "@/lib/board/autosave";
import { countDoubleEureka } from "@/lib/board/double-eureka";
import { ANSWER_MAX_LENGTH, CATEGORY_TITLE_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH, CLUES_PER_CATEGORY } from "@/lib/board/edits";
import type { Board, BoardCategory, BoardClue, BoardRound } from "@/lib/board/load";
import { DOUBLE_EUREKA_COUNTS } from "@/lib/game/rules";
import { Button } from "@/components/ui/button";
import { EditorSidePanel, PANEL_TRIGGER_ATTR } from "@/components/host/editor-side-panel";
import { formatValue } from "@/lib/games/format";
import { replaceCategoryAction, updateCategoryTitleAction, updateClueAction, updateFinalRoundAction } from "./actions";
import { createAiStore, isBusy, postSuggestion, type AiStore } from "./ai-requests";
import { AiSuggestions } from "./ai-suggestions";
import { CluePanel, Field, SaveStatusLine } from "./clue-panel";
import { DoubleEurekaToggle } from "./double-eureka-toggle";

// Not load.ts's CLUE_ROWS: that file reads the database, so only its types come here.
const ROWS = Array.from({ length: CLUES_PER_CATEGORY }, (_, row) => row);

/** The category being renamed or replaced, or the clue whose panel is open. */
type Selection = { kind: "category" | "clue" | "replace"; id: string } | null;

const categoryKey = (id: string) => `category:${id}`;
const clueKey = (id: string) => `clue:${id}`;
const finalKey = (gameId: string) => `final:${gameId}`;

const categoryDraft = (category: BoardCategory) => ({ title: category.title });
const clueDraft = (clue: BoardClue) => ({ clueText: clue.clue_text, answer: clue.answer });
const finalDraft = (final: NonNullable<Board["finalRound"]>) => ({
  category: final.category,
  clueText: final.clue_text,
  answer: final.answer,
});

/** What the panel's trigger buttons carry, so a press on them is never "outside". */
const TRIGGER = { [PANEL_TRIGGER_ATTR]: "" };

/** `trigger` is the button pressed, so focus can go back to it when the panel closes. */
type SelectFn = (selection: Selection, trigger?: HTMLElement) => void;
type CellProps = { store: AutosaveStore; onSelect: SelectFn };

function CategoryHeading({
  store,
  onSelect,
  category,
  editing,
  place,
  onReplace,
}: CellProps & { category: BoardCategory; editing: boolean; place: string; onReplace: (trigger: HTMLElement) => void }) {
  const key = categoryKey(category.id);
  const server = categoryDraft(category);
  const { title } = store.values(key, server);
  const view = store.view(key);

  if (editing) {
    return (
      <div className="space-y-1">
        <Field
          label={`Category title (${place})`}
          value={title}
          max={CATEGORY_TITLE_MAX_LENGTH}
          autoFocus
          onChange={(value) =>
            store.edit(key, server, saveWith(updateCategoryTitleAction, "categoryId", category.id), "title", value)
          }
          onBlur={() => store.flush(key)}
          onEnter={() => onSelect(null)}
        />
        <SaveStatusLine view={view} onRetry={() => store.flush(key)} />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        {...TRIGGER}
        onClick={(event) => onSelect({ kind: "category", id: category.id }, event.currentTarget)}
        className="w-full rounded-lg break-words hover:underline"
      >
        <span className="sr-only">Rename category ({place}): </span>
        {title || <span className="text-text-soft">Untitled</span>}
      </button>
      {view.status === "error" && <SaveStatusLine view={view} onRetry={() => store.flush(key)} />}
      <button
        type="button"
        {...TRIGGER}
        onClick={(event) => onReplace(event.currentTarget)}
        className="cursor-pointer rounded-full bg-regal-navy/35 px-2.5 py-1 font-sans text-xs leading-none tracking-normal hover:bg-regal-navy/60"
      >
        <span aria-hidden>Suggest new</span>
        <span className="sr-only">
          Suggest replacement category with AI ({place})
        </span>
      </button>
    </div>
  );
}

function ClueCell({
  store,
  onSelect,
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
  return (
    <td
      className={`h-[110px] rounded-tile-editor bg-cobalt-blue p-0 align-top ${selected ? "shadow-[inset_0_0_0_4px_var(--bright-amber)]" : ""}`}
    >
      <button
        type="button"
        {...TRIGGER}
        data-clue-id={clue.id}
        aria-expanded={selected}
        onClick={(event) => onSelect({ kind: "clue", id: clue.id }, event.currentTarget)}
        className="flex h-full min-h-[110px] w-full cursor-pointer flex-col items-start gap-1.5 rounded-tile-editor p-[10px_12px] text-left hover:bg-white/10"
      >
        <span className="sr-only">Edit clue: </span>
        <span className="number-shadow font-display text-[1.375rem] leading-none font-normal text-golden-orange">
          {formatValue(clue.value)}
        </span>
        <span className="line-clamp-3 text-[0.8125rem] leading-[1.3] break-words">{clueText}</span>
        {/* The answer is for screen readers here: the tile stays a quick look at the clue. */}
        <span className="sr-only">Answer: {answer}</span>
        {clue.is_double_eureka && (
          <span data-double-eureka className="mt-auto rounded-full bg-celebration px-2 py-[3px] font-display text-xs leading-none font-normal text-bright-amber">
            Double Eureka!
          </span>
        )}
      </button>
      {view.status === "error" && (
        <p className="px-3 pb-2 text-sm text-bright-amber">Not saved. Open the clue to try again.</p>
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
  round,
  selection,
  onReplace,
}: CellProps & { round: BoardRound; selection: Selection; onReplace: (categoryId: string, trigger: HTMLElement) => void }) {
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
                      category={category}
                      editing={selection?.kind === "category" && selection.id === category.id}
                      place={`Round ${round.round}, column ${position + 1}`}
                      onReplace={(trigger) => onReplace(category.id, trigger)}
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
}: {
  store: AutosaveStore;
  gameId: string;
  finalRound: Board["finalRound"];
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
      onChange={(value) => store.edit(key, server, saveWith(updateFinalRoundAction, "gameId", gameId), name, value)}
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
      </div>
    </section>
  );
}

/**
 * The board, editable. Typed text lives in the store above the grid and the
 * panel, so it is kept when a panel closes, including after a failed save.
 */
export function BoardEditor({ board }: { board: Board }) {
  const { game, rounds, finalRound } = board;
  const [store] = useState(() => createAutosaveStore());
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const [ai] = useState<AiStore>(() => createAiStore((form) => postSuggestion(game.id, form)));
  const requests = useSyncExternalStore(ai.subscribe, ai.getState, ai.getState);
  const [selection, setSelection] = useState<Selection>(null);
  /** The tile or button that opened the panel, for focus to return to. */
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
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
  }, [store, board]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!store.hasUnsaved()) return;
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

  function select(next: Selection, trigger?: HTMLElement) {
    store.flushAll();
    if (trigger) triggerRef.current = trigger;
    setSelection(next);
  }

  /** Closes the panel; focus goes back to what opened it unless the user moved on. */
  function closePanel(restoreFocus: boolean) {
    const trigger = triggerRef.current;
    select(null);
    if (restoreFocus && trigger?.isConnected) trigger.focus();
  }

  function suggest(kind: "clue" | "category", id: string) {
    const key = kind === "clue" ? clueKey(id) : categoryKey(id);
    store.flushAll();
    const fields: Record<string, string> = kind === "clue" ? { kind, clueId: id } : { kind, categoryId: id };
    void ai.request(key, fields, () => store.whenIdle());
  }

  /** Saved like typed text, so it can't be overtaken by an older auto-save. */
  function acceptClue(clue: BoardClue, index: number) {
    const key = clueKey(clue.id);
    const entry = ai.getState()[key];
    if (entry?.status !== "ready" || entry.suggestion.status !== "suggestions") return;
    const chosen = entry.suggestion.suggestions[index];
    if (!chosen) return;
    void ai.accept(key, async () => {
      const save = saveWith(updateClueAction, "clueId", clue.id);
      store.edit(key, clueDraft(clue), save, "clueText", chosen.clueText);
      store.edit(key, clueDraft(clue), save, "answer", chosen.answer);
      // The panel's save status takes it from here, including "Try again".
      store.flush(key);
      return { ok: true };
    });
  }

  function acceptCategory(category: BoardCategory) {
    const key = categoryKey(category.id);
    const entry = ai.getState()[key];
    if (entry?.status !== "ready" || entry.suggestion.status !== "suggestion") return;
    const { title, clues } = entry.suggestion;
    const fields: Record<string, string> = { title };
    // By row: a category's clues are in row order.
    clues.forEach((clue, row) => {
      fields[`clueText${row}`] = clue.clueText;
      fields[`answer${row}`] = clue.answer;
    });
    const clueKeys = category.clues.flatMap((clue) => (clue ? [clueKey(clue.id)] : []));
    void ai.accept(key, async () => {
      // An auto-save still queued would otherwise land on top of the new column.
      await store.whenIdle();
      const outcome = await saveWith(replaceCategoryAction, "categoryId", category.id)(fields);
      if (outcome.ok) {
        store.discard([key, ...clueKeys]);
        // Alternatives for the old clues no longer fit.
        ai.dismiss(...clueKeys);
      }
      return outcome;
    });
  }

  /** The panel content for replacing the selected category, and its name. */
  function replacePanel() {
    if (selection?.kind !== "replace") return null;
    for (const round of rounds) {
      for (const [position, category] of round.categories.entries()) {
        if (category?.id !== selection.id) continue;
        const key = categoryKey(category.id);
        const title = `Replace ${columnName(store, round, position)}`;
        return {
          label: title,
          content: (
            <div key={key} className="space-y-4">
              <h2 className="font-display text-host-category font-normal break-words">{title}</h2>
              <p className="text-sm text-text-soft">
                Accepting replaces the title and all five clues. Values and Double Eureka! cells stay.
              </p>
              <AiSuggestions
                label="Suggest replacement category with AI"
                request={requests[key]}
                busy={isBusy(requests)}
                values={category.clues.flatMap((clue) => (clue ? [clue.value] : []))}
                onSuggest={() => suggest("category", category.id)}
                onAccept={() => acceptCategory(category)}
                onDismiss={() => ai.dismiss(key)}
              />
              <Button onClick={() => closePanel(true)} className="min-[901px]:hidden">
                Done
              </Button>
            </div>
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
              onChange={(field, value) =>
                store.edit(key, server, saveWith(updateClueAction, "clueId", clue.id), field, value)
              }
              onFlush={() => store.flush(key)}
              onClose={() => closePanel(true)}
              doubleEureka={
                <DoubleEurekaToggle
                  clueId={clue.id}
                  isOn={clue.is_double_eureka}
                  roundFull={chosen >= limit}
                  cell={cell}
                />
              }
            >
              <AiSuggestions
                label="Suggest alternatives with AI"
                request={requests[key]}
                busy={isBusy(requests)}
                onSuggest={() => suggest("clue", clue.id)}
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

  // One panel at a time: the clue editor now, the category panel (G10) in the same slot.
  const panel = cluePanel() ?? replacePanel();

  return (
    <div className="mx-auto flex w-full max-w-[1600px] items-start gap-7 px-6 py-6 sm:px-10">
      {/* With the panel open the board narrows and sits to its left; closed, it takes the full width. */}
      <div className="min-w-0 flex-1 space-y-6">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-regal-navy py-2">
          <h1 className="font-display text-host-panel-heading font-normal tracking-[0.02em]">Edit board</h1>
          <SaveStatusLine view={store.summary()} onRetry={() => store.flushAll()} idle="Changes save automatically." />
        </div>

        {rounds.map((round) => (
          <RoundGrid
            key={round.round}
            store={store}
            onSelect={select}
            round={round}
            selection={selection}
            onReplace={(id, trigger) => {
              select({ kind: "replace", id }, trigger);
              // Asks straight away, unless an earlier answer is still waiting.
              if (!ai.getState()[categoryKey(id)]) suggest("category", id);
            }}
          />
        ))}
        {game.final_round_enabled && <FinalRoundCard store={store} gameId={game.id} finalRound={finalRound} />}
      </div>

      {panel && (
        <EditorSidePanel label={panel.label} onClose={closePanel}>
          {panel.content}
        </EditorSidePanel>
      )}
    </div>
  );
}
