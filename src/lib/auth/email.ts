/**
 * Email helpers shared by the allowlist check. Pure functions, safe anywhere.
 * Must match how the database stores emails (lower(btrim(email))) and its
 * format check in supabase/migrations/0002_approved_host_emails.sql.
 */

/** Trim surrounding whitespace and lowercase, e.g. " Jane@Example.com " -> "jane@example.com". */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const EMAIL_FORMAT = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * A light sanity check: something@something.tld, at most 320 characters.
 * The same rule as the approved_host_emails_email_format check in the database.
 */
export function isPlausibleEmail(email: string): boolean {
  return email.length <= 320 && EMAIL_FORMAT.test(email);
}
