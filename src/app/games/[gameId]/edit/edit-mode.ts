"use client";

import { useSyncExternalStore } from "react";

/** Whether this browser last had the board editor's Edit switch on. */
const KEY = "eureka.editMode";

let current: boolean | null = null;
const listeners = new Set<() => void>();

export function readEditMode(): boolean {
  if (current === null) {
    try {
      current = window.localStorage.getItem(KEY) === "on";
    } catch {
      current = false; // Storage can be blocked (private browsing).
    }
  }
  return current;
}

export function setEditMode(on: boolean): void {
  current = on;
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // The switch still works until the page is reloaded.
  }
  for (const listener of listeners) listener();
}

export function subscribeEditMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Off on the server and until the browser's choice has been read. */
export function useEditMode() {
  return [useSyncExternalStore(subscribeEditMode, readEditMode, () => false), setEditMode] as const;
}

/**
 * Turning the switch off closes an open clue or category panel first; if that is
 * declined ("Discard changes?"), Edit stays on. Settings stays open.
 */
export function switchEditMode(
  next: boolean,
  open: "category" | "clue" | "settings" | null,
  closePanel: () => boolean,
  set: (on: boolean) => void,
): void {
  if (!next && (open === "category" || open === "clue") && !closePanel()) return;
  set(next);
}
