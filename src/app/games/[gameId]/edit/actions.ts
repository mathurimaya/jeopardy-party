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
import { confirmClueVideo, issueClueVideoUpload, removeClueImage, removeClueVideo, uploadClueImage } from "@/lib/board/media";
import { rebuildBoard, type RebuildResult } from "@/lib/games/rebuild-board";
import { updateGameSettings, type SettingsResult } from "@/lib/games/update-settings";
import { createClient } from "@/lib/supabase/server";

export type BoardEditState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "signed_out" }
  /**
   * `field` is the form field that was wrong, when `reason` is "invalid".
   * "limit" means the round already has all its Double Eureka! cells.
   * "ai" means a typed theme's board wasn't written.
   */
  | { status: "error"; reason: "invalid" | "not_found" | "failed" | "limit" | "live" | "ai"; message: string; field?: string };

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Shared by the actions: checks the host first (fail closed), saves, and
 * turns the result into what the form shows. Ownership is never read from the
 * form: row-level security applies it from the session.
 */
async function save(
  formData: unknown,
  what: string,
  write: (supabase: Client, form: FormData, hostId: string) => Promise<DoubleEurekaResult | SettingsResult | RebuildResult>,
): Promise<BoardEditState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  // Arguments come from the client, so the type is not guaranteed.
  if (!(formData instanceof FormData)) {
    return { status: "error", reason: "invalid", message: "That change couldn't be read." };
  }

  const result = await write(await createClient(), formData, host.id);
  if (!result.ok && result.reason === "invalid") {
    return { status: "error", reason: "invalid", field: result.field, message: result.message };
  }
  if (!result.ok && result.reason === "not_found") {
    return { status: "error", reason: "not_found", message: `That ${what} couldn't be found.` };
  }
  if (!result.ok && (result.reason === "live" || result.reason === "ai")) {
    return { status: "error", reason: result.reason, message: result.message };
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

/**
 * Form fields: gameId, name, date, finalRound ("true" or "false"). The host is
 * never read from the form: the owner check is row-level security.
 */
export async function updateGameSettingsAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  const state = await save(formData, "game", (supabase, form) =>
    updateGameSettings(supabase, form.get("gameId"), {
      name: form.get("name"),
      date: form.get("date"),
      finalRound: form.get("finalRound"),
    }),
  );
  // My Games shows the name, date and format too.
  if (state.status === "saved") revalidatePath("/games");
  return state;
}

/**
 * Form fields: gameId, rounds ("1" or "2"), pack, difficulty, and theme when
 * pack is "custom". Replaces every category and clue with a freshly generated
 * board. The host is never read from the form: the owner check is row-level
 * security, and the AI throttle is keyed by the signed-in host.
 */
export async function rebuildBoardAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  const state = await save(formData, "game", (supabase, form, hostId) =>
    rebuildBoard(supabase, form.get("gameId"), {
      rounds: form.get("rounds"),
      pack: form.get("pack"),
      difficulty: form.get("difficulty"),
      theme: form.get("theme"),
      hostId,
    }),
  );
  // My Games shows the format too.
  if (state.status === "saved") revalidatePath("/games");
  return state;
}

/** Form fields: clueId, image (a file: JPEG, PNG or WebP, at most 2 MB). */
export async function uploadClueImageAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "clue", (supabase, form) => uploadClueImage(supabase, form.get("clueId"), form.get("image")));
}

/** Form fields: clueId. Removing a clue that has no picture is not an error. */
export async function removeClueImageAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "clue", (supabase, form) => removeClueImage(supabase, form.get("clueId")));
}

/** What the browser needs to send a video straight to storage, or why it can't. */
export type VideoTicketState =
  | { status: "ready"; path: string; token: string }
  | { status: "signed_out" }
  | { status: "error"; message: string };

/**
 * Step 1 of a video upload. The file itself never comes here (a video is far
 * over a Server Action's body limit): this only checks the host owns the clue
 * and issues an upload token for one server-chosen path.
 */
export async function issueClueVideoUploadAction(clueId: string, type: string, size: number): Promise<VideoTicketState> {
  const host = await getSignedInHost();
  if (!host) return { status: "signed_out" };
  const ticket = await issueClueVideoUpload(await createClient(), clueId, { type, size });
  if (ticket.ok) return { status: "ready", path: ticket.path, token: ticket.token };
  if (ticket.reason === "invalid") return { status: "error", message: ticket.message };
  if (ticket.reason === "not_found") return { status: "error", message: "That clue couldn't be found." };
  return { status: "error", message: "The video couldn't be sent. Please try again." };
}

/** Step 2: the browser has uploaded the file to `path`. Checks the stored object and attaches it to the clue. */
export async function confirmClueVideoAction(clueId: string, path: string): Promise<BoardEditState> {
  const form = new FormData();
  form.set("clueId", clueId);
  form.set("path", path);
  return save(form, "clue", (supabase, fields) => confirmClueVideo(supabase, fields.get("clueId"), fields.get("path")));
}

/** Form fields: clueId. Removing a clue that has no video is not an error. */
export async function removeClueVideoAction(_previous: BoardEditState, formData: FormData): Promise<BoardEditState> {
  return save(formData, "clue", (supabase, form) => removeClueVideo(supabase, form.get("clueId")));
}
