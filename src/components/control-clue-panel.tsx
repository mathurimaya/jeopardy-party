import { formatValue } from "@/lib/games/format";
import type { Controls, DoubleEurekaStep } from "@/lib/game/control";
import { MIN_DOUBLE_EUREKA_WAGER } from "@/lib/game/rules";

/** HOST ONLY: shows the answer. Never use it on the TV or a player screen. */
export function ControlCluePanel({
  category,
  value,
  clueText,
  answer,
  doubleEureka,
  players,
  buzzWinner,
  buzzersOpen,
  controls,
  pending,
  onOpen,
  onClose,
  onPick,
  onJudge,
  onSkip,
}: {
  category: string;
  value: number;
  clueText: string;
  answer: string;
  /** Set for a Double Eureka! clue: no buzzers, one player answers. */
  doubleEureka: DoubleEurekaStep | null;
  /** The players still in the game, to choose the picker from. */
  players: readonly { id: string; name: string; score: number }[];
  buzzWinner: string | null;
  buzzersOpen: boolean;
  controls: Controls;
  pending: boolean;
  onOpen: () => void;
  onClose: () => void;
  onPick: (playerId: string) => void;
  onJudge: (correct: boolean) => void;
  onSkip: () => void;
}) {
  const button = "rounded-xl px-4 py-3 font-semibold disabled:opacity-40";
  const primary = `${button} bg-accent text-background`;
  const secondary = `${button} border border-muted/40`;
  const picker = players.find((player) => player.id === doubleEureka?.pickerId);
  const locked = doubleEureka !== null && doubleEureka.wager !== null;

  return (
    <section aria-label="Current clue" className="space-y-4 rounded-2xl border border-muted/30 bg-white/5 p-4">
      <h2 className="text-lg font-semibold break-words text-accent">
        {category} · {formatValue(value)}
        {doubleEureka && " · Double Eureka!"}
      </h2>
      <p className="text-xl break-words">{clueText}</p>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="min-w-0 text-2xl break-words">
          <span className="text-muted">Answer: </span>
          <strong>{answer}</strong>
        </p>
        {!doubleEureka && (
          <p role="status" className="min-w-0 text-xl font-semibold break-words">
            {buzzWinner ? `Buzzed: ${buzzWinner}` : buzzersOpen ? "Buzzers open" : "Buzzers closed"}
          </p>
        )}
      </div>

      {doubleEureka && !locked && (
        <fieldset className="space-y-2">
          <legend className="font-semibold">Who picked this clue?</legend>
          {players.length === 0 && <p className="text-muted">Nobody has joined. Skip this clue.</p>}
          <div className="flex flex-wrap gap-2">
            {players.map((player) => (
              <button
                key={player.id}
                type="button"
                aria-pressed={player.id === doubleEureka.pickerId}
                className={`${player.id === doubleEureka.pickerId ? primary : secondary} max-w-full break-words`}
                disabled={pending}
                onClick={() => onPick(player.id)}
              >
                {player.name} ({formatValue(player.score)})
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {doubleEureka && picker && (
        <div role="status" className="space-y-1 text-xl font-semibold break-words">
          {doubleEureka.wager !== null ? (
            <p>
              {picker.name} wagered {formatValue(doubleEureka.wager)}
            </p>
          ) : (
            doubleEureka.maxWager !== null && (
              <p>
                Waiting for wager from {picker.name}: {formatValue(MIN_DOUBLE_EUREKA_WAGER)} to{" "}
                {formatValue(doubleEureka.maxWager)}
              </p>
            )
          )}
          {doubleEureka.wager === null && doubleEureka.rejected && (
            <p className="text-accent">That wager was not allowed. Ask {picker.name} to send it again.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!doubleEureka && (
          <>
            <button type="button" className={primary} disabled={pending || !controls.openBuzzers} onClick={onOpen}>
              Open buzzers
            </button>
            <button type="button" className={secondary} disabled={pending || !controls.closeBuzzers} onClick={onClose}>
              Close buzzers
            </button>
          </>
        )}
        {(!doubleEureka || locked) && (
          <>
            <button type="button" className={primary} disabled={pending || !controls.judge} onClick={() => onJudge(true)}>
              Correct
            </button>
            <button type="button" className={secondary} disabled={pending || !controls.judge} onClick={() => onJudge(false)}>
              Incorrect
            </button>
          </>
        )}
        <button type="button" className={`${secondary} ml-auto`} disabled={pending || !controls.skip} onClick={onSkip}>
          Skip clue
        </button>
      </div>
    </section>
  );
}
