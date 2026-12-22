import { Logo } from "@/components/logo";

/** The rules in brief. No hooks, so the players' phones can show the same screen. */
const RULES_BEFORE_FINAL = [
  "Take turns calling out a category and a value. The host opens the clue.",
  "When the buzzers open, tap BUZZ on your phone. First buzz wins: say your answer out loud.",
  "Right answers add the clue's value. Wrong answers take it away, and others may buzz.",
  "Watch for a hidden Double Eureka! clue: you wager before you see it.",
];

/** Only shown when the game has a Final Round. */
const FINAL_ROUND_RULE =
  "Final Round: players above $0 wager, then type an answer. Right adds your wager, wrong takes it away.";

const LAST_RULE = "Highest score at the end wins.";

/** The rules for a game, with or without its Final Round. */
export function howToPlayRules(finalRound: boolean): string[] {
  return [...RULES_BEFORE_FINAL, ...(finalRound ? [FINAL_ROUND_RULE] : []), LAST_RULE];
}

// TV sizes are the mockup's 1920x1080 pixels, scaled from the screen width.
const SIZES = {
  tv: {
    section: "w-full max-w-[64.58vw] gap-[5.2vw]",
    panel: "rounded-card-tv px-[4.17vw] pt-[4.58vw] pb-[2.92vw]",
    title: "px-[2.08vw] py-[0.94vw] text-tv-heading",
    list: "gap-[1.35vw]",
    item: "gap-[1.46vw] text-tv-body leading-[1.3]",
    number: "h-[3.33vw] w-[3.33vw] text-[1.98vw]",
  },
  phone: {
    section: "mt-7 w-full gap-4",
    panel: "rounded-card px-5 pt-9 pb-5",
    title: "px-6 py-2 text-3xl",
    list: "gap-3",
    item: "gap-3 text-base leading-[1.3]",
    number: "h-10 w-10 text-xl",
  },
};

export function HowToPlay({
  size = "tv",
  finalRound = true,
}: {
  size?: keyof typeof SIZES;
  /** False hides the Final Round rule (the game has none). */
  finalRound?: boolean;
}) {
  const styles = SIZES[size];
  return (
    <section className={`flex flex-col items-center ${styles.section}`}>
      {size === "tv" && <Logo size="tv-board" />}
      <div className={`relative w-full bg-blue-card ${styles.panel}`}>
        <h2
          className={`absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-tile bg-cayenne-red font-display leading-none font-normal tracking-[0.02em] whitespace-nowrap text-white ${styles.title}`}
        >
          How to play
        </h2>
        <ol className={`grid list-none text-left ${styles.list}`}>
          {howToPlayRules(finalRound).map((rule, index) => (
            <li key={rule} className={`grid grid-cols-[auto_1fr] items-center ${styles.item}`}>
              <span
                aria-hidden="true"
                className={`grid place-items-center rounded-full bg-regal-navy font-display leading-none font-normal text-golden-orange shadow-[inset_0_0_0_3px_var(--color-french-blue)] ${styles.number}`}
              >
                {index + 1}
              </span>
              <span className="text-pretty">{rule}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
