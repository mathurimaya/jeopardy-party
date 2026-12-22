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

const {
  BLANK_PROMPT,
  CategoryPanel,
  DISCARD_PROMPT,
  blankDraft,
  rowHint,
  saveIfValid,
  startBlank,
  validateDraft,
  buildFields, isDirty, mayLeave, saveCategoryDraft } = await import(
  "@/app/games/[gameId]/edit/category-panel"
);

const initial = {
  title: "Films",
  clues: Array.from({ length: 5 }, (_, row) => ({ clueText: `Clue ${row}`, answer: `Answer ${row}` })),
};
const rows = Array.from({ length: 5 }, (_, row) => ({ value: (row + 1) * 200, isDoubleEureka: row === 2 }));

const render = () =>
  renderToStaticMarkup(
    createElement(CategoryPanel, {
      label: "Round 1, Films",
      roundLabel: "Round 1",
      initial,
      rows,
      onSave: async () => ({ ok: true as const }),
      onClose: () => {},
      onDirtyChange: () => {},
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

  it("has Save and Cancel and no auto-save", () => {
    const html = render();
    expect(html).toContain(">Save<");
    expect(html).toContain(">Cancel<");
  });
});

describe("isDirty and buildFields", () => {
  it("is clean until something differs", () => {
    expect(isDirty(initial, initial)).toBe(false);
    expect(isDirty({ ...initial, title: "Movies" }, initial)).toBe(true);
    const clues = initial.clues.map((c, i) => (i === 4 ? { ...c, answer: "x" } : c));
    expect(isDirty({ ...initial, clues }, initial)).toBe(true);
  });

  it("builds the title and five pairs", () => {
    const fields = buildFields(initial);
    expect(Object.keys(fields)).toHaveLength(11);
    expect(fields.title).toBe("Films");
    expect(fields.clueText4).toBe("Clue 4");
    expect(fields.answer0).toBe("Answer 0");
  });

  it("asks the agreed question", () => {
    expect(DISCARD_PROMPT).toBe("Discard changes?");
  });
});

describe("mayLeave", () => {
  it("asks before leaving unsaved text and honours the answer", () => {
    const ask = vi.fn(() => false);
    expect(mayLeave(true, ask)).toBe(false);
    expect(ask).toHaveBeenCalledWith("Discard changes?");
    expect(mayLeave(true, () => true)).toBe(true);
  });

  it("does not ask when nothing changed", () => {
    const ask = vi.fn(() => false);
    expect(mayLeave(false, ask)).toBe(true);
    expect(ask).not.toHaveBeenCalled();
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

describe("saveIfValid", () => {
  it("never calls save for an incomplete draft", async () => {
    const save = vi.fn(async () => ({ ok: true as const }));
    const result = await saveIfValid(blankDraft(5), save);
    expect(result.checked).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves a complete draft once and returns the outcome", async () => {
    const save = vi.fn(async () => ({ ok: true as const }));
    const result = await saveIfValid(initial, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ checked: true, outcome: { ok: true } });
  });
});
