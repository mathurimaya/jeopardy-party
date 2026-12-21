import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

/**
 * The host top bar (host-my-games.png): logo, an optional crumb on the left,
 * and the signed-in email with Sign out on the right. Passing `email` shows
 * the right side; `signOutAction` is the server action for the Sign out form.
 */
export function HostTopBar({
  crumb,
  right,
  email,
  signOutAction,
}: {
  crumb?: ReactNode;
  /** Right-hand content in place of the email and Sign out (e.g. the join code). */
  right?: ReactNode;
  email?: string | null;
  signOutAction?: () => Promise<void>;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b-2 border-french-blue px-6 py-[18px] sm:px-10">
      <Logo size="host" />
      {crumb && <div className="text-[1.0625rem] text-text-soft">{crumb}</div>}
      {right && <div className="ml-auto flex items-center gap-3.5 text-[0.9375rem] text-text-soft">{right}</div>}
      {!right && email !== undefined && (
        <div className="ml-auto flex items-center gap-3.5 text-[0.9375rem] text-text-soft">
          {email && <span className="break-all">{email}</span>}
          <form action={signOutAction}>
            <Button type="submit" variant="secondary" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      )}
    </header>
  );
}
