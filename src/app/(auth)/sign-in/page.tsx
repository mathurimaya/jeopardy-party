import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME, pageTitle } from "@/lib/brand";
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
    <p role="alert" className="rounded-xl border border-accent/50 px-4 py-3 text-left text-sm text-accent">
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
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm space-y-6 text-center">
        <p className="text-3xl font-extrabold tracking-tight text-accent">{APP_NAME}</p>
        <h1 className="text-2xl font-bold">Host sign in</h1>
        <p className="text-muted">We&apos;ll email you a link. No password needed.</p>
        <Suspense fallback={null}>
          <LinkError searchParams={searchParams} />
        </Suspense>
        <SignInForm />
      </div>
    </main>
  );
}
