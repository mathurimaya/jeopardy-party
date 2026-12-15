"use server";

import { revalidatePath } from "next/cache";
import { getSignedInHost } from "@/lib/auth/session";
import {
  CLUES_PER_CATEGORY,
  replaceCategory,
  setDoubleEureka,
  updateCategoryTitle,
  updateClue,
  updateFinalRound,
  type DoubleEurekaResult,
} from "@/lib/board/edits";
import { createClient } from "@/lib/supabase/server";

export type BoardEditState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "signed_out" }
  /**
   * `field` is the form field that was wrong, when `reason` is "invalid".
   * "limit" means the round already has all its Double Eureka! cells.
   */
  | { status: "error"; reason: "invalid" | "not_found" | "failed" | "limit"; message: string; field?: string };

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Shared by the actions: checks the host first (fail closed), saves, and
 * turns the result into what the form shows. Ownership is never read from the
 * form: row-level security applies it from the session.
 */
async function save(
  formData: unknown,
  what: string,
  write: (supabase: Client, form: FormData) => Promise<DoubleEurekaResult>,
): Promise<BoardEditState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  // Arguments come from the client, so the type is not guaranteed.
  if (!(formData instanceof FormData)) {
    return { status: "error", reason: "invalid", message: "That change couldn't be read." };
  }

  const result = await write(await createClient(), formData);
  if (!result.ok && result.reason === "invalid") {
    return { status: "error", reason: "invalid", field: result.field, message: result.message };
  }
  if (!result.ok && result.reason === "not_found") {
    return { status: "error", reason: "not_found", message: `That ${what} couldn't be found.` };
  }
  // A failed save may have written part of a category, so refresh then too.
  revalidatePath("/games/[gameId]", "page");
  revalidatePath("/games/[gameId]/edit", "page");
  if (result.ok) return { status: "saved" };
  if (result.reason === "limit") return { status: "error", reason: "limit", message: result.message };
  return { status: "error", reason: "failed", message: `The ${what} couldn't be saved. Please try again.` };
}

/** Form fields: categoryId, title. */
export async function updateCategoryTitleAction(
  _previous: BoardEditState,
  formData: FormData,
): Promise<BoardEditState> {
  return save(formData, "category", (supabase, form) =>
    updateCategoryTitle(supabase, form.get("categoryId"), form.get("title")),
  );
}

/** Form fields: clueId, clueText, answer. */
export async function updateClueAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "clue", (supabase, form) =>
    updateClue(supabase, form.get("clueId"), { clueText: form.get("clueText"), answer: form.get("answer") }),
  );
}

/** Form fields: gameId, category, clueText, answer. */
export async function updateFinalRoundAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "Final Round", (supabase, form) =>
    updateFinalRound(supabase, form.get("gameId"), {
      category: form.get("category"),
      clueText: form.get("clueText"),
      answer: form.get("answer"),
    }),
  );
}

/** Form fields: categoryId, title, and clueText0/answer0 to clueText4/answer4 (by row). */
export async function replaceCategoryAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "category", (supabase, form) =>
    replaceCategory(supabase, form.get("categoryId"), {
      title: form.get("title"),
      clues: Array.from({ length: CLUES_PER_CATEGORY }, (_, row) => ({
        clueText: form.get(`clueText${row}`),
        answer: form.get(`answer${row}`),
      })),
    }),
  );
}

/** Form fields: clueId, on ("true" or "false"). */
export async function setDoubleEurekaAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "clue", (supabase, form) => {
    const on = form.get("on");
    // Anything else is passed through unchanged, and refused as not a boolean.
    return setDoubleEureka(supabase, form.get("clueId"), on === "true" ? true : on === "false" ? false : on);
  });
}
