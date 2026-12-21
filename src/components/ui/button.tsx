import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Shared Button and Pill (docs/design/design-system.md, "Shapes and parts").
 * Every shape is a fully rounded pill. Class strings are written out in full
 * so the Tailwind scanner finds them; never build a class name by joining.
 */

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";
export type ButtonSize = "sm" | "md" | "phone" | "tv";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full leading-none whitespace-nowrap cursor-pointer " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-bright-amber " +
  "disabled:opacity-40 disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:cursor-not-allowed";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-berry-lipstick text-white font-display font-normal tracking-[0.02em]",
  secondary:
    "bg-transparent text-foreground font-sans shadow-[inset_0_0_0_2px_var(--french-blue)]",
  tertiary: "bg-transparent text-text-soft font-sans",
  danger:
    "bg-transparent text-foreground font-display font-normal tracking-[0.02em] shadow-[inset_0_0_0_3px_var(--berry-lipstick)]",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "px-[18px] py-[10px] text-host-body",
  md: "px-[22px] py-[11px] text-[1.25rem]",
  phone: "min-h-14 px-6 py-4 text-phone-button",
  tv: "px-[1.875vw] py-[0.8333vw] text-tv-label",
};

/** Class string for a button look. Use it on next/link elements; Button uses it too. */
export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className = "",
): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`.trim();
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/** Defaults to type="button"; pass type="submit" explicitly for forms. */
export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

export type PillTone = "live" | "quiet";

const PILL_BASE =
  "inline-flex items-center gap-2 rounded-full leading-none whitespace-nowrap px-[18px] py-2 text-[1.25rem]";

const PILL_TONES: Record<PillTone, string> = {
  live: "bg-berry-lipstick text-white font-display font-normal tracking-[0.02em]",
  quiet: "bg-french-blue text-text-soft font-display font-normal tracking-[0.02em]",
};

const PILL_SIZES = {
  host: "",
  phone: "px-6 py-[10px] text-phone-pill",
  tv: "px-[1.5vw] py-[0.6vw] text-tv-label",
} as const;

export type PillSize = keyof typeof PILL_SIZES;

/** Class string for a status pill (live = Berry Lipstick, quiet = French Blue). */
export function pillClass(tone: PillTone = "live", size: PillSize = "host", className = ""): string {
  return `${PILL_BASE} ${PILL_TONES[tone]} ${PILL_SIZES[size]} ${className}`.trim();
}

/** Status pill with a leading dot in the label colour. */
export function Pill({
  tone = "live",
  size = "host",
  className = "",
  children,
}: {
  tone?: PillTone;
  size?: PillSize;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span data-pill={tone} className={pillClass(tone, size, className)}>
      <span aria-hidden="true" className="size-[0.55em] rounded-full bg-current" />
      {children}
    </span>
  );
}
