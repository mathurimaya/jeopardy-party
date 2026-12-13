import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { loadHostView, type HostView } from "@/lib/game/host-view";
import { findActiveSession } from "@/lib/game/launch-game";
import { createClient } from "@/lib/supabase/server";
import { ControlPanel } from "./control-panel";

export const metadata: Metadata = { title: pageTitle("Control panel") };

// HOST ONLY: this route shows answers. Both reads are limited to the owner by row-level security.
async function Session({ params }: { params: Promise<{ gameId: string }> }) {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");

  const { gameId } = await params;
  const supabase = await createClient();
  let session: Awaited<ReturnType<typeof findActiveSession>>;
  let view: HostView | null;
  try {
    session = await findActiveSession(supabase, gameId);
    view = session ? await loadHostView(supabase, session.id) : null;
  } catch (error) {
    console.error("[control]", error instanceof Error ? error.message : error);
    return (
      <p role="alert" className="text-accent">
        The control panel couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }
  // notFound() throws, so it stays outside the try/catch.
  if (!session || !view) notFound();

  return (
    <>
      <p className="text-lg">
        Join code: <strong className="font-mono text-2xl tracking-widest">{session.join_code}</strong>
      </p>
      <a
        href={`/games/${gameId}/display`}
        target="_blank"
        rel="noopener"
        className="self-start rounded-xl bg-accent px-4 py-3 font-semibold text-background"
      >
        Open Display
      </a>
      <ControlPanel key={view.sessionId} initialView={view} />
    </>
  );
}

export default function ControlPage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <p className="sticky top-0 z-10 rounded-xl bg-accent px-4 py-2 text-center font-semibold text-background">
        Host screen: do not show on the TV
      </p>
      <Link href="/games" className="text-sm text-muted hover:text-accent">
        ← My Games
      </Link>
      <h1 className="text-3xl font-bold">Control panel</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Session params={props.params} />
      </Suspense>
    </main>
  );
}
