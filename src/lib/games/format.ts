/**
 * Display helpers for games. Game dates are stored date-only ("2026-12-28"),
 * so they are formatted in UTC: the date shown is always the date stored,
 * whatever the viewer's time zone.
 */

function utcDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** "2026-12-28" -> "Dec 28, 2026" */
export function formatShortDate(isoDate: string): string {
  return utcDate(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2026-12-28" -> "Monday, December 28, 2026" */
export function formatLongDate(isoDate: string): string {
  return utcDate(isoDate).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** (2, true) -> "2 rounds + Final Round"; (1, false) -> "1 round" */
export function describeFormat(roundCount: number, finalRoundEnabled: boolean): string {
  const rounds = roundCount === 1 ? "1 round" : `${roundCount} rounds`;
  return finalRoundEnabled ? `${rounds} + Final Round` : rounds;
}

/** "$1,000"; a negative score is "-$400". */
export function formatValue(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-US")}`;
}
