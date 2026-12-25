"use client";

import { useRef } from "react";
import type { JoinInfo } from "@/components/display-lobby";
import { Button } from "@/components/ui/button";

/**
 * "Show join QR" for late players: the TV lobby's QR, link and code in a pop-up.
 * A modal <dialog> brings Escape, the focus trap and the focus return with it.
 * Unmounting it (at game over) also closes it.
 */
export function JoinQr({ join }: { join: JoinInfo }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        Show join QR
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="join-qr-title"
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-tile-editor bg-blue-card p-6 text-foreground shadow-[inset_0_0_0_2px_var(--french-blue)] backdrop:bg-regal-navy/80"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 id="join-qr-title" className="font-display text-host-panel-heading font-normal tracking-[0.02em]">
            Join the game
          </h2>
          <div
            role="img"
            aria-label={`QR code to join at ${join.url}`}
            className="w-full max-w-72 overflow-hidden rounded-tile bg-white p-2 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: join.qr }}
          />
          <p className="max-w-full break-all text-text-soft">
            <a href={join.url} target="_blank" rel="noopener" className="underline">
              {join.url}
            </a>
          </p>
          <p className="flex items-baseline gap-3 text-host-body">
            Code{" "}
            <strong className="number-shadow font-display text-host-value font-normal tracking-[0.12em] text-golden-orange">
              {join.code}
            </strong>
          </p>
          <form method="dialog">
            <Button type="submit">Close</Button>
          </form>
        </div>
      </dialog>
    </>
  );
}
