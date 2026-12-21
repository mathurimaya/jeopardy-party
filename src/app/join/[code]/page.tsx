import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { pageTitle } from "@/lib/brand";
import { lookupJoinableSession } from "@/lib/game/join-game";
import { clientKey } from "@/lib/game/join-throttle";
import { loadPlayerState, type PhoneState } from "@/lib/game/player-state";
import { findRejoinStatus } from "@/lib/game/rejoin";
import { CodeForm } from "../code-form";
import { JOIN_ALERT_CLASS, JoinScreen } from "../join-screen";
import { JOIN_ERRORS, REJOIN_DENIED } from "../messages";
import { JoinForm } from "./join-form";
import { PendingScreen } from "./pending-screen";
import { PlayerShell } from "./player-shell";

export const metadata: Metadata = { title: pageTitle("Join a game") };

function Phone({ view, playerId, gameTitle }: PhoneState & { gameTitle: string }) {
  return (
    <PlayerShell
      key={playerId}
      sessionId={view.sessionId}
      playerId={playerId}
      gameTitle={gameTitle}
      initialView={view}
    />
  );
}

async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const found = await lookupJoinableSession(code, clientKey(await headers()));
  if (!found.ok) {
    // A phone that played in a finished game still gets its results after a reload.
    const finished = found.finishedSessionId
      ? await loadPlayerState(found.finishedSessionId)
      : null;
    if (finished) return <Phone {...finished} gameTitle="" />;
    return (
      <>
        <p role="alert" className={JOIN_ALERT_CLASS}>
          {JOIN_ERRORS[found.reason]}
        </p>
        <CodeForm />
      </>
    );
  }

  const { sessionId, gameTitle } = found.session;
  const joined = await loadPlayerState(sessionId);
  if (joined) return <Phone {...joined} gameTitle={gameTitle} />;

  const rejoin = await findRejoinStatus(sessionId);
  return rejoin === "pending" ? (
    <PendingScreen gameTitle={gameTitle} />
  ) : (
    <JoinForm
      code={found.session.code}
      gameTitle={gameTitle}
      notice={rejoin === "denied" ? REJOIN_DENIED : undefined}
    />
  );
}

export default function JoinCodePage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <JoinScreen>
      <Suspense fallback={<p className="text-center text-text-soft">Finding your game…</p>}>
        <Join params={params} />
      </Suspense>
    </JoinScreen>
  );
}
