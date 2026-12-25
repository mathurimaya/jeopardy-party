import { useEffect, useRef } from "react";
import type { PublicView } from "@/lib/game/projection";
import { soundCues } from "@/lib/game/sound-cues";
import { loadBuzzerFile, playTvEffect } from "@/lib/sound-effects";
import { getSoundContext, onSoundUnlocked } from "@/lib/sound";

/**
 * Plays the effects for the change from `previous` to `next`, if sound is on.
 * With no unlocked context nothing plays (and nothing is queued for later), so
 * the TV stays silent until the host enables sound. A failing effect never
 * breaks the screen.
 */
export function playViewEffects(
  previous: PublicView | null,
  next: PublicView | null,
  resynced: boolean,
  context: AudioContext | null = getSoundContext(),
  play: (context: AudioContext, effect: ReturnType<typeof soundCues>[number]) => void = playTvEffect,
): void {
  if (!context) return;
  for (const effect of soundCues(previous, next, resynced)) {
    try {
      play(context, effect);
    } catch (error) {
      console.error("[sound-effects]", error instanceof Error ? error.message : error);
    }
  }
}

/**
 * Decodes the buzzer file as soon as sound is unlocked (now, if it already is),
 * so the first buzz has no delay. Returns how to stop listening.
 */
export function preloadSoundFiles(
  getContext: () => AudioContext | null = getSoundContext,
  subscribe: (listener: () => void) => () => void = onSoundUnlocked,
  load: (context: AudioContext) => unknown = loadBuzzerFile,
): () => void {
  const preload = () => {
    const context = getContext();
    if (context) void load(context);
  };
  preload();
  return subscribe(preload);
}

/**
 * Plays a short effect when the TV's view changes live: a buzz, a wrong answer,
 * the winner. Effects use the shared sound context, so they follow the
 * same unlock as the Final Round music. This runs in an effect that fires after
 * the commit, so the Final Round countdown (which stops its music when it
 * unmounts) has already stopped by the time the winner fanfare starts.
 */
export function useSoundEffects(view: PublicView | null, resynced: boolean): void {
  const previous = useRef<PublicView | null>(null);
  useEffect(() => preloadSoundFiles(), []);
  useEffect(() => {
    if (view === previous.current) return;
    playViewEffects(previous.current, view, resynced);
    previous.current = view;
  }, [view, resynced]);
}
