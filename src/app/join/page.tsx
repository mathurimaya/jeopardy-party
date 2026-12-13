import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME, pageTitle } from "@/lib/brand";
import { CodeForm } from "./code-form";

export const metadata: Metadata = { title: pageTitle("Join a game") };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The TV's QR code points at /join?code=..., and so does the form below. */
async function FollowCode({ searchParams }: { searchParams: SearchParams }) {
  const { code } = await searchParams;
  const trimmed = typeof code === "string" ? code.trim().toUpperCase() : "";
  // The code is checked (and wrong ones counted) on the next page.
  if (trimmed) redirect(`/join/${encodeURIComponent(trimmed.slice(0, 12))}`);
  return <CodeForm />;
}

export default function JoinPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-6 text-center">
        <p className="text-3xl font-extrabold tracking-tight text-accent">{APP_NAME}</p>
        <h1 className="text-2xl font-bold">Join a game</h1>
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <FollowCode searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
