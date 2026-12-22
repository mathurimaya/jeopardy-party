"use client";

import { useEffect } from "react";
import type { JoinInfo } from "@/components/display-lobby";
import { DisplayView } from "@/components/display-view";
import { attachFullscreenKey } from "@/lib/fullscreen-key";
import { useLiveSessionUpdate } from "@/lib/game/use-live-session";

/** The live TV screen. Its only game data is the public view of the session. */
export function DisplayScreen({
  sessionId,
  gameName,
  join,
}: {
  sessionId: string;
  gameName: string;
  join: JoinInfo;
}) {
  const { view, resynced } = useLiveSessionUpdate(sessionId, { images: true });
  useEffect(() => attachFullscreenKey(document, document), []);
  return <DisplayView view={view} resynced={resynced} gameName={gameName} join={join} />;
}
