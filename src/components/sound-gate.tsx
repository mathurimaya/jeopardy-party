"use client";

import { useState } from "react";
import { unlockSound } from "@/lib/sound";

/** A one-time overlay over the TV screen: its click is what lets the page play audio. */
export function SoundGate() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 px-6">
      <button
        type="button"
        autoFocus
        onClick={() => {
          unlockSound();
          setOpen(false);
        }}
        className="rounded-3xl bg-accent px-[4vw] py-[3vh] text-[clamp(1.5rem,4vw,5rem)] font-bold text-background"
      >
        Enable sound
      </button>
    </div>
  );
}
