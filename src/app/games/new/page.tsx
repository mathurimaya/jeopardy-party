import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";
import { NewGameForm } from "./new-game-form";

export const metadata: Metadata = { title: pageTitle("New game") };

async function NewGameSection() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");
  // A fresh one-time id per form, so a double submit creates one game.
  return <NewGameForm requestId={crypto.randomUUID()} />;
}

export default function NewGamePage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="space-y-2">
        <Link href="/games" className="text-sm text-muted hover:text-accent">
          ← My Games
        </Link>
        <h1 className="text-3xl font-bold">New game</h1>
        <p className="text-muted">The board is filled in for you from the starter clues.</p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <NewGameSection />
      </Suspense>
    </main>
  );
}
