"use client";

import { useActionState } from "react";
import type { SignInState } from "@/lib/auth/magic-link";
import { signIn } from "./actions";

const initialState: SignInState = { status: "idle" };

export function SignInForm() {
  const [state, formAction, pending] = useActionState(signIn, initialState);

  if (state.status === "sent") {
    return (
      <div role="status" className="space-y-3 rounded-2xl border border-muted/30 p-6 text-left">
        <h2 className="text-xl font-semibold">Check your email</h2>
        <p className="text-muted">
          If that address belongs to an approved host, a sign-in link is on its way. It works once
          and expires after an hour. Check your spam folder if it doesn&apos;t arrive in a few minutes.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4 text-left" noValidate>
      <label htmlFor="email" className="block text-sm font-medium">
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
        className="w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 text-lg text-foreground placeholder:text-muted/70 focus:border-accent focus:outline-none"
        placeholder="you@example.com"
      />
      {state.status === "invalid" && (
        <p id="email-error" role="alert" className="text-sm text-accent">
          Enter a valid email address.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
