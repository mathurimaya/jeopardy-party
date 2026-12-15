"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** A panel over the board: a dialog, so it works on a phone too. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The browser can close it without "cancel". An event left over from a
      // remount arrives after it is open again, and is ignored.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-muted/40 bg-background p-5 text-foreground backdrop:bg-black/70"
    >
      <div className="space-y-4">
        <h2 id={titleId} className="text-xl font-bold break-words">
          {title}
        </h2>
        {children}
        <button type="button" onClick={onClose} className="rounded-xl bg-accent px-4 py-2 font-semibold text-background">
          Done
        </button>
      </div>
    </dialog>
  );
}
