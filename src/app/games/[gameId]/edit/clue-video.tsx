"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { CLUE_VIDEO_BUCKET, CLUE_VIDEO_TYPES, videoDurationProblem, videoFileProblem } from "@/lib/board/media";
import { createClient } from "@/lib/supabase/client";
import {
  confirmClueVideoAction,
  issueClueVideoUploadAction,
  removeClueVideoAction,
  type BoardEditState,
} from "./actions";
import { photoError } from "./clue-photo";

const initialState: BoardEditState = { status: "idle" };

/** For the file picker's filter only. The server and the storage bucket check the real type and size. */
const ACCEPT = CLUE_VIDEO_TYPES.join(",");

/** Reads a video's length in seconds from its metadata, in the browser. Rejects when it can't be read. */
function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (finish: () => void) => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      finish();
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => done(() => resolve(video.duration));
    video.onerror = () => done(() => reject(new Error("unreadable")));
    video.src = url;
  });
}

/**
 * The video controls for one clue: Add video, then a preview with Replace and
 * Remove. The file goes from the browser straight to storage with a one-time
 * upload token from the server (it is too big for a Server Action), and then
 * the server checks what was stored and attaches it. Like the picture controls,
 * these save at once and stay out of undo and redo.
 */
export function ClueVideo({
  clueId,
  cell,
  hasVideo,
  videoUrl,
}: {
  clueId: string;
  cell: string;
  hasVideo: boolean;
  /** A signed link for the preview. Null or missing when it could not be made. */
  videoUrl?: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [removeState, removeAction, removing] = useActionState(removeClueVideoAction, initialState);
  const [sending, startSending] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const busy = working || sending || removing;
  const error = problem ?? photoError(removeState);

  const send = async (file: File) => {
    setProblem(null);
    const fileProblem = videoFileProblem(file.type, file.size);
    if (fileProblem) return setProblem(fileProblem);
    setWorking(true);
    try {
      let seconds: number;
      try {
        seconds = await readDuration(file);
      } catch {
        return setProblem("Couldn't read that video. Try another file.");
      }
      const durationProblem = videoDurationProblem(seconds);
      if (durationProblem) return setProblem(durationProblem);

      const ticket = await issueClueVideoUploadAction(clueId, file.type, file.size);
      if (ticket.status === "signed_out") return setProblem("You've been signed out. Sign in again to save changes.");
      if (ticket.status === "error") return setProblem(ticket.message);

      const stored = await createClient()
        .storage.from(CLUE_VIDEO_BUCKET)
        .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (stored.error) return setProblem("The upload didn't finish. Please try again.");

      const state = await confirmClueVideoAction(clueId, ticket.path);
      const message = photoError(state);
      if (message) setProblem(message);
    } catch {
      setProblem("The upload didn't finish. Please try again.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-2" data-clue-video-controls>
      <p className="text-sm text-text-soft">Video</p>
      {hasVideo && (
        <div className="overflow-hidden rounded-tile-editor bg-regal-navy shadow-[inset_0_0_0_2px_var(--french-blue)]">
          {videoUrl ? (
            // A short-lived signed link to a private file.
            <video src={videoUrl} controls preload="metadata" aria-label={`Video for ${cell}`} className="block max-h-48 w-full" />
          ) : (
            <p className="px-4 py-6 text-center text-sm text-text-soft">This clue has a video. The preview isn&apos;t available right now.</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* The picker opens from the button; choosing a file starts the upload. Cancelling sends nothing. */}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={`${hasVideo ? "Replace" : "Add"} video file (${cell})`}
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) startSending(() => send(file));
          }}
        />
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {hasVideo ? "Replace video" : "Add video"}
        </Button>
        {hasVideo && (
          <form action={removeAction}>
            <input type="hidden" name="clueId" value={clueId} />
            <Button type="submit" variant="tertiary" size="sm" disabled={busy}>
              Remove video
            </Button>
          </form>
        )}
      </div>
      <p role="status" className="text-sm text-text-soft">
        {working || sending ? "Uploading…" : removing ? "Removing…" : ""}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-berry-lipstick">
          {error}
        </p>
      )}
    </div>
  );
}
