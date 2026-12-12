import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlausibleEmail, normalizeEmail } from "./email";

/** Looks up an already-normalized email in approved_host_emails. */
export type ApprovedEmailLookup = (normalizedEmail: string) => Promise<boolean>;

const lookupInSupabase: ApprovedEmailLookup = async (normalizedEmail) => {
  const { data, error } = await createAdminClient()
    .from("approved_host_emails")
    .select("email")
    .eq("email", normalizedEmail)
    .maybeSingle();
  if (error) throw new Error(`Allowlist lookup failed: ${error.message}`);
  return data !== null;
};

/**
 * The single place that decides whether an email may have a host account
 * (invite-only for the MVP). Call it before sending a magic link.
 *
 * Case and surrounding spaces don't matter. Returns false for anything that
 * isn't a plausible email, and also if the lookup fails (fails closed), so
 * callers should show the same neutral message either way.
 *
 * The database enforces the same rule on account creation, so this check is
 * a courtesy (no pointless emails), not the security boundary.
 */
export async function isApprovedHostEmail(
  email: string,
  lookup: ApprovedEmailLookup = lookupInSupabase,
): Promise<boolean> {
  if (typeof email !== "string") return false;
  const normalized = normalizeEmail(email);
  if (!isPlausibleEmail(normalized)) return false;
  try {
    return await lookup(normalized);
  } catch (error) {
    console.error("[allowlist]", error instanceof Error ? error.message : error);
    return false;
  }
}
