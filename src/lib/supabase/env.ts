/**
 * Public Supabase settings. Safe for the browser: the publishable (anon) key
 * only allows what row-level security permits. Never read the secret
 * (service role) key here.
 *
 * Read lazily so the app still builds without a .env.local.
 */
export function getSupabasePublicEnv(): { url: string; anonKey: string } {
  // Referenced literally so Next.js inlines them into the browser bundle.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.example).",
    );
  }
  return { url, anonKey };
}
