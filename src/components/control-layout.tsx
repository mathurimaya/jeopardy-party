import type { ReactNode } from "react";

/**
 * The host control layout (host-control.png): the clue and phase controls on
 * the left, the scores in a 400px column on the right. One column on narrow
 * screens. HOST ONLY, like everything it holds.
 */
export function ControlLayout({ main, aside }: { main: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid w-full gap-7 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0 space-y-5">{main}</div>
      {aside && <aside className="min-w-0 self-start">{aside}</aside>}
    </div>
  );
}
