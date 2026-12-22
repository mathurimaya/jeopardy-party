"use client";

import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { attachSoundUnlock, detectSound, unlockSound } from "@/lib/sound";

/**
 * Sound for the TV page. On load it checks whether the browser already allows
 * audio; if so nothing shows. If it is blocked, a small "Tap for sound" button
 * sits in the bottom-right corner, and any click or key press on the page also
 * unlocks sound and hides it. It never covers the board.
 */
export function SoundGate() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    let stop = () => {};
    void detectSound().then((status) => {
      if (!active || status !== "blocked") return;
      setBlocked(true);
      stop = attachSoundUnlock(window, () => setBlocked(false));
    });
    return () => {
      active = false;
      stop();
    };
  }, []);

  if (!blocked) return null;

  return (
    <button
      type="button"
      onClick={() => {
        if (unlockSound()) setBlocked(false);
      }}
      className={buttonClass(
        "secondary",
        "sm",
        "fixed right-[1.5vw] bottom-[1.5vw] z-50 bg-regal-navy/90",
      )}
    >
      Tap for sound
    </button>
  );
}
