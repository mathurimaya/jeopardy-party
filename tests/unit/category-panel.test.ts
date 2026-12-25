import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));

const { CluePanel } = await import("@/app/games/[gameId]/edit/clue-panel");
const { AUTOSAVE_NOTE, BLANK_PROMPT, CategoryPanel, blankDraft, buildFields, rowHint, saveCategoryDraft, startBlank, validateDraft } = await import(
  "@/app/games/[gameId]/edit/category-panel"
);

const initial = {
  title: "Films",
  clues: Array.from({ length: 5 }, (_, row) => ({ clueText: `Clue ${row}`, answer: `Answer ${row}` })),
};
const rows = Array.from({ length: 5 }, (_, row) => ({ value: (row + 1) * 200, isDoubleEureka: row === 2 }));

const render = (over: Partial<Parameters<typeof CategoryPanel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CategoryPanel, {
      label: "Round 1, Films",
      roundLabel: "Round 1",
      values: initial,
      rows,
      view: { status: "idle", error: null },
      onChange: () => {},
      onFlush: () => {},
      onRetry: () => {},
      onReplace: () => {},
      onClose: () => {},
      ...over,
    }),
  ).replaceAll("<!-- -->", "");

describe("CategoryPanel markup", () => {
  it("shows the column's current text, with limits", () => {
    const html = render();
    expect(html).toContain('value="Films"');
    expect(html).toContain("Clue 4");
    expect(html).toContain('value="Answer 3"');
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('maxLength="200"');
  });

  it("shows values and the Double Eureka! badge read-only", () => {
    const html = render();
    expect(html).toContain("$200");
    expect(html).toContain("$1,000");
    expect(html.match(/data-double-eureka/g)).toHaveLength(1);
    expect(html).not.toContain('name="value"');
  });

  it("has no Save or Cancel, only the auto-save note and Done", () => {
    const html = render();
    expect(html).not.toContain(">Save<");
    expect(html).not.toContain(">Cancel<");
    expect(html).not.toContain('type="submit"');
    expect(html).toContain(AUTOSAVE_NOTE);
    expect(html).toContain(">Done<");
  });

  it("shows the save status at the top, above the fields", () => {
    for (const [status, text] of [["saving", "Saving…"], ["saved", ">Saved<"]] as const) {
      const html = render({ view: { status, error: null } });
      expect(html.indexOf(text)).toBeGreaterThan(html.indexOf(AUTOSAVE_NOTE));
      expect(html.indexOf(text)).toBeLessThan(html.indexOf("Category title"));
    }
    const failed = render({ view: { status: "error", error: "No connection." } });
    expect(failed).toContain("Not saved. No connection.");
    expect(failed).toContain(">Try again<");
  });

  it("warns about an empty clue or answer without an alert", () => {
    const clues = initial.clues.map((c, i) => (i === 1 ? { clueText: "", answer: " " } : c));
    const html = render({ values: { ...initial, clues } });
    expect(html).toContain("Clue 2 can&#x27;t be empty.");
    expect(html).toContain("Answer 2 can&#x27;t be empty.");
    expect(html).not.toContain('role="alert"');
    expect(render()).not.toContain("data-field-problem");
  });

  it("makes fields read-only while the column is being replaced, or where there is no clue", () => {
    expect(render()).not.toContain("readOnly");
    expect(render({ busy: true }).match(/readOnly=""/g)).toHaveLength(11);
    const missing = rows.map((row, i) => (i === 0 ? { ...row, missing: true } : row));
    expect(render({ rows: missing }).match(/readOnly=""/g)).toHaveLength(2);
  });
});

describe("CluePanel while its column is being replaced", () => {
  it("makes the clue and answer read-only", () => {
    const html = (busy: boolean) =>
      renderToStaticMarkup(
        createElement(CluePanel, {
          cell: "Round 1, Films, 200",
          clueText: "c",
          answer: "a",
          view: { status: "idle", error: null },
          busy,
          onChange: () => {},
          onFlush: () => {},
          onClose: () => {},
        }),
      );
    expect(html(true).match(/readOnly=""/g)).toHaveLength(2);
    expect(html(false)).not.toContain("readOnly");
  });
});

describe("buildFields", () => {
  it("builds the title and five pairs", () => {
    const fields = buildFields(initial);
    expect(Object.keys(fields)).toHaveLength(11);
    expect(fields.title).toBe("Films");
    expect(fields.clueText4).toBe("Clue 4");
    expect(fields.answer0).toBe("Answer 0");
  });

});

describe("saveCategoryDraft", () => {
  it("waits for queued auto-saves, then sends everything once, then cleans up", async () => {
    const order: string[] = [];
    const save = vi.fn(async () => {
      order.push("save");
      return { ok: true } as const;
    });
    const outcome = await saveCategoryDraft({
      draft: initial,
      whenIdle: async () => {
        order.push("idle");
      },
      save,
      onSaved: () => order.push("saved"),
    });
    expect(outcome).toEqual({ ok: true });
    expect(order).toEqual(["idle", "save", "saved"]);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(buildFields(initial));
  });

  it("keeps everything when the save fails", async () => {
    const onSaved = vi.fn();
    const outcome = await saveCategoryDraft({
      draft: initial,
      whenIdle: async () => {},
      save: async () => ({ ok: false, message: "Could not save." }),
      onSaved,
    });
    expect(outcome).toEqual({ ok: false, message: "Could not save." });
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("Start from blank", () => {
  it("offers the action in the panel, with easiest and hardest hints and values", () => {
    const html = render();
    expect(html).toContain(">Start from blank<");
    expect(html).toContain(">Easiest<");
    expect(html).toContain(">Hardest<");
    expect(html).toContain("$600");
    expect(rowHint(2, 5)).toBeNull();
  });

  it("clears the title and all five pairs after a yes", () => {
    const ask = vi.fn(() => true);
    const next = startBlank(initial, ask);
    expect(ask).toHaveBeenCalledWith(BLANK_PROMPT);
    expect(next).toEqual(blankDraft(5));
    expect(next.clues).toHaveLength(5);
  });

  it("keeps the old draft after a no", () => {
    expect(startBlank(initial, () => false)).toBe(initial);
  });

  it("does not ask when there is nothing to lose", () => {
    const ask = vi.fn(() => false);
    expect(startBlank(blankDraft(5), ask)).toEqual(blankDraft(5));
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("validateDraft", () => {
  const full = () => ({ title: "Xmas", clues: Array.from({ length: 5 }, () => ({ clueText: "c", answer: "a" })) });

  it("passes a complete draft", () => {
    expect(validateDraft(full())).toEqual({});
  });

  it("blocks every empty or whitespace-only field with a message naming it", () => {
    expect(Object.keys(validateDraft(blankDraft(5)))).toHaveLength(11);
    const draft = full();
    draft.clues[1].answer = "   ";
    draft.title = "";
    const problems = validateDraft(draft);
    expect(problems.title).toBe("The category title can't be empty.");
    expect(problems.answer1).toBe("Answer 2 can't be empty.");
    expect(Object.keys(problems)).toHaveLength(2);
  });

  it("counts an emoji as one character and rejects text over the limit", () => {
    const draft = full();
    draft.title = "🎄".repeat(100);
    expect(validateDraft(draft).title).toBeUndefined();
    draft.title = "🎄".repeat(101);
    expect(validateDraft(draft).title).toBe("The category title must be 100 characters or fewer.");
    draft.clues[0].clueText = "x".repeat(501);
    expect(validateDraft(draft).clueText0).toBe("Clue 1 must be 500 characters or fewer.");
  });
});

