import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { PhoneFrame } from "@/components/player/phone-frame";

/**
 * The body of the join states: the 64px logo near the top, then the form
 * centred in the space left over (phone-states mockup). In-game screens do not
 * use it: they have their own top bar.
 */
export function JoinBody({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="mt-12 text-center">
        <Logo size="phone-join" />
      </div>
      <div className="flex flex-1 flex-col justify-center gap-5">{children}</div>
    </>
  );
}

/** The frame plus the join body. */
export function JoinScreen({ children }: { children: ReactNode }) {
  return (
    <PhoneFrame>
      <JoinBody>{children}</JoinBody>
    </PhoneFrame>
  );
}

/** Error and notice text on the join screens (no mockup: Bright Amber on navy). */
export const JOIN_ALERT_CLASS =
  "rounded-[14px] px-[18px] py-[14px] text-center text-lg text-bright-amber shadow-[inset_0_0_0_2px_var(--bright-amber)]";
