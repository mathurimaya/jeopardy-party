/**
 * Text field look shared by the host forms (design-system.md, "Text fields"):
 * Regal Navy with a 2px French Blue inset outline, Bright Amber when focused.
 */
export const inputClass =
  "w-full rounded-[12px] bg-regal-navy px-4 py-3 text-[1.0625rem] text-foreground shadow-[inset_0_0_0_2px_var(--french-blue)] placeholder:text-text-soft/70 focus:shadow-[inset_0_0_0_3px_var(--bright-amber)] focus:outline-none [color-scheme:dark]";

/**
 * Phone text field (phone-states mockup): the same Regal Navy / French Blue
 * look as inputClass, sized for thumbs (24px text, 3px outline, 14px radius).
 * Text stays well above 16px so iOS does not zoom on focus.
 */
export const phoneInputClass =
  "w-full rounded-[14px] bg-regal-navy px-[18px] py-[14px] text-2xl leading-[1.2] text-foreground shadow-[inset_0_0_0_3px_var(--french-blue)] placeholder:text-text-soft/70 focus:shadow-[inset_0_0_0_3px_var(--bright-amber)] focus:outline-none [color-scheme:dark]";

/** The game code field: Anton SC, 48px, Golden Orange, centred, spaced out. */
export const phoneCodeInputClass =
  "w-full rounded-[14px] bg-regal-navy px-[18px] py-[14px] text-center font-display text-5xl leading-none tracking-[0.14em] text-golden-orange uppercase shadow-[inset_0_0_0_3px_var(--french-blue)] placeholder:text-text-soft/70 focus:shadow-[inset_0_0_0_3px_var(--bright-amber)] focus:outline-none [color-scheme:dark]";
