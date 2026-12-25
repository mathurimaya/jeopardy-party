import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AI_UNREACHABLE_MESSAGE, createAiStore, isBusy, type SuggestionReply } from "@/app/games/[gameId]/edit/ai-requests";
import { CATEGORY_HINT_MAX_LENGTH } from "@/lib/board/edits";

vi.mock("@/app/games/[gameId]/edit/actions", () => ({
  replaceCategoryAction: vi.fn(),
  setDoubleEurekaAction: vi.fn(),
  updateCategoryTitleAction: vi.fn(),
  updateClueAction: vi.fn(),
  updateFinalRoundAction: vi.fn(),
}));

const { AI_RESET_WARNING, CategoryPanel, confirmFill, fillFromSuggestion, hintFor, ideaForAi } = await import(
  "@/app/games/[gameId]/edit/category-panel"
);

const initial = {
  title: "Films",
  clues: Array.from({ length: 5 }, (_, row) => ({ clueText: `Clue ${row}`, answer: `Answer ${row}` })),
};
const rows = Array.from({ length: 5 }, () => ({ value: 200, isDoubleEureka: false }));

const render = (ai?: Parameters<typeof CategoryPanel>[0]["ai"]) =>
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
      ai,
    }),
  ).replaceAll("<!-- -->", "");

const fake = { request: undefined, busy: false, onFill: () => {}, onDismiss: () => {} };
const reply: SuggestionReply = {
  status: "suggestion",
  title: "Oceans",
  clues: Array.from({ length: 5 }, (_, row) => ({ clueText: `New ${row}`, answer: `Ans ${row}` })),
};

describe("the AI fill controls", () => {
  it("offers the idea box with AI populate, then 'or', then Suggest a new category", () => {
    const html = render(fake);
    const order = ["Describe your category", "AI populate</button>", ">or</p>", "Suggest a new category</button>"];
    const at = order.map((text) => html.indexOf(text));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    // Enter in the box submits its own form, which holds only AI populate.
    const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
    expect(form).toMatch(/<button[^>]*type="submit"[^>]*>AI populate/);
    expect(form).not.toContain("Suggest a new category");
  });

  it("turns AI populate off while the box is empty, and leaves Suggest on", () => {
    const html = render(fake);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>AI populate/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Suggest a new category/);
  });

  it("shows the idea box (limited), but not the warning until asked", () => {
    const html = render(fake);
    expect(html).not.toMatch(/optional/i);
    expect(html).toContain(`maxLength="${CATEGORY_HINT_MAX_LENGTH}"`);
    expect(html).not.toContain(AI_RESET_WARNING);
  });

  it("is absent without AI", () => {
    expect(render()).not.toContain("Suggest a new category");
  });

  it("disables both buttons while any request is in flight", () => {
    const html = render({ ...fake, busy: true });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>AI populate/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Suggest a new category/);
    expect(html).toContain("Another suggestion is still loading.");
  });

  it("says it is asking the AI while its own request loads", () => {
    const html = render({ ...fake, busy: true, request: { status: "loading" } });
    expect(html).toContain("Asking the AI.");
  });

  it("shows the existing friendly error", () => {
    const html = render({ ...fake, request: { status: "error", message: AI_UNREACHABLE_MESSAGE } });
    expect(html).toContain("Couldn&#x27;t get a suggestion");
  });
});

describe("a new clue per row", () => {
  const rowAi = { request: undefined, onSuggest: () => {}, onAccept: () => {}, onDismiss: () => {} };
  const all = Array.from({ length: 5 }, () => rowAi);
  const buttons = (html: string) => html.match(/Suggest a new clue<span class="sr-only">/g) ?? [];

  it("gives each clue row its own button and level choice", () => {
    const html = render({ ...fake, clues: all });
    expect(buttons(html)).toHaveLength(5);
    expect(html.match(/<select/g)).toHaveLength(5);
  });

  it("gives none to a row with no clue", () => {
    expect(buttons(render({ ...fake, clues: [undefined, rowAi] }))).toHaveLength(1);
  });

  it("shows a row's suggestion, to accept or dismiss", () => {
    const request = {
      status: "ready" as const,
      accepting: false,
      error: null,
      suggestion: { status: "suggestions" as const, suggestions: [{ clueText: "Fresh clue", answer: "Fresh" }] },
    };
    const html = render({ ...fake, clues: [{ ...rowAi, request }] });
    expect(html).toContain("Fresh clue");
    expect(html).toContain("suggestion 1 for $200");
    expect(html).toContain("Dismiss all");
  });

  it("disables them while a request is in flight, without repeating the note", () => {
    const html = render({ ...fake, busy: true, clues: all });
    expect(html.match(/Another suggestion is still loading\./g)).toHaveLength(1);
    expect(html.match(/<select[^>]*disabled=""/g)).toHaveLength(5);
  });
});

describe("ideaForAi and fillFromSuggestion", () => {
  it("trims, and rejects an idea over the limit", () => {
    expect(ideaForAi("  Christmas movies ")).toBe("Christmas movies");
    expect(ideaForAi("x".repeat(CATEGORY_HINT_MAX_LENGTH))).not.toBeNull();
    expect(ideaForAi("x".repeat(CATEGORY_HINT_MAX_LENGTH + 1))).toBeNull();
  });

  it("takes the title and every row from the reply, leaving the input alone", () => {
    if (reply.status !== "suggestion") throw new Error("fixture");
    const filled = fillFromSuggestion(initial, reply);
    expect(filled.title).toBe("Oceans");
    expect(filled.clues[4]).toEqual({ clueText: "New 4", answer: "Ans 4" });
    expect(initial.title).toBe("Films");
  });
});

describe("the AI store with the panel's key", () => {
  it("sends the idea as the hint, once, and keeps nothing saved", async () => {
    const send = vi.fn(async (form: FormData) => {
      void form;
      return reply;
    });
    const store = createAiStore(send);
    const fields = { kind: "category", categoryId: "c1", hint: "Oceans" };
    await Promise.all([store.request("categoryfill:c1", fields), store.request("categoryfill:c1", fields)]);
    expect(send).toHaveBeenCalledTimes(1);
    const form = send.mock.calls[0][0];
    expect(form.get("hint")).toBe("Oceans");
    expect(form.get("kind")).toBe("category");
    expect(store.getState()["categoryfill:c1"]?.status).toBe("ready");
    store.dismiss("categoryfill:c1");
    expect(store.getState()).toEqual({});
  });

  it("a failure leaves an error entry and frees the board", async () => {
    const store = createAiStore(async () => {
      throw new Error("down");
    });
    await store.request("categoryfill:c1", { kind: "category", categoryId: "c1", hint: "" });
    expect(store.getState()["categoryfill:c1"]).toEqual({ status: "error", message: AI_UNREACHABLE_MESSAGE });
    expect(isBusy(store.getState())).toBe(false);
  });
});

describe("hintFor", () => {
  it("sends the trimmed idea for AI populate", () => {
    expect(hintFor("populate", "  Oceans ")).toBe("Oceans");
  });

  it("can't populate from an empty, blank or too long idea", () => {
    for (const idea of ["", "   ", "x".repeat(CATEGORY_HINT_MAX_LENGTH + 1)]) {
      expect(hintFor("populate", idea)).toBeNull();
    }
  });

  it("ignores the box for Suggest a new category", () => {
    for (const idea of ["", "Oceans", "x".repeat(CATEGORY_HINT_MAX_LENGTH + 1)]) {
      expect(hintFor("suggest", idea)).toBe("");
    }
  });
});

describe("confirmFill", () => {
  it("sends the trimmed idea once, an empty one too, and nothing for an idea over the limit", () => {
    const onFill = vi.fn();
    expect(confirmFill("  Oceans ", onFill)).toBe(true);
    expect(onFill).toHaveBeenCalledExactlyOnceWith("Oceans");
    const empty = vi.fn();
    expect(confirmFill("  ", empty)).toBe(true);
    expect(empty).toHaveBeenCalledExactlyOnceWith("");
    const none = vi.fn();
    expect(confirmFill("x".repeat(CATEGORY_HINT_MAX_LENGTH + 1), none)).toBe(false);
    expect(none).not.toHaveBeenCalled();
  });
});
