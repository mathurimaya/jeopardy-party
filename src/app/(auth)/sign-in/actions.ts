"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isApprovedHostEmail } from "@/lib/auth/allowlist";
import { requestMagicLink, type SignInState } from "@/lib/auth/magic-link";
import { getSiteUrl } from "@/lib/site-url";
import { isSessionCookieName } from "@/lib/supabase/cookies";
import { createClient } from "@/lib/supabase/server";

/** Sign-in form action: emails a magic link to approved hosts only. */
export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  return requestMagicLink(formData.get("email"), {
    isApproved: (email) => isApprovedHostEmail(email),
    sendLink: async (email) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          // The email template appends ?token_hash=...&type=email to this.
          emailRedirectTo: `${getSiteUrl()}/auth/callback`,
          // New approved hosts get an account; the database refuses anyone else.
          shouldCreateUser: true,
        },
      });
      if (error) throw new Error(error.message);
    },
  });
}

/**
 * Signs the host out on this device and returns to sign-in. Supabase clears
 * the session first; the session cookies are then deleted directly as well,
 * so signing out works even if Supabase can't be reached.
 */
export async function signOut(): Promise<void> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) console.error("[sign-out]", error.message);
  } catch (error) {
    console.error("[sign-out]", error instanceof Error ? error.message : error);
  }
  const cookieStore = await cookies();
  for (const { name } of cookieStore.getAll()) {
    if (isSessionCookieName(name)) cookieStore.delete(name);
  }
  redirect("/sign-in");
}
