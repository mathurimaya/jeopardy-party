"use client";

import { useActionState } from "react";
import type { SignInState } from "@/lib/auth/magic-link";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { signIn } from "./actions";

const initialState: SignInState = { status: "idle" };

export function SignInForm() {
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

  return (
    <form action={formAction} className="space-y-4 text-left" noValidate>
      <label htmlFor="email" className="block text-sm text-text-soft">
        Email address
      </label>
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
        className={inputClass}
        placeholder="you@example.com"
      />
      {state.status === "invalid" && (
        <p id="email-error" role="alert" className="text-sm text-bright-amber">
          Enter a valid email address.
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
