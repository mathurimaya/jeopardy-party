"use client";

import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { runSoundGate } from "@/lib/sound";

/**
 * Sound for the TV page. If the page can be heard nothing shows. Otherwise a
 * small "Tap for sound" button sits in the bottom-right corner until a tap,
 * click or key press anywhere on the page really unlocks sound, and it comes
 * back if sound is interrupted later. It never covers the board.
 */
export function SoundGate() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => runSoundGate(setBlocked, window, document), []);

  // Only rendered in the browser: the server always renders nothing.
  if (!blocked) return null;

  return (
    <div className="fixed right-[1.5vw] bottom-[1.5vw] z-50 flex flex-col items-end gap-1">
      {/* The window listeners do the unlocking, so the button needs no handler. */}
      <button type="button" className={buttonClass("secondary", "sm", "bg-regal-navy/90")}>
        Tap for sound
      </button>
      {navigator.maxTouchPoints > 0 && (
        <p className="rounded-card bg-regal-navy/90 px-2 py-1 text-sm text-muted">
          Still silent? Turn off silent mode.
        </p>
      )}
    </div>
  );
}
