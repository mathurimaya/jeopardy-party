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

const { AI_RESET_WARNING, CategoryPanel, fillFromSuggestion, ideaForAi, isDirty } = await import(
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
      initial,
      rows,
      onSave: async () => ({ ok: true as const }),
      onClose: () => {},
      onDirtyChange: () => {},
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
  it("shows the idea box (limited) and button, but not the warning until asked", () => {
    const html = render(fake);
    expect(html).toContain("Fill with AI");
    expect(html).toContain(`maxLength="${CATEGORY_HINT_MAX_LENGTH}"`);
    expect(html).not.toContain(AI_RESET_WARNING);
  });

  it("is absent without AI", () => {
    expect(render()).not.toContain("Fill with AI");
  });

  it("disables the button while any request is in flight", () => {
    const html = render({ ...fake, busy: true });
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Fill with AI/);
    expect(html).toContain("Another suggestion is still loading.");
  });

  it("shows Thinking while its own request loads", () => {
    const html = render({ ...fake, busy: true, request: { status: "loading" } });
    expect(html).toContain("Thinking…");
  });

  it("shows the existing friendly error", () => {
    const html = render({ ...fake, request: { status: "error", message: AI_UNREACHABLE_MESSAGE } });
    expect(html).toContain("Couldn&#x27;t get a suggestion");
  });
});

describe("ideaForAi and fillFromSuggestion", () => {
  it("trims, and rejects an idea over the limit", () => {
    expect(ideaForAi("  Christmas movies ")).toBe("Christmas movies");
    expect(ideaForAi("x".repeat(CATEGORY_HINT_MAX_LENGTH))).not.toBeNull();
    expect(ideaForAi("x".repeat(CATEGORY_HINT_MAX_LENGTH + 1))).toBeNull();
  });

  it("fills the draft only, leaving it dirty so Save is still needed", () => {
    if (reply.status !== "suggestion") throw new Error("fixture");
    const filled = fillFromSuggestion(initial, reply);
    expect(filled.title).toBe("Oceans");
    expect(filled.clues[4]).toEqual({ clueText: "New 4", answer: "Ans 4" });
    expect(isDirty(filled, initial)).toBe(true);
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

describe("confirmFill", () => {
  it("sends the trimmed idea once, and nothing for an idea over the limit", async () => {
    const { confirmFill } = await import("@/app/games/[gameId]/edit/category-panel");
    const onFill = vi.fn();
    expect(confirmFill("  Oceans ", onFill)).toBe(true);
    expect(onFill).toHaveBeenCalledExactlyOnceWith("Oceans");
    const none = vi.fn();
    expect(confirmFill("x".repeat(CATEGORY_HINT_MAX_LENGTH + 1), none)).toBe(false);
    expect(none).not.toHaveBeenCalled();
  });
});
