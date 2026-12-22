"use client";

import { useEffect, useRef } from "react";
import { startCountdownMusic } from "@/lib/final-music-file";
import { secondsLeft, useServerNow } from "@/lib/game/countdown";
import type { Phase } from "@/lib/game/engine";
import type { PublicReveal } from "@/lib/game/projection";
import { FINAL_ANSWER_SECONDS } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import { pillClass } from "@/components/ui/button";
import { getSoundContext, onSoundUnlocked } from "@/lib/sound";

// Anton SC has one weight, so the display font never gets font-bold.
const HEADING = "font-display text-tv-heading leading-tight font-normal tracking-[0.02em]";
// Every banner is a pill (live = Berry Lipstick, quiet = French Blue), as on the clue card.
const BANNER = "max-w-full [overflow-wrap:anywhere]";
const live = pillClass("live", "tv", BANNER);
const quiet = pillClass("quiet", "tv", BANNER);
const celebrate = pillClass("live", "tv", `${BANNER} bg-celebration`);

// A long clue gets smaller type, so the countdown under it stays on the screen.
const clueSize = (length: number) => {
  if (length <= 120) return "text-[min(3.8vw,6.6vh)]";
  if (length <= 250) return "text-[min(3.2vw,5.5vh)]";
  return "text-[min(2.3vw,4vh)]";
};

/** Plays the countdown music while mounted, once sound has been enabled. */
function useCountdownMusic(deadline: number, serverNow: number) {
  // Kept from the first view, so a later one doesn't restart the tune.
  const loadedAt = useRef(serverNow);

  useEffect(() => {
    const offset = loadedAt.current - Date.now();
    let stop: (() => void) | null = null;
    const start = () => {
      const context = getSoundContext();
      const remaining = (deadline - (Date.now() + offset)) / 1000;
      if (!context || remaining <= 0) return;
      stop?.();
      stop = startCountdownMusic(context, Math.min(FINAL_ANSWER_SECONDS, remaining));
    };
    start();
    // After a reload the music waits for the "Enable sound" click.
    const unsubscribe = onSoundUnlocked(start);
    return () => {
      unsubscribe();
      stop?.();
    };
  }, [deadline]);
}

function Countdown({ deadline, serverNow }: { deadline: number; serverNow: number }) {
  const left = secondsLeft(deadline, useServerNow(serverNow));
  useCountdownMusic(deadline, serverNow);

  return (
    <div className="flex w-full max-w-[80vw] flex-col items-center gap-[2vh]">
      <p role="timer" className="font-display text-[min(8vw,14vh)] leading-none font-normal text-golden-orange number-shadow">
        {left}
      </p>
      <div aria-hidden="true" className="h-[2vh] w-full overflow-hidden rounded-full bg-regal-navy shadow-[inset_0_0_0_3px_var(--color-french-blue)]">
        <div
          className="h-full rounded-full bg-golden-orange transition-[width] duration-300 ease-linear motion-reduce:transition-none"
          style={{ width: `${(left / FINAL_ANSWER_SECONDS) * 100}%` }}
        />
      </div>
      {left === 0 && <p className={live}>Time&apos;s up</p>}
    </div>
  );
}

/** One player's answer, then their wager, and the result once judged. */
function Reveal({ name, answer, wager, score, result }: PublicReveal) {
  return (
    <section
      aria-label="Reveal"
      className="flex w-full max-w-[85vw] flex-col items-center gap-[2vh] rounded-card-tv bg-blue-card px-[3vw] py-[3vh] font-display font-normal tracking-[0.01em]"
    >
      <h3 className="max-w-full text-[min(3.5vw,6vh)] leading-tight font-normal text-text-soft [overflow-wrap:anywhere]">{name}</h3>
      <p
        className={`max-w-full leading-tight font-normal [overflow-wrap:anywhere] motion-safe:animate-clue-fade ${clueSize(answer.length)} ${answer ? "" : "text-muted"}`}
      >
        {answer || "No answer"}
      </p>
      <p className="number-shadow text-[min(3.2vw,5.5vh)] leading-none font-normal text-golden-orange motion-safe:animate-late-fade">
        Wager: {formatValue(wager)}
      </p>
      {result && (
        <p className={result === "correct" ? celebrate : quiet}>
          {result === "correct" ? `Right +${formatValue(wager)}` : `Wrong -${formatValue(wager)}`}
        </p>
      )}
      <p className="number-shadow text-[min(2.6vw,4.5vh)] leading-none font-normal">Score: {formatValue(score)}</p>
    </section>
  );
}

/** The TV during the Final Round. It is given only the answer and wager being revealed. */
export function FinalRoundDisplay({
  phase,
  category,
  clue,
  deadline,
  serverNow,
  reveal,
}: {
  phase: Phase;
  category: string;
  clue?: string;
  deadline?: number;
  serverNow?: number;
  reveal?: PublicReveal;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-[4vh]">
      <h1 className="rounded-tile bg-cayenne-red px-[2.08vw] py-[0.94vw] text-tv-heading leading-none font-normal tracking-[0.02em] text-white">
        Final Round
      </h1>
      <h2
        className={`${HEADING} max-w-[90vw] rounded-card-tv bg-blue-card px-[3vw] py-[2.2vh] text-center [overflow-wrap:anywhere]`}
      >
        {category}
      </h2>
      {phase === "final_wagers" && <p className={live}>Make your wager</p>}
      {phase === "final_wagers_locked" && <p className={quiet}>Wagers locked</p>}
      {/* Smaller under a reveal, so both fit on the screen. */}
      {clue && (
        <p
          className={`max-w-[90vw] ${reveal ? "text-[min(1.8vw,3vh)] text-text-soft" : clueSize(clue.length)} font-display leading-tight font-normal tracking-[0.01em] [overflow-wrap:anywhere]`}
        >
          {clue}
        </p>
      )}
      {phase === "final_clue" && deadline !== undefined && serverNow !== undefined && (
        <Countdown key={deadline} deadline={deadline} serverNow={serverNow} />
      )}
      {reveal && <Reveal key={reveal.playerId} {...reveal} />}
      {!reveal && (phase === "final_answers_locked" || phase === "final_reveal") && (
        <p className={quiet}>Answers locked</p>
      )}
    </div>
  );
}
