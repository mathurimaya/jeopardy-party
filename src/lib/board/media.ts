/**
 * Clue pictures: uploading one to the private clue-media bucket, replacing it
 * and removing it. Pass the request-scoped server client, never the
 * service-role client: the storage policies in migration 0010 (first folder of
 * the path is a game the signed-in host owns) and row-level security decide
 * whose clue an id can reach.
 *
 * Objects are named <game id>/<random uuid>.<ext> here on the server. The name
 * of the uploaded file and its claimed type are never used: the type is read
 * from the file's first bytes.
 *
 * Order matters so that a failure leaves at worst an unreferenced file, never a
 * clue pointing at a missing one: upload, then point the clue at it, then
 * delete the old object (best effort). Removing clears the column first.
 *
 * Keep this file free of server-only imports.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { FAILED, isId, NOT_FOUND, touched, type EditResult } from "@/lib/board/edits";
import type { Database } from "@/lib/types/db";

export const CLUE_MEDIA_BUCKET = "clue-media";
/** The private bucket for clue videos (migration 0011). It allows 20 MiB of mp4 or webm per file. */
export const CLUE_VIDEO_BUCKET = "clue-video";
/** The most a clue video may weigh. The bucket enforces the same limit. */
export const CLUE_VIDEO_MAX_BYTES = 20 * 1024 * 1024;
/** The longest a clue video may run, in seconds. Checked in the browser, where the file can be played. */
export const CLUE_VIDEO_MAX_SECONDS = 30;
export const CLUE_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type ClueVideoType = (typeof CLUE_VIDEO_TYPES)[number];
const VIDEO_EXTENSIONS: Record<ClueVideoType, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const isVideoType = (value: unknown): value is ClueVideoType =>
  typeof value === "string" && (CLUE_VIDEO_TYPES as readonly string[]).includes(value);

const VIDEO_TOO_BIG = "That video is too big. Use one under 20 MB.";
const VIDEO_WRONG_TYPE = "Use an MP4 or WebM video.";

/** The message for a video of the wrong type or size, or null. Used by the browser for a quick check and again by the server. */
export function videoFileProblem(type: unknown, size: unknown): string | null {
  if (!isVideoType(type)) return VIDEO_WRONG_TYPE;
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) return "That video is empty.";
  if (size > CLUE_VIDEO_MAX_BYTES) return VIDEO_TOO_BIG;
  return null;
}

/** The message for a video that is too long or whose length can't be read, or null. */
export function videoDurationProblem(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return "Couldn't read how long that video is. Try another file.";
  // Rounded to a tenth so a "30 second" clip that reads 30.04 is not refused.
  if (Math.round(seconds * 10) / 10 > CLUE_VIDEO_MAX_SECONDS) {
    return `That video is too long. Use one of ${CLUE_VIDEO_MAX_SECONDS} seconds or less.`;
  }
  return null;
}
/** The most a clue picture may weigh. The bucket itself allows 5 MiB. */
export const CLUE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export type ClueImageType = "image/jpeg" | "image/png" | "image/webp";

const EXTENSIONS: Record<ClueImageType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const startsWith = (bytes: Uint8Array, at: number, signature: number[]) =>
  signature.every((byte, index) => bytes[at + index] === byte);

/** Reads the type from the file's first bytes (JPEG, PNG or WebP), or null for anything else. */
export function sniffImageType(bytes: Uint8Array): ClueImageType | null {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // RIFF, four size bytes, then WEBP
  if (startsWith(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, 8, [0x57, 0x45, 0x42, 0x50])) {
    return "image/webp";
  }
  return null;
}

const invalid = (message: string, field = "image") => ({ ok: false, reason: "invalid", field, message }) as const;

type Client = SupabaseClient<Database>;

/** Reads the clue and the game it belongs to. Another host's clue reads as not found. */
async function readClue(supabase: Client, clueId: string) {
  const clue = await supabase.from("game_clues").select("category_id, image_path, video_path").eq("id", clueId);
  if (clue.error) throw clue.error;
  if (!clue.data[0]) return null;
  const category = await supabase.from("game_categories").select("game_id").eq("id", clue.data[0].category_id);
  if (category.error) throw category.error;
  if (!category.data[0]) return null;
  return { gameId: category.data[0].game_id, imagePath: clue.data[0].image_path, videoPath: clue.data[0].video_path };
}

/** Deletes stored objects. Never throws: a file left behind is only wasted space. */
async function removeObjects(supabase: Client, paths: string[], bucket: string = CLUE_MEDIA_BUCKET) {
  if (paths.length === 0) return;
  try {
    const { error } = await supabase.storage.from(bucket).remove(paths);
    if (error) console.error("[clue-media]", error.message);
  } catch (error) {
    console.error("[clue-media]", error instanceof Error ? error.message : error);
  }
}

/**
 * Attaches a picture to a clue, replacing (and deleting) any picture it had.
 * `file` comes from the client, so nothing about it is trusted.
 */
export async function uploadClueImage(supabase: Client, clueId: unknown, file: unknown): Promise<EditResult> {
  if (!isId(clueId)) return NOT_FOUND;
  if (typeof file !== "object" || file === null || typeof (file as File).arrayBuffer !== "function") {
    return invalid("Choose a picture to upload.");
  }
  const upload = file as File;
  if (upload.size === 0) return invalid("That picture is empty.");
  if (upload.size > CLUE_IMAGE_MAX_BYTES) return invalid("That picture is too big. Use one under 2 MB.");

  let path: string | null = null;
  try {
    const bytes = new Uint8Array(await upload.arrayBuffer());
    // Size again, on the bytes actually received.
    if (bytes.byteLength > CLUE_IMAGE_MAX_BYTES) return invalid("That picture is too big. Use one under 2 MB.");
    const type = sniffImageType(bytes);
    if (!type) return invalid("Use a JPEG, PNG or WebP picture.");

    const clue = await readClue(supabase, clueId);
    if (!clue) return NOT_FOUND;

    path = `${clue.gameId}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
    const stored = await supabase.storage.from(CLUE_MEDIA_BUCKET).upload(path, bytes, { contentType: type, upsert: false });
    if (stored.error) throw stored.error;

    const saved = await touched(() =>
      // A clue has a picture or a video, never both (the database checks it too).
      supabase.from("game_clues").update({ image_path: path, video_path: null }).eq("id", clueId).select("id"),
    );
    if (!saved.ok) {
      await removeObjects(supabase, [path]);
      return saved;
    }
    if (clue.imagePath) await removeObjects(supabase, [clue.imagePath]);
    if (clue.videoPath) await removeObjects(supabase, [clue.videoPath], CLUE_VIDEO_BUCKET);
    return { ok: true };
  } catch (error) {
    console.error("[clue-media]", error instanceof Error ? error.message : (error as { message?: string }).message);
    if (path) await removeObjects(supabase, [path]);
    return FAILED;
  }
}

/** Removes a clue's picture: clears the column, then deletes the object. A clue with no picture is fine. */
export async function removeClueImage(supabase: Client, clueId: unknown): Promise<EditResult> {
  if (!isId(clueId)) return NOT_FOUND;
  try {
    const clue = await readClue(supabase, clueId);
    if (!clue) return NOT_FOUND;
    if (!clue.imagePath) return { ok: true };
    const cleared = await touched(() =>
      supabase.from("game_clues").update({ image_path: null }).eq("id", clueId).select("id"),
    );
    if (!cleared.ok) return cleared;
    await removeObjects(supabase, [clue.imagePath]);
    return { ok: true };
  } catch (error) {
    console.error("[clue-media]", (error as { message?: string }).message ?? error);
    return FAILED;
  }
}

/**
 * Deletes every picture stored for a game. Used after a board rebuild, which
 * deletes all the game's clues and so leaves their pictures unreferenced.
 * Best effort and never throws.
 */
export async function removeGameImages(supabase: Client, gameId: string): Promise<void> {
  await removeGameFolder(supabase, CLUE_MEDIA_BUCKET, gameId);
  await removeGameFolder(supabase, CLUE_VIDEO_BUCKET, gameId);
}

async function removeGameFolder(supabase: Client, bucketName: string, gameId: string): Promise<void> {
  try {
    const bucket = supabase.storage.from(bucketName);
    // Each pass deletes what it listed, so the next pass starts at the front again.
    for (let pass = 0; pass < 20; pass++) {
      const { data, error } = await bucket.list(gameId, { limit: 100 });
      if (error) throw error;
      const names = (data ?? []).filter((entry) => entry.id !== null).map((entry) => `${gameId}/${entry.name}`);
      if (names.length === 0) return;
      const removed = await bucket.remove(names);
      if (removed.error) throw removed.error;
      if (names.length < 100) return;
    }
  } catch (error) {
    console.error("[clue-media]", error instanceof Error ? error.message : (error as { message?: string }).message);
  }
}

export type VideoUploadTicket =
  | { ok: true; path: string; token: string }
  | Exclude<EditResult, { ok: true }>;

/**
 * Step 1 of a video upload. The video is too big for a Server Action, so the
 * browser sends it straight to storage. This checks the clue is the signed-in
 * host's, picks the object's name (<game id>/<random uuid>.<ext>: nothing from
 * the file is used) and issues an upload token that works for that one path
 * only. Only the claimed type and size are known here; the bucket enforces the
 * real limits and `confirmClueVideo` re-checks the stored object.
 */
export async function issueClueVideoUpload(
  supabase: Client,
  clueId: unknown,
  file: { type: unknown; size: unknown },
): Promise<VideoUploadTicket> {
  if (!isId(clueId)) return NOT_FOUND;
  const problem = videoFileProblem(file.type, file.size);
  if (problem) return invalid(problem, "video");
  try {
    const clue = await readClue(supabase, clueId);
    if (!clue) return NOT_FOUND;
    const path = `${clue.gameId}/${crypto.randomUUID()}.${VIDEO_EXTENSIONS[file.type as ClueVideoType]}`;
    const issued = await supabase.storage.from(CLUE_VIDEO_BUCKET).createSignedUploadUrl(path);
    if (issued.error || !issued.data) throw issued.error ?? new Error("no upload token");
    return { ok: true, path: issued.data.path ?? path, token: issued.data.token };
  } catch (error) {
    console.error("[clue-video]", error instanceof Error ? error.message : (error as { message?: string }).message);
    return FAILED;
  }
}

/**
 * Step 2, after the browser has uploaded the file. Re-checks the stored object
 * (its size and type as storage recorded them), and only then points the clue
 * at it, clearing any picture. An object that fails the check is deleted. The
 * old video is deleted last, best effort.
 */
export async function confirmClueVideo(supabase: Client, clueId: unknown, path: unknown): Promise<EditResult> {
  if (!isId(clueId)) return NOT_FOUND;
  if (typeof path !== "string") return NOT_FOUND;
  let confirmedPath: string | null = null;
  try {
    const clue = await readClue(supabase, clueId);
    if (!clue) return NOT_FOUND;
    // Only a name this server could have issued for this clue's game.
    const shape = new RegExp(`^${clue.gameId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(mp4|webm)$`);
    if (!shape.test(path)) return NOT_FOUND;
    confirmedPath = path;

    const info = await supabase.storage.from(CLUE_VIDEO_BUCKET).info(path);
    if (info.error || !info.data) return invalid("The video didn't finish uploading. Please try again.", "video");
    const problem = videoFileProblem(info.data.contentType, info.data.size);
    if (problem) {
      await removeObjects(supabase, [path], CLUE_VIDEO_BUCKET);
      return invalid(problem, "video");
    }

    const saved = await touched(() =>
      supabase.from("game_clues").update({ video_path: path, image_path: null }).eq("id", clueId).select("id"),
    );
    if (!saved.ok) {
      await removeObjects(supabase, [path], CLUE_VIDEO_BUCKET);
      return saved;
    }
    if (clue.videoPath && clue.videoPath !== path) await removeObjects(supabase, [clue.videoPath], CLUE_VIDEO_BUCKET);
    if (clue.imagePath) await removeObjects(supabase, [clue.imagePath]);
    return { ok: true };
  } catch (error) {
    console.error("[clue-video]", error instanceof Error ? error.message : (error as { message?: string }).message);
    if (confirmedPath) await removeObjects(supabase, [confirmedPath], CLUE_VIDEO_BUCKET);
    return FAILED;
  }
}

/** Removes a clue's video: clears the column, then deletes the object. A clue with no video is fine. */
export async function removeClueVideo(supabase: Client, clueId: unknown): Promise<EditResult> {
  if (!isId(clueId)) return NOT_FOUND;
  try {
    const clue = await readClue(supabase, clueId);
    if (!clue) return NOT_FOUND;
    if (!clue.videoPath) return { ok: true };
    const cleared = await touched(() =>
      supabase.from("game_clues").update({ video_path: null }).eq("id", clueId).select("id"),
    );
    if (!cleared.ok) return cleared;
    await removeObjects(supabase, [clue.videoPath], CLUE_VIDEO_BUCKET);
    return { ok: true };
  } catch (error) {
    console.error("[clue-video]", (error as { message?: string }).message ?? error);
    return FAILED;
  }
}
