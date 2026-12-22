import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

/**
 * The phone screen frame from the phone-states mockup: a 390px-wide column on
 * Regal Navy with 20px side padding, a 20px gap and 32px at the bottom. The
 * body fills the page, so the screens inside can centre or pin their parts.
 */
export function PhoneFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <main
      data-phone-frame
      className={`mx-auto flex w-full max-w-[390px] flex-1 flex-col gap-5 px-5 pt-5 pb-8 ${className}`.trim()}
    >
      {children}
    </main>
  );
}

/** The top bar used on the in-game phone screens: small logo left, status right. */
export function PhoneTopBar({ children }: { children?: ReactNode }) {
  return (
    <header data-phone-top-bar className="flex items-center justify-between gap-3">
      <Logo size="phone-bar" className="shrink-0" />
      {children}
    </header>
  );
}
