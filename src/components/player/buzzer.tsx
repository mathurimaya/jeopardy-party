"use client";

import { useState } from "react";
import { playerBuzz } from "@/app/join/[code]/actions";
import type { PublicView } from "@/lib/game/projection";

export type BuzzerState = "locked" | "open" | "won" | "lost";

/** What the button shows, from the live view alone. The phone never decides who won. */
export function buzzerState(view: PublicView, playerId: string): BuzzerState {
  if (view.phase === "buzz_won" && view.buzz) {
    return view.buzz.playerId === playerId ? "won" : "lost";
  }
  return view.phase === "buzzers_open" && !view.lockedOutPlayerIds.includes(playerId)
    ? "open"
    : "locked";
}

/** Runs one task at a time: a call made while another is running is dropped. */
export function createTapGuard() {
  let busy = false;
  return async (task: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
    }
  };
}

/** Sends a tap. True if it did not get through and the player should tap again. */
export async function buzzFailed(sessionId: string, send: typeof playerBuzz = playerBuzz) {
  try {
    const result = await send(sessionId);
    // Too late or closed needs no message: the live view already says so.
    return !result.ok && result.reason !== "rejected";
  } catch {
    return true;
  }
}

export function BuzzerButton({
  state,
  winnerName = "",
  sending = false,
  onBuzz,
}: {
  state: BuzzerState;
  winnerName?: string;
  /** A tap is on its way to the server. */
  sending?: boolean;
  onBuzz?: () => void;
}) {
  const label = {
    locked: "Locked",
    open: sending ? "Buzzing…" : "BUZZ",
    won: "You buzzed first!",
    lost: `Someone else got it: ${winnerName}`,
  }[state];
  const look = {
    locked: "border-muted/30 text-muted",
    open: `border-accent bg-accent text-background active:scale-95 active:brightness-75 ${
      sending ? "scale-95 brightness-75" : ""
    }`,
    won: "border-foreground bg-foreground text-background",
    lost: "border-muted text-foreground",
  }[state];

  return (
    <button
      type="button"
      disabled={state !== "open" || sending}
      onClick={onBuzz}
      className={`min-h-48 w-full touch-manipulation select-none break-words rounded-3xl border-4 p-4 text-3xl font-bold ${look}`}
    >
      {label}
    </button>
  );
}

export function Buzzer({ view, playerId }: { view: PublicView; playerId: string }) {
  const [once] = useState(createTapGuard);
  const [sending, setSending] = useState(false);
  // The view version of the last tap that did not get through.
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const state = buzzerState(view, playerId);

  const onBuzz = () =>
    once(async () => {
      setSending(true);
      setFailedAt(null);
      if (await buzzFailed(view.sessionId)) setFailedAt(view.version);
      setSending(false);
    });

  return (
    <div className="space-y-2">
      <BuzzerButton state={state} winnerName={view.buzz?.name} sending={sending} onBuzz={onBuzz} />
      {state === "open" && failedAt === view.version && (
        <p role="alert" className="text-lg">
          That buzz didn&apos;t get through. Tap again.
        </p>
      )}
    </div>
  );
}
