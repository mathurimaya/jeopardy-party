"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { formatValue } from "@/lib/games/format";

export type BuzzerState = "closed" | "open" | "won" | "double";

// Long clues get smaller type so 500 characters still fit a 16:9 screen.
const textSize = (length: number) => {
  if (length <= 120) return "text-[min(5vw,9vh)]";
  if (length <= 250) return "text-[min(3.8vw,6.6vh)]";
  return "text-[min(2.8vw,4.8vh)]";
};

const BANNER = "rounded-2xl border-[0.4vw] px-[3vw] py-[1.5vh] font-bold uppercase";

function BuzzerBanner({ buzzers, winner }: { buzzers: BuzzerState; winner: string | null }) {
  if (buzzers === "won") {
    return (
      <p
        // A long name gets smaller type, to leave the clue its room.
        className={`${BANNER} ${(winner?.length ?? 0) > 16 ? "text-[min(3.5vw,6vh)]" : "text-[min(6vw,11vh)]"} max-w-full border-foreground bg-accent leading-tight text-background [overflow-wrap:anywhere]`}
      >
        {winner ? `${winner} buzzed in!` : "Buzzed in!"}
      </p>
    );
  }
  if (buzzers === "open") {
    return (
      <p className={`${BANNER} flex items-center gap-[1.5vw] border-emerald-300 bg-emerald-300 text-[min(3.5vw,6vh)] text-background`}>
        <span aria-hidden="true" className="h-[0.7em] w-[0.7em] rounded-full bg-background motion-safe:animate-pulse" />
        Buzzers open
      </p>
    );
  }
  return (
    <p className={`${BANNER} border-dashed border-muted/50 text-[min(2.5vw,4.5vh)] text-muted`}>
      {buzzers === "double" ? "Double Eureka!" : "Buzzers closed"}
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
      className="fixed inset-0 z-40 border-[0.6vw] border-accent bg-background motion-safe:animate-clue-zoom motion-reduce:animate-clue-fade"
    >
      <div className="flex h-full flex-col items-center justify-center gap-[4vh] px-[4vw] text-center motion-safe:animate-clue-content">
        <p className="text-[min(10vw,18vh)] leading-tight font-bold text-accent uppercase">Double Eureka!</p>
        <p className="text-[min(3vw,5vh)] font-bold text-muted uppercase">Waiting for the wager</p>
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
  media,
}: {
  clueId: string;
  category: string;
  value: number;
  text: string;
  buzzers: BuzzerState;
  winner: string | null;
  animate: boolean;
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
      className={`fixed inset-0 z-40 border-[0.6vw] border-accent bg-background ${
        animate ? "motion-safe:animate-clue-zoom motion-reduce:animate-clue-fade" : ""
      }`}
    >
      <div
        className={`flex h-full flex-col items-center justify-between gap-[2vh] px-[4vw] py-[3vh] text-center ${
          animate ? "motion-safe:animate-clue-content" : ""
        }`}
      >
        <h2 className="text-[min(2.5vw,4.5vh)] font-bold text-muted uppercase [overflow-wrap:anywhere]">
          {`${category} · ${formatValue(value)}`}
        </h2>
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-[2vh]">
          {media}
          <p className={`${textSize(text.length)} max-w-full leading-tight font-bold [overflow-wrap:anywhere]`}>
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
