/** The rules in brief. No hooks, so the players' phones can show the same screen. */
const RULES = [
  "Take turns calling out a category and a value. The host opens the clue.",
  "Read the clue. When the host opens the buzzers, tap BUZZ on your phone.",
  "First buzz wins: say your answer out loud.",
  "Right answers add the clue's value. Wrong answers take it away, and others may buzz.",
  "Watch for a hidden Double Eureka! clue: you wager before you see it.",
  "Highest score at the end wins.",
];

export function HowToPlay() {
  return (
    <section className="flex w-full max-w-[60vw] min-w-72 flex-col items-center gap-[3vh]">
      <h2 className="text-[clamp(2rem,5vw,6rem)] font-bold uppercase">How to play</h2>
      <ol className="list-decimal space-y-[1.5vh] pl-[2em] text-left text-[clamp(1.125rem,2.2vw,3rem)]">
        {RULES.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ol>
    </section>
  );
}
