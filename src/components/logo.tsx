import { APP_NAME } from "@/lib/brand";

/** Logo sizes. TV sizes scale with the screen width (96px and 72px at 1920 wide). */
const SIZES = {
  hero: "text-[clamp(3.75rem,8vw,8rem)]",
  "tv-lobby": "text-[clamp(2rem,5vw,6rem)]",
  "tv-board": "text-[clamp(1.5rem,3.75vw,4.5rem)]",
  "phone-bar": "text-[2.125rem]",
  "phone-join": "text-[4rem]",
  host: "text-[2.125rem]",
} as const;

export type LogoSize = keyof typeof SIZES;

/** The "Eureka!" wordmark: flat Bright Amber text in Luckiest Guy, with no outline or shadow. */
export function Logo({ size = "host", className = "" }: { size?: LogoSize; className?: string }) {
  return (
    <span
      data-logo={size}
      className={`font-logo leading-none font-normal whitespace-nowrap text-bright-amber ${SIZES[size]} ${className}`.trim()}
    >
      {APP_NAME}
    </span>
  );
}
