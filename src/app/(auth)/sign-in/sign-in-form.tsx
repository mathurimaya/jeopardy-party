"use client";

import { useActionState } from "react";
import type { SignInState } from "@/lib/auth/magic-link";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { signIn } from "./actions";

const initialState: SignInState = { status: "idle" };

/** "card" is the /sign-in page; "home" is the inline, card-less form on the home page. */
export function SignInForm({ variant = "card" }: { variant?: "card" | "home" }) {
  const home = variant === "home";
  const [state, formAction, pending] = useActionState(signIn, initialState);

  if (state.status === "sent") {
    return (
      <div role="status" className="space-y-3 rounded-[12px] bg-regal-navy p-6 text-left shadow-[inset_0_0_0_2px_var(--french-blue)]">
        <h2 className="font-display text-[1.75rem] font-normal tracking-[0.02em]">Check your email</h2>
        <p className="text-text-soft">
          If that address belongs to an approved host, a sign-in link is on its way. It works once
          and expires after an hour. Check your spam folder if it doesn&apos;t arrive in a few minutes.
        </p>
      </div>
    );
  }

  const submitLabel = pending ? "Sending…" : "Email me a sign-in link";
  const emailInput = (
    <input
      id="email"
      name="email"
      type="email"
      inputMode="email"
      autoComplete="email"
      autoCapitalize="none"
      spellCheck={false}
      required
      maxLength={320}
      aria-invalid={state.status === "invalid"}
      aria-describedby={state.status === "invalid" ? "email-error" : undefined}
      className={home ? `${inputClass} h-[50px] sm:flex-1` : inputClass}
      placeholder="you@example.com"
    />
  );
  const error = state.status === "invalid" && (
    <p id="email-error" role="alert" className="text-sm text-bright-amber">
      Enter a valid email address.
    </p>
  );

  if (home) {
    // Home page: field and button side by side from the sm breakpoint, stacked on a phone.
    return (
      <form action={formAction} className="flex w-full flex-col gap-1.5 text-left" noValidate>
        <p className="mb-2 text-center text-[1.0625rem] text-text-soft">
          <b className="font-medium text-foreground">Are you a host?</b> Sign in with your email.
        </p>
        <label htmlFor="email" className="block text-sm leading-tight text-text-soft">
          Email address
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          {emailInput}
          <Button type="submit" disabled={pending} className="h-[50px] whitespace-nowrap py-0">
            {submitLabel}
          </Button>
        </div>
        {error}
        <p className="mt-1 text-sm text-text-soft">We&apos;ll email you a link. No password needed.</p>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4 text-left" noValidate>
      <label htmlFor="email" className="block text-sm text-text-soft">
        Email address
      </label>
      {emailInput}
      {error}
      <Button type="submit" disabled={pending} className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
}
