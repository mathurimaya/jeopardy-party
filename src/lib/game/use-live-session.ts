"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PublicView } from "./projection";
import { watchSession } from "./watch-session";

/**
 * The live public view of a session, or null while it loads, and whether it was
 * loaded to catch up after a (re)connect. See watchSession.
 */
export function useLiveSessionUpdate(
  sessionId: string,
  { images = false }: { images?: boolean } = {},
): {
  view: PublicView | null;
  resynced: boolean;
} {
  const [update, setUpdate] = useState<{ view: PublicView; resynced: boolean } | null>(null);

  useEffect(() => {
    let resynced = false;
    return watchSession(sessionId, {
      supabase: createClient(),
      page: document,
      network: window,
      fetch: (input, init) => window.fetch(input, init),
      images,
      onCatchUp: () => {
        resynced = true;
      },
      onView: (view) => {
        setUpdate({ view, resynced });
        resynced = false;
      },
    });
  }, [sessionId, images]);

  // Never show the previous session's view while the new one loads.
  return update?.view.sessionId === sessionId ? update : { view: null, resynced: false };
}

/** The live public view of a session, or null while it loads. */
export function useLiveSession(sessionId: string): PublicView | null {
  return useLiveSessionUpdate(sessionId).view;
}
