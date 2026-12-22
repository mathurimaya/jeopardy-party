import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLUE_IMAGE_MAX_BYTES,
  CLUE_MEDIA_BUCKET,
  CLUE_VIDEO_BUCKET,
  CLUE_VIDEO_MAX_BYTES,
  confirmClueVideo,
  issueClueVideoUpload,
  removeClueImage,
  removeClueVideo,
  removeGameImages,
  sniffImageType,
  uploadClueImage,
  videoDurationProblem,
  videoFileProblem,
} from "@/lib/board/media";
import { createSeededRandom, generateBoard } from "@/lib/game/generate-board";
import type { Database } from "@/lib/types/db";
import { actAs, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

vi.mock("server-only", () => ({}));
const getSignedInHost = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getSignedInHost }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const {
  uploadClueImageAction,
  removeClueImageAction,
  issueClueVideoUploadAction,
  confirmClueVideoAction,
  removeClueVideoAction,
} = await import("@/app/games/[gameId]/edit/actions");

const HOST_A = "00000000-0000-4000-8000-00000000000a";
const HOST_B = "00000000-0000-4000-8000-00000000000b";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];

/** A file whose claimed type and name are whatever the test says; only the bytes count. */
const file = (head: number[], type = "image/png", name = "photo.png", size = 64) =>
  new File([new Uint8Array([...head, ...new Array(Math.max(0, size - head.length)).fill(7)])], name, { type });

let db: PGlite;
/** The fake bucket: object path to content type. Nothing here talks to a real storage service. */
let objects: Map<string, string>;
/** The fake video bucket, and the size storage recorded for each object. */
let videos: Map<string, string>;
let videoSizes: Map<string, number>;
let issued: string[];
let storageError: string | null;
const buckets: string[] = [];

function client(): SupabaseClient<Database> {
  const from = (table: string) => {
    const where: [string, unknown][] = [];
    let changes: Record<string, unknown> | null = null;
    let columns = "*";
    const run = async () => {
      const values: unknown[] = [];
      const bind = ([column, value]: [string, unknown]) => `"${column}" = $${values.push(value)}`;
      const set = changes ? Object.entries(changes).map(bind).join(", ") : "";
      const filter = where.length ? ` where ${where.map(bind).join(" and ")}` : "";
      const sql = changes
        ? `update ${table} set ${set}${filter} returning ${columns}`
        : `select ${columns} from ${table}${filter}`;
      try {
        const { rows } = await db.query(sql, values);
        return { data: rows, error: null };
      } catch (error) {
        return { data: null, error: { message: (error as Error).message } };
      }
    };
    const query = {
      select(list: string) {
        columns = list;
        return query;
      },
      update(next: Record<string, unknown>) {
        changes = next;
        return query;
      },
      eq(column: string, value: unknown) {
        where.push([column, value]);
        return query;
      },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => run().then(resolve, reject),
    };
    return query;
  };
  const storage = {
    from(bucket: string) {
      buckets.push(bucket);
      if (bucket === CLUE_VIDEO_BUCKET) {
        return {
          async createSignedUploadUrl(path: string) {
            issued.push(path);
            return { data: { signedUrl: `https://storage.invalid/${path}`, token: `token-for-${path}`, path }, error: null };
          },
          async info(path: string) {
            const type = videos.get(path);
            if (type === undefined) return { data: null, error: { message: "not found" } };
            return { data: { contentType: type, size: videoSizes.get(path) ?? 0 }, error: null };
          },
          async remove(paths: string[]) {
            for (const path of paths) videos.delete(path);
            return { data: [], error: null };
          },
          async list(folder: string) {
            const data = [...videos.keys()]
              .filter((path) => path.startsWith(`${folder}/`))
              .map((path) => ({ id: path, name: path.slice(folder.length + 1) }));
            return { data, error: null };
          },
        };
      }
      return {
        async upload(path: string, _body: Uint8Array, options: { contentType: string; upsert: boolean }) {
          if (storageError) return { data: null, error: { message: storageError } };
          if (options.upsert || objects.has(path)) return { data: null, error: { message: "exists" } };
          objects.set(path, options.contentType);
          return { data: { path }, error: null };
        },
        async remove(paths: string[]) {
          for (const path of paths) objects.delete(path);
          return { data: [], error: null };
        },
        async list(folder: string) {
          const data = [...objects.keys()]
            .filter((path) => path.startsWith(`${folder}/`))
            .map((path) => ({ id: path, name: path.slice(folder.length + 1) }));
          return { data, error: null };
        },
      };
    },
  };
  return { from, storage } as unknown as SupabaseClient<Database>;
}

let game: { id: string; clueId: string };

async function imagePath(clueId = game.clueId) {
  await actAsOwner(db);
  const { rows } = await db.query<{ image_path: string | null }>("select image_path from game_clues where id = $1", [
    clueId,
  ]);
  await actAs(db, HOST_A);
  return rows[0].image_path;
}

function form(fields: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

beforeAll(async () => {
  db = await createTestDb();
  await approveEmail(db, "a@example.com");
  await approveEmail(db, "b@example.com");
  await createUser(db, HOST_A, "a@example.com");
  await createUser(db, HOST_B, "b@example.com");
}, 60_000);

beforeEach(async () => {
  vi.clearAllMocks();
  objects = new Map();
  videos = new Map();
  videoSizes = new Map();
  issued = [];
  storageError = null;
  buckets.length = 0;
  getSignedInHost.mockResolvedValue({ id: HOST_A, email: null });
  await actAsOwner(db);
  await db.exec("truncate games cascade");
  await actAs(db, HOST_A);
  const board = generateBoard({ rounds: 1, finalRound: true }, createSeededRandom(1));
  const created = await db.query<{ id: string }>(
    "select public.create_game('Test Night', '2026-12-28'::date, 1::smallint, true, $1::uuid, $2::jsonb) as id",
    ["10000000-0000-4000-8000-000000000001", JSON.stringify(board)],
  );
  const clue = await db.query<{ id: string }>("select id from game_clues order by id limit 1");
  game = { id: created.rows[0].id, clueId: clue.rows[0].id };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sniffImageType", () => {
  it("accepts PNG, JPEG and WebP by their first bytes", () => {
    expect(sniffImageType(new Uint8Array(PNG))).toBe("image/png");
    expect(sniffImageType(new Uint8Array(JPEG))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array(WEBP))).toBe("image/webp");
  });
  it("refuses GIF, a RIFF file that is not WebP, text and empty input", () => {
    expect(sniffImageType(new Uint8Array(GIF))).toBeNull();
    expect(sniffImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("uploadClueImage", () => {
  it.each([
    ["PNG", PNG, "png"],
    ["JPEG", JPEG, "jpg"],
    ["WebP", WEBP, "webp"],
  ])("stores a %s under the game's folder with a server-made name and sets image_path", async (_n, head, ext) => {
    // The client claims a type and a name that must both be ignored.
    const result = await uploadClueImage(client(), game.clueId, file(head, "image/gif", "../../evil.gif"));
    expect(result).toEqual({ ok: true });
    const path = await imagePath();
    expect(path).toMatch(new RegExp(`^${game.id}/[0-9a-f-]{36}\\.${ext}$`));
    expect([...objects.keys()]).toEqual([path]);
    expect(buckets.every((bucket) => bucket === CLUE_MEDIA_BUCKET)).toBe(true);
  });

  it("refuses a file that claims to be an image but is not, storing nothing", async () => {
    const spoof = new File(["<script>alert(1)</script>"], "a.png", { type: "image/png" });
    expect(await uploadClueImage(client(), game.clueId, spoof)).toMatchObject({
      ok: false,
      reason: "invalid",
      field: "image",
    });
    expect(objects.size).toBe(0);
    expect(await imagePath()).toBeNull();
  });

  it("refuses a GIF even though the bucket allows it", async () => {
    expect(await uploadClueImage(client(), game.clueId, file(GIF, "image/gif"))).toMatchObject({ reason: "invalid" });
    expect(objects.size).toBe(0);
  });

  it("refuses an oversize file and an empty one, and accepts exactly the limit", async () => {
    expect(await uploadClueImage(client(), game.clueId, file(PNG, "image/png", "a.png", CLUE_IMAGE_MAX_BYTES + 1))).toMatchObject({
      ok: false,
      reason: "invalid",
      message: expect.stringContaining("too big"),
    });
    expect(await uploadClueImage(client(), game.clueId, new File([], "a.png", { type: "image/png" }))).toMatchObject({
      reason: "invalid",
    });
    expect(objects.size).toBe(0);
    expect(await uploadClueImage(client(), game.clueId, file(PNG, "image/png", "a.png", CLUE_IMAGE_MAX_BYTES))).toEqual({
      ok: true,
    });
  });

  it("refuses a missing or non-file value", async () => {
    expect(await uploadClueImage(client(), game.clueId, null)).toMatchObject({ reason: "invalid" });
    expect(await uploadClueImage(client(), game.clueId, "photo.png")).toMatchObject({ reason: "invalid" });
  });

  it("treats another host's clue, a malformed id and an unknown id as not found, storing nothing", async () => {
    await actAs(db, HOST_B);
    expect(await uploadClueImage(client(), game.clueId, file(PNG))).toEqual({ ok: false, reason: "not_found" });
    await actAs(db, HOST_A);
    expect(await uploadClueImage(client(), "nope", file(PNG))).toEqual({ ok: false, reason: "not_found" });
    expect(await uploadClueImage(client(), "20000000-0000-4000-8000-000000000002", file(PNG))).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(objects.size).toBe(0);
    expect(await imagePath()).toBeNull();
  });

  it("replaces a picture: the new object is stored and the old one is deleted", async () => {
    await uploadClueImage(client(), game.clueId, file(PNG));
    const first = await imagePath();
    expect(await uploadClueImage(client(), game.clueId, file(JPEG, "image/jpeg", "b.jpg"))).toEqual({ ok: true });
    const second = await imagePath();
    expect(second).not.toBe(first);
    expect([...objects.keys()]).toEqual([second]);
  });

  it("keeps the old picture and stores nothing new when the upload fails", async () => {
    await uploadClueImage(client(), game.clueId, file(PNG));
    const first = await imagePath();
    storageError = "bucket down";
    expect(await uploadClueImage(client(), game.clueId, file(JPEG))).toEqual({ ok: false, reason: "failed" });
    expect(await imagePath()).toBe(first);
    expect([...objects.keys()]).toEqual([first]);
  });

  it("deletes the just-uploaded object when the column update finds no row", async () => {
    // Simulates the clue vanishing between the read and the write: the update targets an id that matches nothing.
    const real = client();
    const supabase = {
      storage: real.storage,
      from(table: string) {
        const query = (real as unknown as { from: (t: string) => unknown }).from(table) as unknown as { update: (next: unknown) => { eq: (c: string, v: unknown) => unknown } };
        if (table !== "game_clues") return query;
        const update = query.update.bind(query);
        query.update = (next: unknown) => {
          const chain = update(next);
          const eq = chain.eq.bind(chain);
          chain.eq = (column: string, value: unknown) =>
            eq(column, column === "id" ? "20000000-0000-4000-8000-000000000002" : value);
          return chain;
        };
        return query;
      },
    } as unknown as SupabaseClient<Database>;
    expect(await uploadClueImage(supabase, game.clueId, file(PNG))).toEqual({ ok: false, reason: "not_found" });
    expect(objects.size).toBe(0);
    expect(await imagePath()).toBeNull();
  });
});

describe("removeClueImage", () => {
  it("clears the column and deletes the object", async () => {
    await uploadClueImage(client(), game.clueId, file(PNG));
    expect(objects.size).toBe(1);
    expect(await removeClueImage(client(), game.clueId)).toEqual({ ok: true });
    expect(await imagePath()).toBeNull();
    expect(objects.size).toBe(0);
  });

  it("is fine on a clue with no picture", async () => {
    expect(await removeClueImage(client(), game.clueId)).toEqual({ ok: true });
  });

  it("treats another host's clue as not found and leaves the picture alone", async () => {
    await uploadClueImage(client(), game.clueId, file(PNG));
    await actAs(db, HOST_B);
    expect(await removeClueImage(client(), game.clueId)).toEqual({ ok: false, reason: "not_found" });
    expect(await removeClueImage(client(), "nope")).toEqual({ ok: false, reason: "not_found" });
    expect(objects.size).toBe(1);
    expect(await imagePath()).not.toBeNull();
  });
});

describe("removeGameImages", () => {
  it("deletes every object of the game and no one else's, and never throws", async () => {
    objects.set(`${game.id}/a.png`, "image/png");
    objects.set(`${game.id}/b.jpg`, "image/jpeg");
    objects.set("30000000-0000-4000-8000-000000000003/c.png", "image/png");
    await removeGameImages(client(), game.id);
    expect([...objects.keys()]).toEqual(["30000000-0000-4000-8000-000000000003/c.png"]);
    await expect(removeGameImages({} as SupabaseClient<Database>, game.id)).resolves.toBeUndefined();
  });
});

describe("the actions", () => {
  it("upload saves, revalidates, and reports signed out, invalid and not found", async () => {
    expect(await uploadClueImageAction({ status: "idle" }, form({ clueId: game.clueId, image: file(PNG) }))).toEqual({
      status: "saved",
    });
    expect(revalidatePath).toHaveBeenCalled();
    expect(
      await uploadClueImageAction({ status: "idle" }, form({ clueId: game.clueId, image: file(GIF, "image/gif") })),
    ).toMatchObject({ status: "error", reason: "invalid", field: "image" });
    expect(await uploadClueImageAction({ status: "idle" }, form({ clueId: "nope", image: file(PNG) }))).toMatchObject({
      status: "error",
      reason: "not_found",
    });
    getSignedInHost.mockResolvedValue(null);
    expect(await uploadClueImageAction({ status: "idle" }, form({ clueId: game.clueId, image: file(PNG) }))).toEqual({
      status: "signed_out",
    });
  });

  it("remove saves and clears", async () => {
    await uploadClueImageAction({ status: "idle" }, form({ clueId: game.clueId, image: file(PNG) }));
    expect(await removeClueImageAction({ status: "idle" }, form({ clueId: game.clueId }))).toEqual({ status: "saved" });
    expect(await imagePath()).toBeNull();
    expect(objects.size).toBe(0);
  });
});

async function mediaPaths(clueId = game.clueId) {
  await actAsOwner(db);
  const { rows } = await db.query<{ image_path: string | null; video_path: string | null }>(
    "select image_path, video_path from game_clues where id = $1",
    [clueId],
  );
  await actAs(db, HOST_A);
  return rows[0];
}

/** Pretends the browser uploaded a video to a path the server issued. */
function stored(path: string, type = "video/mp4", size = 1024) {
  videos.set(path, type);
  videoSizes.set(path, size);
}

async function attachVideo(type = "video/mp4", size = 1024) {
  const ticket = await issueClueVideoUpload(client(), game.clueId, { type, size });
  if (!ticket.ok) throw new Error("no ticket");
  stored(ticket.path, type, size);
  return ticket.path;
}

describe("video checks", () => {
  it("videoFileProblem accepts mp4 and webm within the limit only", () => {
    expect(videoFileProblem("video/mp4", 1000)).toBeNull();
    expect(videoFileProblem("video/webm", CLUE_VIDEO_MAX_BYTES)).toBeNull();
    expect(videoFileProblem("video/mp4", CLUE_VIDEO_MAX_BYTES + 1)).toMatch(/too big/);
    expect(videoFileProblem("video/quicktime", 1000)).toMatch(/MP4 or WebM/);
    expect(videoFileProblem("image/png", 1000)).toMatch(/MP4 or WebM/);
    expect(videoFileProblem("video/mp4", 0)).toMatch(/empty/);
    expect(videoFileProblem("video/mp4", Number.NaN)).toMatch(/empty/);
    expect(videoFileProblem("video/mp4", "5")).toMatch(/empty/);
  });

  it("videoDurationProblem refuses over 30 seconds and a length that can't be read", () => {
    expect(videoDurationProblem(15)).toBeNull();
    expect(videoDurationProblem(30)).toBeNull();
    expect(videoDurationProblem(30.04)).toBeNull();
    expect(videoDurationProblem(31)).toMatch(/too long/);
    expect(videoDurationProblem(Number.POSITIVE_INFINITY)).toMatch(/Couldn't read/);
    expect(videoDurationProblem(Number.NaN)).toMatch(/Couldn't read/);
    expect(videoDurationProblem(0)).toMatch(/Couldn't read/);
  });
});

describe("issueClueVideoUpload", () => {
  it("issues a token for a server-chosen path in the clue's game folder", async () => {
    const ticket = await issueClueVideoUpload(client(), game.clueId, { type: "video/webm", size: 5000 });
    expect(ticket.ok).toBe(true);
    if (!ticket.ok) return;
    expect(ticket.path).toMatch(new RegExp(`^${game.id}/[0-9a-f-]{36}\\.webm$`));
    expect(ticket.token).toContain(ticket.path);
    expect(issued).toEqual([ticket.path]);
    expect(buckets).toContain(CLUE_VIDEO_BUCKET);
  });

  it("refuses the wrong type, an oversize file, and issues nothing", async () => {
    expect(await issueClueVideoUpload(client(), game.clueId, { type: "video/avi", size: 10 })).toMatchObject({
      ok: false,
      reason: "invalid",
      field: "video",
    });
    expect(await issueClueVideoUpload(client(), game.clueId, { type: "video/mp4", size: CLUE_VIDEO_MAX_BYTES + 1 })).toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(issued).toEqual([]);
  });

  it("gives another host's clue, and a bad id, not found without issuing a token", async () => {
    await actAs(db, HOST_B);
    expect(await issueClueVideoUpload(client(), game.clueId, { type: "video/mp4", size: 10 })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await issueClueVideoUpload(client(), "nope", { type: "video/mp4", size: 10 })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(issued).toEqual([]);
  });
});

describe("confirmClueVideo", () => {
  it("records the video path after a valid upload", async () => {
    const path = await attachVideo();
    expect(await confirmClueVideo(client(), game.clueId, path)).toEqual({ ok: true });
    expect(await mediaPaths()).toEqual({ image_path: null, video_path: path });
  });

  it("replaces: points at the new object and deletes the old one", async () => {
    const first = await attachVideo();
    await confirmClueVideo(client(), game.clueId, first);
    const second = await attachVideo("video/webm");
    expect(await confirmClueVideo(client(), game.clueId, second)).toEqual({ ok: true });
    expect((await mediaPaths()).video_path).toBe(second);
    expect([...videos.keys()]).toEqual([second]);
  });

  it("clears the picture and deletes its object", async () => {
    await uploadClueImage(client(), game.clueId, file(PNG));
    expect(objects.size).toBe(1);
    const path = await attachVideo();
    expect(await confirmClueVideo(client(), game.clueId, path)).toEqual({ ok: true });
    expect(await mediaPaths()).toEqual({ image_path: null, video_path: path });
    expect(objects.size).toBe(0);
  });

  it("an upload of a picture clears the video and deletes its object", async () => {
    const path = await attachVideo();
    await confirmClueVideo(client(), game.clueId, path);
    expect(await uploadClueImage(client(), game.clueId, file(PNG))).toEqual({ ok: true });
    const paths = await mediaPaths();
    expect(paths.video_path).toBeNull();
    expect(paths.image_path).not.toBeNull();
    expect(videos.size).toBe(0);
  });

  it("deletes a stored object that is oversize or the wrong type, and keeps the old video", async () => {
    const good = await attachVideo();
    await confirmClueVideo(client(), game.clueId, good);
    // Storage's own limit would normally stop this; the re-check is the second line of defence.
    const big = await attachVideo();
    stored(big, "video/mp4", CLUE_VIDEO_MAX_BYTES + 1);
    expect(await confirmClueVideo(client(), game.clueId, big)).toMatchObject({ ok: false, reason: "invalid" });
    const wrong = await attachVideo("video/mp4", 100);
    stored(wrong, "text/html", 100);
    expect(await confirmClueVideo(client(), game.clueId, wrong)).toMatchObject({ ok: false, reason: "invalid" });
    expect((await mediaPaths()).video_path).toBe(good);
    expect([...videos.keys()]).toEqual([good]);
  });

  it("reports an upload that never arrived, and refuses a path the server did not issue for this game", async () => {
    const missing = `${game.id}/30000000-0000-4000-8000-000000000003.mp4`;
    expect(await confirmClueVideo(client(), game.clueId, missing)).toMatchObject({ ok: false, reason: "invalid" });
    const foreign = "40000000-0000-4000-8000-000000000004/30000000-0000-4000-8000-000000000003.mp4";
    stored(foreign);
    expect(await confirmClueVideo(client(), game.clueId, foreign)).toEqual({ ok: false, reason: "not_found" });
    expect(await confirmClueVideo(client(), game.clueId, `${game.id}/../x.mp4`)).toEqual({ ok: false, reason: "not_found" });
    expect(await confirmClueVideo(client(), game.clueId, 5)).toEqual({ ok: false, reason: "not_found" });
    expect(videos.has(foreign)).toBe(true);
    expect((await mediaPaths()).video_path).toBeNull();
  });

  it("another host cannot confirm onto this clue", async () => {
    const path = await attachVideo();
    await actAs(db, HOST_B);
    expect(await confirmClueVideo(client(), game.clueId, path)).toEqual({ ok: false, reason: "not_found" });
    expect((await mediaPaths()).video_path).toBeNull();
  });
});

describe("removeClueVideo", () => {
  it("clears the column and deletes the object; no video is fine", async () => {
    expect(await removeClueVideo(client(), game.clueId)).toEqual({ ok: true });
    const path = await attachVideo();
    await confirmClueVideo(client(), game.clueId, path);
    expect(await removeClueVideo(client(), game.clueId)).toEqual({ ok: true });
    expect((await mediaPaths()).video_path).toBeNull();
    expect(videos.size).toBe(0);
  });

  it("another host's clue is not found and keeps its video", async () => {
    const path = await attachVideo();
    await confirmClueVideo(client(), game.clueId, path);
    await actAs(db, HOST_B);
    expect(await removeClueVideo(client(), game.clueId)).toEqual({ ok: false, reason: "not_found" });
    expect(videos.size).toBe(1);
  });
});

describe("removeGameImages with videos", () => {
  it("also deletes the game's videos", async () => {
    stored(`${game.id}/a.mp4`);
    stored("30000000-0000-4000-8000-000000000003/b.mp4");
    await removeGameImages(client(), game.id);
    expect([...videos.keys()]).toEqual(["30000000-0000-4000-8000-000000000003/b.mp4"]);
  });
});

describe("the video actions", () => {
  it("issue returns a ticket, or why not; confirm saves; remove clears", async () => {
    const ticket = await issueClueVideoUploadAction(game.clueId, "video/mp4", 2048);
    expect(ticket).toMatchObject({ status: "ready" });
    if (ticket.status !== "ready") return;
    stored(ticket.path);
    expect(await confirmClueVideoAction(game.clueId, ticket.path)).toEqual({ status: "saved" });
    expect(revalidatePath).toHaveBeenCalled();
    expect(await removeClueVideoAction({ status: "idle" }, form({ clueId: game.clueId }))).toEqual({ status: "saved" });
    expect((await mediaPaths()).video_path).toBeNull();
    expect(await issueClueVideoUploadAction(game.clueId, "video/avi", 10)).toMatchObject({ status: "error" });
    expect(await issueClueVideoUploadAction("nope", "video/mp4", 10)).toMatchObject({ status: "error" });
    getSignedInHost.mockResolvedValue(null);
    expect(await issueClueVideoUploadAction(game.clueId, "video/mp4", 10)).toEqual({ status: "signed_out" });
    expect(await confirmClueVideoAction(game.clueId, "x")).toEqual({ status: "signed_out" });
  });
});
