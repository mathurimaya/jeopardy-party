import { RETENTION_NOTE } from "@/app/join/messages";

/** Plain secondary text under the join form (no card): Roboto Medium, 16px. */
export function RetentionNote() {
  return (
    <p data-retention-note className="text-center text-base leading-snug font-medium text-pretty text-text-soft">
      {RETENTION_NOTE}
    </p>
  );
}
