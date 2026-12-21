"use client";

/** The picker's side of a Double Eureka!: enter the wager, then see it locked. */
import { useEffect, useState } from "react";
import { playerDoubleEurekaWager, playerLockedWager } from "@/app/join/[code]/actions";
import { wagerError } from "@/app/join/messages";
import type { PublicView } from "@/lib/game/projection";
import { MIN_DOUBLE_EUREKA_WAGER } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import { WagerForm } from "./wager-form";

/** Sends the wager. Returns what to tell the player, or null if it locked. */
export async function submitEurekaWager(
  sessionId: string,
  max: number,
  wager: number,
  send: typeof playerDoubleEurekaWager = playerDoubleEurekaWager,
): Promise<string | null> {
  const result = await send(sessionId, wager);
  return result.ok
    ? null
    : wagerError(result.reason, result.code, MIN_DOUBLE_EUREKA_WAGER, max);
}

export function LockedWagerText({ amount }: { amount: number | null }) {
  return (
    <p role="status" className="font-display text-[2rem] text-golden-orange">
      {amount === null ? "Your wager is locked." : `Your wager: ${formatValue(amount)}, locked.`}
    </p>
  );
}

/** Asks for the locked amount and passes it on. Returns a function that stops listening. */
export function askLockedWager(
  sessionId: string,
  onAmount: (amount: number) => void,
  read: typeof playerLockedWager = playerLockedWager,
): () => void {
  let active = true;
  read(sessionId).then(
    (value) => {
      if (active && value !== null) onAmount(value);
    },
    // Offline: the next change to the game asks again.
    () => {},
  );
  return () => {
    active = false;
  };
}

/** Asks for the amount, so it survives a reload: the live view never carries it. */
function LockedWager({ sessionId, version }: { sessionId: string; version: number }) {
  const [amount, setAmount] = useState<number | null>(null);
  useEffect(() => askLockedWager(sessionId, setAmount), [sessionId, version]);
  return <LockedWagerText amount={amount} />;
}

/** Nothing unless a Double Eureka! is open. Render it for the picker only. */
export function DoubleEureka({ view }: { view: PublicView }) {
  const max = view.doubleEureka?.maxWager;
  if (view.phase === "double_eureka_wager" && typeof max === "number") {
    return (
      <div className="space-y-4">
        <div className="rounded-card bg-celebration px-5 py-7 text-center">
          <p className="font-display text-[3.25rem] leading-none text-bright-amber [text-shadow:0_4px_0_rgba(0,0,0,0.25)]">
            Double Eureka!
          </p>
          <p className="mt-2.5 text-phone-body">You found it. Wager before you see the clue.</p>
        </div>
        <WagerForm
          min={formatValue(MIN_DOUBLE_EUREKA_WAGER)}
          max={formatValue(max)}
          submit={(wager) => submitEurekaWager(view.sessionId, max, wager)}
        />
      </div>
    );
  }
  if (view.phase !== "double_eureka_clue" || !view.doubleEureka) return null;
  return (
    <LockedWager
      key={view.currentClue?.clueId}
      sessionId={view.sessionId}
      version={view.version}
    />
  );
}
