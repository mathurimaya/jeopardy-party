import { isPlausibleEmail, normalizeEmail } from "./email";

/** What the sign-in form shows. "sent" is used for every real attempt, approved or not. */
export type SignInState = { status: "idle" } | { status: "sent" } | { status: "invalid" };

export type MagicLinkDeps = {
  isApproved: (email: string) => Promise<boolean>;
  /** Asks Supabase to email a sign-in link. Throws on failure. */
  sendLink: (email: string) => Promise<void>;
  /** Every attempt takes at least this long, so timing doesn't reveal approval. */
  minDurationMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export const MIN_SIGN_IN_DURATION_MS = 1500;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Handles a sign-in request. Only approved emails get a link, but the answer
 * is the same "sent" whether or not the email is approved, whether sending
 * worked, and (roughly) how long it took — so the form can't be used to find
 * out who the hosts are. Only an obviously malformed address gets "invalid".
 */
export async function requestMagicLink(rawEmail: unknown, deps: MagicLinkDeps): Promise<SignInState> {
  if (typeof rawEmail !== "string") return { status: "invalid" };
  const email = normalizeEmail(rawEmail);
  if (!isPlausibleEmail(email)) return { status: "invalid" };

  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const started = now();

  try {
    if (await deps.isApproved(email)) {
      await deps.sendLink(email);
    }
  } catch (error) {
    // Logged for us; never shown, because an error only happens for approved emails.
    console.error("[sign-in] could not send magic link:", error instanceof Error ? error.message : error);
  }

  const remaining = (deps.minDurationMs ?? MIN_SIGN_IN_DURATION_MS) - (now() - started);
  if (remaining > 0) await sleep(remaining);
  return { status: "sent" };
}
