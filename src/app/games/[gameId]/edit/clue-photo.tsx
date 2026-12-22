"use client";

import { useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { removeClueImageAction, uploadClueImageAction, type BoardEditState } from "./actions";

const initialState: BoardEditState = { status: "idle" };

/** For the file picker's filter only. The server checks the real file type and size. */
const ACCEPT = "image/jpeg,image/png,image/webp";

/** The message to show for a failed or signed-out action, or null. */
export function photoError(state: BoardEditState): string | null {
  if (state.status === "signed_out") return "You've been signed out. Sign in again to save changes.";
  if (state.status === "error") return state.message;
  return null;
}

/**
 * The picture controls for one clue: Add photo, then a preview with Replace and
 * Remove. These save straight away and are not part of undo and redo, so they
 * never touch the editor's history.
 */
export function CluePhoto({
  clueId,
  cell,
  hasImage,
  imageUrl,
}: {
  clueId: string;
  /** Which cell this is, for the preview's description. */
  cell: string;
  hasImage: boolean;
  /** A signed link for the preview. Null or missing when it could not be made. */
  imageUrl?: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [uploadState, uploadAction, uploading] = useActionState(uploadClueImageAction, initialState);
  const [removeState, removeAction, removing] = useActionState(removeClueImageAction, initialState);
  const busy = uploading || removing;
  // Show the error of whichever action ran last; the other one is stale.
  const error = photoError(removeState) ?? photoError(uploadState);

  return (
    <div className="space-y-2" data-clue-photo>
      <p className="text-sm text-text-soft">Photo</p>
      {hasImage && (
        <div className="overflow-hidden rounded-tile-editor bg-regal-navy shadow-[inset_0_0_0_2px_var(--french-blue)]">
          {imageUrl ? (
            // A short-lived signed link to a private file: next/image would only proxy and cache it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={`Picture for ${cell}`} className="block max-h-48 w-full object-contain" />
          ) : (
            <p className="px-4 py-6 text-center text-sm text-text-soft">This clue has a picture. The preview isn&apos;t available right now.</p>
          )}
        </div>
      )}
      <form ref={formRef} action={uploadAction} className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <input type="hidden" name="clueId" value={clueId} />
        {/* The picker opens from the button; choosing a file sends it. Cancelling sends nothing. */}
        <input
          ref={inputRef}
          type="file"
          name="image"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={`${hasImage ? "Replace" : "Add"} photo file (${cell})`}
          disabled={busy}
          onChange={(event) => {
            if (!event.currentTarget.files?.length) return;
            // The form reads the file as it submits, so the input can be cleared at once. That lets the
            // same file be chosen again, for example after a refusal.
            formRef.current?.requestSubmit();
            event.currentTarget.value = "";
          }}
        />
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {hasImage ? "Replace" : "Add photo"}
        </Button>
      </form>
      {hasImage && (
        <form action={removeAction}>
          <input type="hidden" name="clueId" value={clueId} />
          <Button type="submit" variant="tertiary" size="sm" disabled={busy}>
            Remove
          </Button>
        </form>
      )}
      <p role="status" className="text-sm text-text-soft">
        {uploading ? "Uploading…" : removing ? "Removing…" : ""}
      </p>
      {error && (
        <p role="alert" className="text-sm text-bright-amber">
          {error}
        </p>
      )}
    </div>
  );
}
