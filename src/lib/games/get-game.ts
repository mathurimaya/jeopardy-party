/** Date helpers for games. Reading games lives in queries.ts. */

/** True when an ISO date (YYYY-MM-DD) is before `today` (also YYYY-MM-DD). */
export function isPastDate(isoDate: string, today: string): boolean {
  return isoDate < today;
}
