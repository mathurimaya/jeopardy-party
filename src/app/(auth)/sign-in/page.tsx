import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { pageTitle } from "@/lib/brand";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: pageTitle("Sign in") };

const ERROR_MESSAGES: Record<string, string> = {
  link: "That sign-in link has expired or was already used. Enter your email to get a new one.",
};

async function LinkError({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;
  if (!message) return null;
  return (
    <p role="alert" className="rounded-[12px] px-4 py-3 text-left text-sm text-bright-amber shadow-[inset_0_0_0_2px_var(--bright-amber)]">
      {message}
    </p>
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center gap-6 border-b-2 border-french-blue px-6 py-[18px] sm:px-10">
        <Logo size="host" />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-md space-y-6 rounded-card bg-blue-card p-8 text-center shadow-[inset_0_0_0_3px_var(--french-blue)]">
          <h1 className="font-display text-host-title font-normal tracking-[0.01em]">Host sign in</h1>
          <p className="text-text-soft">We&apos;ll email you a link. No password needed.</p>
          <Suspense fallback={null}>
            <LinkError searchParams={searchParams} />
          </Suspense>
          <SignInForm />
        </div>
      </main>
    </div>
  );
}
