import { KEEP_TAB_OPEN_TIP } from "@/app/join/messages";

/** A quiet reminder for phones: Roboto Medium, soft text in a French Blue pill. */
export function KeepOpenTip() {
  return (
    <p
      data-keep-open-tip
      className="mx-auto w-fit max-w-full rounded-tile bg-french-blue px-4 py-2 text-center text-base leading-snug text-pretty text-text-soft"
    >
      {KEEP_TAB_OPEN_TIP}
    </p>
  );
}
