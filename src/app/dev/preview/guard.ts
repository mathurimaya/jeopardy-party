import { notFound } from "next/navigation";

/** The preview harness exists only under `next dev`. Call first in every page. */
export function devOnly(): void {
  if (process.env.NODE_ENV !== "development") notFound();
}
