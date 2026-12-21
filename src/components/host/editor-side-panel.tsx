"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Marks a button that opens or swaps the panel, so clicking it is never "outside". */
export const PANEL_TRIGGER_ATTR = "data-panel-trigger";
/** Marks a layer that belongs to the panel but may sit outside its box. */
export const PANEL_OWNED_ATTR = "data-panel-owned";

const INTERACTIVE = "a,button,input,select,textarea,summary,[tabindex],[contenteditable='true']";

/** The parts of a DOM element that deciding "outside" needs, so it can be tested without a DOM. */
type PressTarget = { isConnected: boolean; closest(selector: string): unknown };

/**
 * What a press means to the open panel: "inside" or "ignore" leave it open;
 * "close" closes it, and `restoreFocus` is false when the press landed on
 * something else focusable, which keeps the focus it just took.
 */
export function classifyPress(
  target: PressTarget,
  panel: { contains(node: never): boolean } | null,
): { close: false } | { close: true; restoreFocus: boolean } {
  if (!target.isConnected) return { close: false };
  if (panel?.contains(target as never)) return { close: false };
  if (target.closest(`[${PANEL_TRIGGER_ATTR}],[${PANEL_OWNED_ATTR}]`)) return { close: false };
  return { close: true, restoreFocus: !target.closest(INTERACTIVE) };
}

/**
 * The board editor's one right-side panel (design-system.md, "Board editor: the
 * side panel"). The clue editor uses it now; the category panel (G10) takes the
 * same slot, so there is only ever one panel. The parent decides what is inside
 * and swaps the content while this stays open.
 *
 * It closes on Escape or a press outside it. A press on a trigger button
 * (PANEL_TRIGGER_ATTR) or inside a layer the panel owns (PANEL_OWNED_ATTR) is not
 * outside. `onClose(restoreFocus)` says whether focus should go back to what
 * opened the panel: not when the press landed on something else focusable.
 *
 * Wide screens: a ~380px column beside the board. Under 900px it covers the
 * board full width, so it carries its own Done button (see CluePanel).
 */
export function EditorSidePanel({
  label,
  onClose,
  children,
}: {
  /** The panel's accessible name. */
  label: string;
  onClose: (restoreFocus: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // Focus moves in on open, and again when the panel is swapped to another clue
  // or category. A field that autofocuses has already taken it.
  useEffect(() => {
    const panel = ref.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus();
  }, [label]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      closeRef.current(true);
    };
    // pointerdown, not click: a button inside can unmount before a click lands.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const press = classifyPress(target, ref.current);
      if (press.close) closeRef.current(press.restoreFocus);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  return (
    <aside
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      className="bg-blue-card w-[380px] shrink-0 space-y-4 rounded-card p-6 outline-none min-[901px]:sticky min-[901px]:top-4 max-[900px]:fixed max-[900px]:inset-0 max-[900px]:z-30 max-[900px]:w-auto max-[900px]:overflow-y-auto max-[900px]:rounded-none"
    >
      {children}
    </aside>
  );
}
