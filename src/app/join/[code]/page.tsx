import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { APP_NAME, pageTitle } from "@/lib/brand";
import { lookupJoinableSession } from "@/lib/game/join-game";
import { clientKey } from "@/lib/game/join-throttle";
import { resolveSessionPlayer } from "@/lib/game/player-session";
import { CodeForm } from "../code-form";
import { JOIN_ERRORS } from "../messages";
import { JoinForm } from "./join-form";
import { WaitingRoom } from "./waiting-room";

export const metadata: Metadata = { title: pageTitle("Join a game") };

async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const found = await lookupJoinableSession(code, clientKey(await headers()));
  if (!found.ok) {
    return (
      <>
        <p role="alert" className="rounded-xl border border-accent/50 px-4 py-3 text-accent">
          {JOIN_ERRORS[found.reason]}
        </p>
        <CodeForm />
      </>
    );
  }

  const { sessionId, gameTitle, phase } = found.session;
  const player = await resolveSessionPlayer(sessionId);
  // Only these fields: the token stays on the server.
  return player ? (
    <WaitingRoom
      key={player.playerId}
      sessionId={sessionId}
      playerId={player.playerId}
      name={player.name}
      gameTitle={gameTitle}
      initialPhase={phase}
    />
  ) : (
    <JoinForm code={found.session.code} gameTitle={gameTitle} />
  );
}

export default function JoinCodePage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-6 text-center">
        <p className="text-3xl font-extrabold tracking-tight text-accent">{APP_NAME}</p>
        <Suspense fallback={<p className="text-muted">Finding your game…</p>}>
          <Join params={params} />
        </Suspense>
      </div>
    </main>
  );
}
