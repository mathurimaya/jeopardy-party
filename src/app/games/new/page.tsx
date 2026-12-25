import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { HostTopBar } from "@/components/host/host-top-bar";
import { NewGameView } from "@/components/host/new-game-view";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";

export const metadata: Metadata = { title: pageTitle("New game") };

// Writing a board with the AI, started from this page, makes up to three slow requests.
export const maxDuration = 300;

async function NewGameSection() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");
  // A fresh one-time id per form, so a double submit creates one game.
  return <NewGameView email={host.email ?? null} requestId={crypto.randomUUID()} signOutAction={signOut} />;
}

export default function NewGamePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 flex-col">
          <HostTopBar />
          <p className="px-6 py-11 text-center text-text-soft">Loading…</p>
        </div>
      }
    >
      <NewGameSection />
    </Suspense>
  );
}
