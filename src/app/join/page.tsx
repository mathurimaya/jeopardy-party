import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { pageTitle } from "@/lib/brand";
import { CodeForm } from "./code-form";
import { JoinScreen } from "./join-screen";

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
    <JoinScreen>
      <h1 className="sr-only">Join a game</h1>
      <Suspense fallback={<p className="text-center text-text-soft">Loading…</p>}>
        <FollowCode searchParams={searchParams} />
      </Suspense>
    </JoinScreen>
  );
}
