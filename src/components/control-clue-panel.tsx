import { formatValue } from "@/lib/games/format";
import { Button, Pill } from "@/components/ui/button";
import type { Controls, DoubleEurekaStep } from "@/lib/game/control";
import { MIN_DOUBLE_EUREKA_WAGER } from "@/lib/game/rules";

/** HOST ONLY: shows the answer. Never use it on the TV or a player screen. */
export function ControlCluePanel({
  category,
  value,
  clueText,
  answer,
  imageUrl,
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
  /** A short-lived link to the clue's picture, if it has one. */
  imageUrl?: string | null;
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
  const picker = players.find((player) => player.id === doubleEureka?.pickerId);
  const locked = doubleEureka !== null && doubleEureka.wager !== null;

  return (
    <section
      aria-label="Current clue"
      className="space-y-5 rounded-card bg-blue-card p-5 shadow-[inset_0_0_0_3px_var(--french-blue)] sm:p-7"
    >
      <h2 className="flex flex-wrap items-center gap-x-3.5 gap-y-2 break-words">
        <span className="rounded-[12px] bg-cayenne-red px-[18px] py-2 font-display text-host-category leading-none font-normal tracking-[0.02em]">
          {category}
        </span>
        <span className="number-shadow font-display text-host-value leading-none font-normal text-golden-orange">
          {formatValue(value)}
        </span>
        {doubleEureka && (
          <span className="font-display text-host-category leading-none font-normal tracking-[0.02em] text-bright-amber">
            Double Eureka!
          </span>
        )}
      </h2>
      <p className="max-w-[24ch] font-display text-host-clue leading-[1.15] font-normal tracking-[0.01em] break-words">
        {clueText}
      </p>
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, not an optimizable asset
        <img
          src={imageUrl}
          alt=""
          data-testid="host-clue-image"
          className="max-h-28 max-w-full rounded-[14px] object-contain sm:max-h-32"
        />
      )}
      <p className="rounded-tile bg-regal-navy px-5 py-4 text-[1.375rem] break-words shadow-[inset_0_0_0_2px_var(--bright-amber)]">
        <span className="mb-1.5 block text-sm leading-none text-bright-amber">Answer (only you can see this)</span>
        <strong className="font-medium">{answer}</strong>
      </p>
      {!doubleEureka && (
        <p role="status" className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 break-words">
          {buzzWinner ? (
            <>
              <Pill>Buzzed:</Pill>{" "}
              <span className="min-w-0 font-display text-[2.25rem] leading-none font-normal break-words">{buzzWinner}</span>
            </>
          ) : (
            <Pill tone="quiet">{buzzersOpen ? "Buzzers open" : "Buzzers closed"}</Pill>
          )}
        </p>
      )}

      {doubleEureka && !locked && (
        <fieldset className="space-y-2">
          <legend className="font-semibold text-text-soft">Who picked this clue?</legend>
          {players.length === 0 && <p className="text-text-soft">Nobody has joined. Skip this clue.</p>}
          <div className="flex flex-wrap gap-2">
            {players.map((player) => (
              <Button
                key={player.id}
                aria-pressed={player.id === doubleEureka.pickerId}
                variant={player.id === doubleEureka.pickerId ? "primary" : "secondary"}
                className="max-w-full break-words whitespace-normal!"
                disabled={pending}
                onClick={() => onPick(player.id)}
              >
                {player.name} ({formatValue(player.score)})
              </Button>
            ))}
          </div>
        </fieldset>
      )}

      {doubleEureka && picker && (
        <div role="status" className="space-y-1 font-display text-host-category font-normal tracking-[0.02em] break-words">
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
            <p className="font-sans text-base text-bright-amber">That wager was not allowed. Ask {picker.name} to send it again.</p>
          )}
        </div>
      )}

      {(!doubleEureka || locked) && (
        <div className="flex flex-wrap items-center gap-3">
          <Button className="px-9! py-4! text-[1.75rem]!" disabled={pending || !controls.judge} onClick={() => onJudge(true)}>
            Correct
          </Button>
          <Button
            variant="danger"
            className="px-9! py-4! text-[1.75rem]!"
            disabled={pending || !controls.judge}
            onClick={() => onJudge(false)}
          >
            Incorrect
          </Button>
          <Button variant="secondary" size="sm" className="ml-auto" disabled={pending || !controls.skip} onClick={onSkip}>
            Skip clue
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!doubleEureka && (
          <>
            <Button variant="secondary" size="sm" disabled={pending || !controls.openBuzzers} onClick={onOpen}>
              Open buzzers
            </Button>
            <Button variant="secondary" size="sm" disabled={pending || !controls.closeBuzzers} onClick={onClose}>
              Close buzzers
            </Button>
          </>
        )}
        {doubleEureka && !locked && (
          <Button variant="secondary" size="sm" className="ml-auto" disabled={pending || !controls.skip} onClick={onSkip}>
            Skip clue
          </Button>
        )}
      </div>
    </section>
  );
}
