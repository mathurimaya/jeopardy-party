import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { HostTopBar } from "@/components/host/host-top-bar";
import { buttonClass } from "@/components/ui/button";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { loadHostView, type HostView } from "@/lib/game/host-view";
import { joinInfo } from "@/lib/game/join-code";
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
      <p role="alert" className="text-bright-amber">
        The control panel couldn&apos;t be loaded. Please refresh the page.
      </p>
    );
  }
  // notFound() throws, so it stays outside the try/catch.
  if (!session || !view) notFound();

  return (
    <>
      <HostTopBar
        crumb={<Link href="/games">← My Games</Link>}
        right={
          <>
            <p>
              Join code:{" "}
              <strong className="font-display text-host-value font-normal tracking-[0.1em] text-golden-orange">
                {session.join_code}
              </strong>
            </p>
            <a href={`/games/${gameId}/display`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
              Open Display
            </a>
          </>
        }
      />
      <div className="flex w-full flex-1 flex-col gap-5 px-4 py-6 sm:px-10">
        <h1 className="sr-only">Control panel</h1>
        <ControlPanel key={view.sessionId} initialView={view} join={joinInfo(session.join_code)} />
      </div>
    </>
  );
}

export default function ControlPage(props: { params: Promise<{ gameId: string }> }) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <p className="sticky top-0 z-10 bg-bright-amber px-4 py-2 text-center font-semibold text-regal-navy">
        Host screen: do not show on the TV
      </p>
      <Suspense
        fallback={
          <>
            <HostTopBar crumb="Control panel" />
            <p className="px-6 py-11 text-center text-text-soft">Loading…</p>
          </>
        }
      >
        <Session params={props.params} />
      </Suspense>
    </main>
  );
}
