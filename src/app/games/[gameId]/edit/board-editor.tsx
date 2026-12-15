"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createAutosaveStore, saveWith, type AutosaveStore } from "@/lib/board/autosave";
import { countDoubleEureka } from "@/lib/board/double-eureka";
import { ANSWER_MAX_LENGTH, CATEGORY_TITLE_MAX_LENGTH, CLUE_TEXT_MAX_LENGTH, CLUES_PER_CATEGORY } from "@/lib/board/edits";
import type { Board, BoardCategory, BoardClue, BoardRound } from "@/lib/board/load";
import { DOUBLE_EUREKA_COUNTS } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import { replaceCategoryAction, updateCategoryTitleAction, updateClueAction, updateFinalRoundAction } from "./actions";
import { createAiStore, isBusy, postSuggestion, type AiStore } from "./ai-requests";
import { AiSuggestions } from "./ai-suggestions";
import { CluePanel, Field, SaveStatusLine } from "./clue-panel";
import { Dialog } from "./dialog";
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

type CellProps = { store: AutosaveStore; onSelect: (selection: Selection) => void };

function CategoryHeading({
  store,
  onSelect,
  category,
  editing,
  place,
  onReplace,
}: CellProps & { category: BoardCategory; editing: boolean; place: string; onReplace: () => void }) {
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
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => onSelect({ kind: "category", id: category.id })}
        className="w-full rounded-lg text-left break-words hover:underline"
      >
        <span className="sr-only">Rename category ({place}): </span>
        {title || <span className="text-muted">Untitled</span>}
      </button>
      {view.status === "error" && <SaveStatusLine view={view} onRetry={() => store.flush(key)} />}
      <button
        type="button"
        onClick={onReplace}
        className="rounded-lg border border-muted/40 px-2 py-1 text-left text-xs font-semibold text-foreground hover:border-accent hover:text-accent"
      >
        Suggest replacement category with AI<span className="sr-only"> ({place})</span>
      </button>
    </div>
  );
}

function ClueCell({
  store,
  onSelect,
  clue,
  roundFull,
  column,
}: CellProps & { clue: BoardClue | null; roundFull: boolean; column: string }) {
  if (!clue) {
    return <td className="border border-muted/30 p-3 align-top text-sm text-muted">Empty</td>;
  }
  const key = clueKey(clue.id);
  const { clueText, answer } = store.values(key, clueDraft(clue));
  const view = store.view(key);
  return (
    <td className="space-y-1 border border-muted/30 bg-white/5 p-3 align-top">
      <button
        type="button"
        onClick={() => onSelect({ kind: "clue", id: clue.id })}
        className="block w-full space-y-1 rounded-lg text-left hover:bg-white/10"
      >
        <span className="sr-only">Edit clue: </span>
        <span className="block font-semibold">{formatValue(clue.value)}</span>
        {clue.is_double_eureka && (
          <span className="inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-background">
            Double Eureka!
          </span>
        )}
        <span className="block text-sm break-words">{clueText}</span>
        <span className="block text-sm break-words text-muted">
          Answer: <span className="font-medium text-foreground">{answer}</span>
        </span>
      </button>
      {view.status === "error" && <p className="text-sm text-accent">Not saved. Open the clue to try again.</p>}
      <DoubleEurekaToggle
        clueId={clue.id}
        isOn={clue.is_double_eureka}
        roundFull={roundFull}
        cell={`${column}, ${formatValue(clue.value)}`}
      />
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
}: CellProps & { round: BoardRound; selection: Selection; onReplace: (categoryId: string) => void }) {
  const chosen = countDoubleEureka(round);
  const limit = DOUBLE_EUREKA_COUNTS[round.round];
  return (
    <section aria-labelledby={`round-${round.round}`} className="space-y-4">
      <h2 id={`round-${round.round}`} className="text-2xl font-bold">
        Round {round.round}
      </h2>
      <p role="status" className="text-muted">
        Double Eureka!: {chosen} of {limit} chosen
      </p>
      {/* Six columns don't fit a narrow screen, so the grid scrolls sideways. */}
      <div role="region" aria-labelledby={`round-${round.round}`} tabIndex={0} className="overflow-x-auto">
        <table aria-labelledby={`round-${round.round}`} className="w-full min-w-[60rem] table-fixed border-collapse">
          <thead>
            <tr>
              {round.categories.map((category, position) => (
                <th
                  key={position}
                  scope="col"
                  className="border border-muted/30 p-3 text-left align-top text-lg font-semibold break-words text-accent"
                >
                  {category ? (
                    <CategoryHeading
                      store={store}
                      onSelect={onSelect}
                      category={category}
                      editing={selection?.kind === "category" && selection.id === category.id}
                      place={`Round ${round.round}, column ${position + 1}`}
                      onReplace={() => onReplace(category.id)}
                    />
                  ) : (
                    <span className="text-muted">Empty</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row}>
                {round.categories.map((category, position) => (
                  <ClueCell
                    key={category?.clues[row]?.id ?? position}
                    store={store}
                    onSelect={onSelect}
                    clue={category?.clues[row] ?? null}
                    roundFull={chosen >= limit}
                    column={columnName(store, round, position)}
                  />
                ))}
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
    <h2 id="final-round" className="text-2xl font-bold">
      Final Round
    </h2>
  );
  if (!finalRound) {
    return (
      <section aria-labelledby="final-round" className="space-y-4">
        {heading}
        <p className="text-muted">No Final Round clue yet.</p>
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
    <section aria-labelledby="final-round" className="space-y-4">
      {heading}
      <div className="space-y-3 rounded-2xl border border-muted/30 bg-white/5 p-4">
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

  function select(next: Selection) {
    store.flushAll();
    setSelection(next);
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

  /** The open dialog for replacing the selected category. */
  function replacePanel() {
    if (selection?.kind !== "replace") return null;
    for (const round of rounds) {
      for (const [position, category] of round.categories.entries()) {
        if (category?.id !== selection.id) continue;
        const key = categoryKey(category.id);
        return (
          <Dialog key={key} title={`Replace ${columnName(store, round, position)}`} onClose={() => select(null)}>
            <p className="text-sm text-muted">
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
          </Dialog>
        );
      }
    }
    return null;
  }

  /** The open panel for the selected clue, if the board still has it. */
  function cluePanel() {
    if (selection?.kind !== "clue") return null;
    for (const round of rounds) {
      for (const [position, category] of round.categories.entries()) {
        const clue = category?.clues.find((c) => c?.id === selection.id);
        if (!clue) continue;
        const key = clueKey(clue.id);
        const server = clueDraft(clue);
        const { clueText, answer } = store.values(key, server);
        return (
          <CluePanel
            key={clue.id}
            cell={`${columnName(store, round, position)}, ${formatValue(clue.value)}`}
            clueText={clueText}
            answer={answer}
            view={store.view(key)}
            onChange={(field, value) =>
              store.edit(key, server, saveWith(updateClueAction, "clueId", clue.id), field, value)
            }
            onFlush={() => store.flush(key)}
            onClose={() => select(null)}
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
        );
      }
    }
    return null;
  }

  return (
    <>
      <div className="sticky top-0 z-10 bg-background py-2">
        <SaveStatusLine view={store.summary()} onRetry={() => store.flushAll()} idle="Changes save automatically." />
      </div>

      {rounds.map((round) => (
        <RoundGrid
          key={round.round}
          store={store}
          onSelect={select}
          round={round}
          selection={selection}
          onReplace={(id) => {
            select({ kind: "replace", id });
            // Asks straight away, unless an earlier answer is still waiting.
            if (!ai.getState()[categoryKey(id)]) suggest("category", id);
          }}
        />
      ))}
      {game.final_round_enabled && <FinalRoundCard store={store} gameId={game.id} finalRound={finalRound} />}

      {cluePanel()}
      {replacePanel()}
    </>
  );
}
