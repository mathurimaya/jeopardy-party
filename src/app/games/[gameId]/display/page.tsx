import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { SoundGate } from "@/components/sound-gate";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { buildJoinUrl, qrSvg } from "@/lib/game/join-code";
import { findActiveSession } from "@/lib/game/launch-game";
import { createClient } from "@/lib/supabase/server";
import { DisplayScreen } from "./display-screen";

export const metadata: Metadata = { title: pageTitle("Display") };

// Shown on the TV. Read only the session's id and code and the game's name here:
// everything about play comes from the public view, never from the host view.
async function Session({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  const supabase = await createClient();
  let session: Awaited<ReturnType<typeof findActiveSession>>;
  let gameName = "";
  try {
    session = await findActiveSession(supabase, gameId);
    if (session) {
      const { data, error } = await supabase.from("games").select("name").eq("id", gameId).maybeSingle();
      if (error) throw new Error(`Could not load the game: ${error.message}`);
      gameName = data?.name ?? "";
    }
  } catch (error) {
    console.error("[display]", error instanceof Error ? error.message : error);
    return (
      <p role="alert" className="text-2xl text-accent">
        The display couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }
  // notFound() throws, so it stays outside the try/catch.
  if (!session) notFound();

  const url = buildJoinUrl(session.join_code);
  return (
    <DisplayScreen
      key={session.id}
      sessionId={session.id}
      gameName={gameName}
      join={{ url, code: session.join_code, qr: qrSvg(url) }}
    />
  );
}

export default function DisplayPage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="flex w-full flex-1 flex-col items-center justify-center gap-8 px-[3vw] py-[3vh] text-center">
      <Suspense fallback={<p className="text-2xl text-muted">Loading…</p>}>
        <Session params={props.params} />
      </Suspense>
      <SoundGate />
    </main>
  );
}
