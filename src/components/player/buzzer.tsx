"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { playerBuzz } from "@/app/join/[code]/actions";
import type { PublicView } from "@/lib/game/projection";
import { getSoundContext, unlockSound } from "@/lib/sound";
import { playEffect } from "@/lib/sound-effects";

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

const VIBRATE_MS = 80;

/** A short vibration, where the phone has one (iPhone Safari does not). */
function vibrate() {
  navigator.vibrate?.(VIBRATE_MS);
}

/** A quiet click. The press is the gesture that lets the page play audio. */
function playClick() {
  // Quiet: no test beep, only the click. A muted phone stays muted.
  if (!unlockSound(undefined, true)) return;
  const audio = getSoundContext();
  if (audio) playEffect(audio, "click");
}

/** What the player feels and hears on a press. Neither can stop the other, or the buzz. */
export function buzzFeedback(effects: readonly (() => void)[] = [vibrate, playClick]) {
  for (const effect of effects) {
    try {
      effect();
    } catch {
      // Nice to have: a phone without it still buzzes.
    }
  }
}

/**
 * One press: the buzz is on its way before any sound or vibration starts, and
 * both start inside the press, as browsers require. Resolves like buzzFailed.
 */
export function pressBuzzer(
  sessionId: string,
  send: typeof playerBuzz = playerBuzz,
  feedback: () => void = buzzFeedback,
): Promise<boolean> {
  const failed = buzzFailed(sessionId, send);
  feedback();
  return failed;
}

/** How long the button stays pushed down, however fast the reply comes back. */
export const PRESS_MS = 250;

/** Ends a press PRESS_MS from now, whatever the reply does. Returns how to cancel. */
export function holdPress(release: () => void): () => void {
  const timer = setTimeout(release, PRESS_MS);
  return () => clearTimeout(timer);
}

const MIN_FIT_PX = 12;

/**
 * Shrinks the target's text, one pixel at a time, until the box around it holds
 * it without a word having to break. Short labels keep the size their CSS gives them.
 */
function useFitText(key: string) {
  const box = useRef<HTMLSpanElement>(null);
  const fitted = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const outer = box.current;
      const text = fitted.current;
      if (!outer || !text) return;
      text.style.fontSize = "";
      let size = parseFloat(getComputedStyle(text).fontSize);
      while (
        size > MIN_FIT_PX &&
        (outer.scrollWidth > outer.clientWidth || outer.scrollHeight > outer.clientHeight)
      ) {
        size -= 1;
        text.style.fontSize = `${size}px`;
      }
    };
    fit();
    // The fonts load after the first paint and change the widths.
    let live = true;
    void document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [key]);
  return { box, fitted };
}

export function BuzzerButton({
  state,
  winnerName = "",
  sending = false,
  pressed = false,
  pressCount = 0,
  onBuzz,
}: {
  state: BuzzerState;
  winnerName?: string;
  /** A tap is on its way to the server. */
  sending?: boolean;
  /** The player just tapped: push down and flash, whatever the answer is. */
  pressed?: boolean;
  /** Which tap this is, so a quick second tap flashes again. */
  pressCount?: number;
  onBuzz?: () => void;
}) {
  const label = {
    locked: "Locked",
    open: sending ? "Buzzing…" : "BUZZ",
    won: "You buzzed first!",
    lost: winnerName,
  }[state];
  const { box, fitted } = useFitText(`${state}|${label}`);
  // Each state differs in fill, size and text, not only colour (mockup: phone-states).
  const look = {
    locked:
      "bg-regal-navy text-text-soft text-[3.5rem] leading-none shadow-[inset_0_0_0_6px_var(--french-blue)]",
    // Pushed down, the button drops onto its edge. "active" does it the moment a
    // finger lands: the first tap also starts the sound, which can hold up React.
    open: `bg-berry-lipstick text-white text-[6rem] leading-none enabled:active:translate-y-2 enabled:active:shadow-[0_0_0_12px_rgba(217,3,104,0.25),0_2px_0_var(--buzz-edge)] ${
      pressed
        ? "shadow-[0_0_0_12px_rgba(217,3,104,0.25),0_2px_0_var(--buzz-edge)]"
        : "shadow-[0_0_0_12px_rgba(217,3,104,0.25),0_10px_0_var(--buzz-edge)]"
    } ${sending ? "scale-95 brightness-75" : ""}`,
    won: "bg-bright-amber text-regal-navy text-[3.25rem] leading-[1.05] shadow-[0_0_0_12px_rgba(255,208,0,0.25),0_10px_0_#c9a400]",
    lost: "bg-regal-navy text-foreground text-[2.5rem] leading-[1.1] shadow-[inset_0_0_0_6px_var(--french-blue)]",
  }[state];

  return (
    <button
      type="button"
      disabled={state !== "open" || sending}
      onClick={onBuzz}
      aria-label={state === "lost" ? `Someone else got it: ${winnerName}` : undefined}
      data-pressed={pressed || undefined}
      className={`relative mx-auto block size-[18.75rem] touch-manipulation select-none rounded-full p-10 text-center font-display tracking-[0.04em] [hyphens:none] disabled:cursor-default ${pressed ? "translate-y-2" : ""} ${look}`}
    >
      {/* The 220px inside the circle. Words stay whole: text shrinks instead of breaking. */}
      <span ref={box} className="flex size-full flex-col [hyphens:none] [overflow-wrap:normal]">
        {state === "lost" && (
          <small className="mt-auto block font-sans text-phone-body font-medium leading-[1.3] text-text-soft">
            Someone else got it
          </small>
        )}
        <span ref={fitted} className={`block w-full ${state === "lost" ? "mb-auto mt-2" : "my-auto"}`}>
          {label}
        </span>
      </span>
      {/* White, so it never looks like the amber of a win. None for reduced motion. */}
      {pressed && (
        <span
          key={pressCount}
          aria-hidden="true"
          data-testid="buzz-flash"
          className="pointer-events-none absolute inset-0 rounded-full bg-white opacity-0 motion-safe:animate-buzz-flash motion-reduce:hidden"
        />
      )}
    </button>
  );
}

export function Buzzer({ view, playerId }: { view: PublicView; playerId: string }) {
  const [once] = useState(createTapGuard);
  const [sending, setSending] = useState(false);
  // The view version of the last tap that did not get through.
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const state = buzzerState(view, playerId);
  const [press, setPress] = useState({ count: 0, down: false });
  // Timed from when the press is on screen, not from the tap, so a slow first tap still shows it.
  useEffect(() => {
    if (press.down) return holdPress(() => setPress((last) => ({ ...last, down: false })));
  }, [press]);

  const onBuzz = () =>
    once(async () => {
      setPress((last) => ({ count: last.count + 1, down: true }));
      setSending(true);
      setFailedAt(null);
      if (await pressBuzzer(view.sessionId)) setFailedAt(view.version);
      setSending(false);
    });

  return (
    <div className="space-y-4">
      <BuzzerButton
        state={state}
        winnerName={view.buzz?.name}
        sending={sending}
        pressed={press.down}
        pressCount={press.count}
        onBuzz={onBuzz}
      />
      {state === "open" && failedAt === view.version && (
        <p role="alert" className="text-center text-phone-body text-text-soft">
          That buzz didn&apos;t get through. Tap again.
        </p>
      )}
    </div>
  );
}
