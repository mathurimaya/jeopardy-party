"use client";

import { useEffect } from "react";
import { Buzzer } from "@/components/player/buzzer";
import { DoubleEureka } from "@/components/player/double-eureka";
import { FinalRound } from "@/components/player/final-round";
import { PlayerView } from "@/components/player/player-view";
import type { PublicView } from "@/lib/game/projection";
import { useLiveSession } from "@/lib/game/use-live-session";
import { useWakeLock } from "@/lib/use-wake-lock";
import { rememberName } from "./remembered-name";

/**
 * A joined player's phone. Follows the game, reloading when the phone wakes or
 * reconnects (see watchSession). Phases come only from the server, never from
 * the phone's clock.
 */
export function PlayerShell({
  sessionId,
  playerId,
  initialView,
}: {
  sessionId: string;
  playerId: string;
  initialView: PublicView;
}) {
  const view = useLiveSession(sessionId) ?? initialView;
  const name = view.players.find((player) => player.id === playerId)?.name;
  useEffect(() => {
    if (name) rememberName(name);
  }, [name]);
  // Keep the phone awake for the whole game; let it sleep once the game is over.
  useWakeLock(view.phase !== "game_over");

  return (
    <PlayerView
      view={view}
      playerId={playerId}
      finalEntry={<FinalRound view={view} playerId={playerId} />}
      buzzer={
        view.doubleEureka?.playerId === playerId ? (
          <DoubleEureka view={view} />
        ) : (
          <Buzzer view={view} playerId={playerId} />
        )
      }
    />
  );
}
