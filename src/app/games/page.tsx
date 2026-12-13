import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/sign-in/actions";
import { getSignedInHost } from "@/lib/auth/session";
import { pageTitle } from "@/lib/brand";

export const metadata: Metadata = { title: pageTitle("My Games") };

async function HostHeader() {
  const host = await getSignedInHost();
  if (!host) redirect("/sign-in");
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold">My Games</h1>
      <div className="flex items-center gap-3 text-sm text-muted">
        {host.email && <span>{host.email}</span>}
        <form action={signOut}>
          <button type="submit" className="rounded-full border border-muted/40 px-4 py-1.5 hover:border-accent">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

export default function MyGamesPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <HostHeader />
        <Link
          href="/games/new"
          className="self-start rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background"
        >
          New game
        </Link>
        <p className="text-muted">Your games will appear here.</p>
      </Suspense>
    </main>
  );
}
