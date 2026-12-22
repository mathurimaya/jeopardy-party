"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export type BuzzerState = "closed" | "open" | "won" | "double";

// Long clues get smaller type so 500 characters still fit a 16:9 screen.
// A short clue is the mockup's 88px (at 1920 wide), capped to a readable measure.
const textSize = (length: number) => {
  if (length <= 120) return "text-tv-clue leading-[1.12] max-w-[22ch]";
  if (length <= 250) return "text-[min(3.8vw,6.6vh)] leading-tight max-w-full";
  return "text-[min(2.8vw,4.8vh)] leading-tight max-w-full";
};

// Every banner is a pill in the display font (Anton SC has one weight, so no bold).
const PILL = "inline-flex max-w-full items-center gap-[1.04vw] rounded-full px-[2.5vw] py-[0.94vw] font-display font-normal leading-none";
const DOT = "h-[1.35vw] w-[1.35vw] shrink-0 rounded-full";

function BuzzerBanner({ buzzers, winner }: { buzzers: BuzzerState; winner: string | null }) {
  if (buzzers === "won") {
    return (
      <p
        // A long name gets smaller type, to leave the clue its room.
        className={`${PILL} ${(winner?.length ?? 0) > 16 ? "text-[min(1.8vw,3.3vh)]" : "text-tv-label"} bg-berry-lipstick text-white [overflow-wrap:anywhere]`}
      >
        <span aria-hidden="true" className={`${DOT} bg-white`} />
        {winner ? `${winner} buzzed in!` : "Buzzed in!"}
      </p>
    );
  }
  if (buzzers === "open") {
    return (
      <p className={`${PILL} text-tv-label bg-berry-lipstick text-white`}>
        <span aria-hidden="true" className={`${DOT} bg-white motion-safe:animate-pulse`} />
        Buzzers open
      </p>
    );
  }
  if (buzzers === "double") {
    return (
      <p className={`${PILL} text-tv-label bg-celebration text-white`}>
        <span aria-hidden="true" className={`${DOT} bg-white`} />
        Double Eureka!
      </p>
    );
  }
  // Closed: a quiet pill.
  return (
    <p className={`${PILL} text-tv-label bg-french-blue text-text-soft`}>
      <span aria-hidden="true" className={`${DOT} bg-text-soft`} />
      Buzzers closed
    </p>
  );
}

/**
 * The TV while a Double Eureka! wager is being made. It is given nothing about
 * the clue, so there is nothing to give away.
 */
export function DoubleEurekaSplash() {
  return (
    <div
      role="status"
      className="fixed inset-0 z-40 bg-regal-navy p-[1.667vw] motion-safe:animate-clue-zoom motion-reduce:animate-clue-fade"
    >
      <div className="flex h-full flex-col items-center justify-center gap-[2.08vw] rounded-card-tv bg-celebration px-[6.25vw] text-center motion-safe:animate-clue-content">
        <p className="font-display text-[min(10.4167vw,19vh)] leading-none font-normal text-bright-amber [text-shadow:0_0.42vw_0_rgb(0_0_0/0.25)]">
          Double Eureka!
        </p>
        <p className="text-[2.2917vw] leading-[1.3] text-white">Waiting for the wager</p>
      </div>
    </div>
  );
}

/**
 * The clue filling the TV, over the board. It takes only what the room may see:
 * there is no answer prop. `animate` flips and zooms it out of its board cell
 * (a fade with reduced motion); without it the clue is simply there.
 */
export function ClueReveal({
  clueId,
  category,
  value,
  text,
  buzzers,
  winner,
  animate,
  imageUrl,
  media,
}: {
  clueId: string;
  category: string;
  value: number;
  text: string;
  buzzers: BuzzerState;
  winner: string | null;
  animate: boolean;
  /** A short-lived signed link to the clue picture, shown above the text. */
  imageUrl?: string;
  /** For image and video clues, not built yet. */
  media?: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);

  // Point the zoom at the clue's cell before the first paint. Without a cell it
  // grows from the middle of the screen.
  useLayoutEffect(() => {
    const element = card.current;
    const cell = document.querySelector(`[data-clue-id="${CSS.escape(clueId)}"]`);
    if (!animate || !element || !cell) return;
    const from = cell.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    element.style.setProperty("--from-x", `${from.left + from.width / 2 - width / 2}px`);
    element.style.setProperty("--from-y", `${from.top + from.height / 2 - height / 2}px`);
    element.style.setProperty("--from-scale-x", String(from.width / width));
    element.style.setProperty("--from-scale-y", String(from.height / height));
  }, [animate, clueId]);

  return (
    <div
      ref={card}
      className={`fixed inset-0 z-40 bg-regal-navy p-[1.667vw] ${
        animate ? "motion-safe:animate-clue-zoom motion-reduce:animate-clue-fade" : ""
      }`}
    >
      <div
        className={`flex h-full flex-col items-center justify-between gap-[2vh] rounded-card-tv bg-blue-card px-[6.25vw] pt-[2.92vw] pb-[3.33vw] text-center ${
          animate ? "motion-safe:animate-clue-content" : ""
        }`}
      >
        <h2 className="flex max-w-full items-center gap-[1.04vw] font-display font-normal">
          <span className="rounded-tile bg-cayenne-red px-[1.46vw] py-[0.73vw] text-[min(2.0833vw,3.7vh)] leading-none tracking-[0.02em] text-white [overflow-wrap:anywhere]">
            {category}
          </span>
          <span className="text-tv-heading leading-none text-golden-orange number-shadow">{value}</span>
        </h2>
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-[2vh]">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, shown as is
            <img
              src={imageUrl}
              alt=""
              data-testid="clue-image"
              className="min-h-0 max-w-full flex-1 rounded-[14px] object-contain"
            />
          ) : null}
          {media}
          <p className={`${textSize(text.length)} font-display font-normal tracking-[0.01em] [overflow-wrap:anywhere]`}>
            {text}
          </p>
        </div>
        <div role="status" className="flex max-w-full justify-center">
          <BuzzerBanner buzzers={buzzers} winner={winner} />
        </div>
      </div>
    </div>
  );
}
