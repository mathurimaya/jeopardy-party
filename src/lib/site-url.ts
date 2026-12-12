/**
 * The public address of this site, without a trailing slash, for links that
 * leave the browser (e.g. magic-link emails). Production sets
 * NEXT_PUBLIC_SITE_URL; Vercel previews fall back to their own URL; local
 * development falls back to localhost.
 */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, "")}`;
  return "http://localhost:3000";
}
