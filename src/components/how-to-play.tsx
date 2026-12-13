/** The rules in brief. No hooks, so the players' phones can show the same screen. */
const RULES = [
  "Take turns calling out a category and a value. The host opens the clue.",
  "Read the clue. When the host opens the buzzers, tap BUZZ on your phone.",
  "First buzz wins: say your answer out loud.",
  "Right answers add the clue's value. Wrong answers take it away, and others may buzz.",
  "Watch for a hidden Double Eureka! clue: you wager before you see it.",
  "Highest score at the end wins.",
];

const SIZES = {
  // Sized from the screen, for reading across a room.
  tv: {
    section: "max-w-[60vw] min-w-72 gap-[3vh]",
    title: "text-[clamp(2rem,5vw,6rem)]",
    list: "space-y-[1.5vh] text-[clamp(1.125rem,2.2vw,3rem)]",
  },
  phone: { section: "gap-4", title: "text-2xl", list: "space-y-2 text-base" },
};

export function HowToPlay({ size = "tv" }: { size?: keyof typeof SIZES }) {
  const styles = SIZES[size];
  return (
    <section className={`flex w-full flex-col items-center ${styles.section}`}>
      <h2 className={`${styles.title} font-bold uppercase`}>How to play</h2>
      <ol className={`list-decimal pl-[2em] text-left ${styles.list}`}>
        {RULES.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ol>
    </section>
  );
}
