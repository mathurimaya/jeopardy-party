"use client";

/**
 * A finalist's side of the Final Round: a private wager, then a typed answer
 * against the clock. The server enforces eligibility and the deadline; the
 * countdown here is only a display. Never shows the clue or anyone else's entry.
 */
import { useCallback, useEffect, useState } from "react";
import { playerFinalAnswer, playerFinalWager } from "@/app/join/[code]/actions";
import { answerError, wagerError } from "@/app/join/messages";
import { secondsLeft, useServerNow } from "@/lib/game/countdown";
import type { PublicView } from "@/lib/game/projection";
import { MAX_ANSWER_LENGTH } from "@/lib/game/rules";
import { formatValue } from "@/lib/games/format";
import { createTapGuard } from "./buzzer";
import { WagerForm } from "./wager-form";

/**
 * Typed text is sent this many seconds early: the server refuses anything that
 * arrives after the deadline, so sending at 0 would always be too late.
 */
export const SEND_LEAD_SECONDS = 2;

/**
 * Decides when the countdown should send the answer by itself: once as it
 * reaches the lead time, and once more at 0 for a phone that slept through the
 * lead time or whose first try had already failed. Blank text is never sent.
 */
export function createAutoSend() {
  const done = new Set<string>();
  return (deadline: number, left: number, answer: string): boolean => {
    if (left > SEND_LEAD_SECONDS) return false;
    const stage = `${deadline}:${left > 0 ? "lead" : "end"}`;
    if (done.has(stage)) return false;
    done.add(stage);
    return answer.trim() !== "";
  };
}

/** Sends the wager. Returns what to tell the player, or null if it locked. */
export async function submitFinalWagerFromPhone(
  sessionId: string,
  max: number,
  wager: number,
  send: typeof playerFinalWager = playerFinalWager,
): Promise<string | null> {
  const result = await send(sessionId, wager);
  return result.ok ? null : wagerError(result.reason, result.code, 0, max);
}

/** Sends the answer. Returns what to tell the player, or null if it arrived. */
export async function sendFinalAnswer(
  sessionId: string,
  answer: string,
  send: typeof playerFinalAnswer = playerFinalAnswer,
): Promise<string | null> {
  try {
    const result = await send(sessionId, answer);
    return result.ok ? null : answerError(result.reason);
  } catch {
    return "That didn't get through. Try again.";
  }
}

function AnswerForm({
  sessionId,
  deadline,
  serverNow,
  onSent,
}: {
  sessionId: string;
  deadline: number;
  serverNow: number;
  onSent: () => void;
}) {
  const left = secondsLeft(deadline, useServerNow(serverNow));
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [once] = useState(createTapGuard);
  const [autoSend] = useState(createAutoSend);

  const send = useCallback(
    (text: string) =>
      once(async () => {
        setSending(true);
        const problem = await sendFinalAnswer(sessionId, text);
        setError(problem);
        setSending(false);
        if (problem === null) onSent();
      }),
    [once, sessionId, onSent],
  );

  useEffect(() => {
    if (autoSend(deadline, left, answer)) void send(answer);
  }, [autoSend, deadline, left, answer, send]);

  return (
    <form
      className="space-y-3 text-left"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer.trim() !== "") void send(answer);
      }}
    >
      <p role="timer" className="text-center text-2xl font-bold">
        {left > 0 ? `${left} seconds left` : "Time's up"}
      </p>
      <label htmlFor="final-answer" className="block text-lg font-semibold">
        Your answer
      </label>
      <input
        id="final-answer"
        type="text"
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        readOnly={sending}
        maxLength={MAX_ANSWER_LENGTH}
        autoComplete="off"
        aria-describedby="final-answer-hint"
        className="w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 text-xl text-foreground focus:border-accent focus:outline-none"
      />
      <p id="final-answer-hint" className="text-muted">
        You can send once. What you&apos;ve typed is sent just before time runs out.
      </p>
      {error !== null && (
        <p role="alert" className="text-accent">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={sending || answer.trim() === ""}
        className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background disabled:opacity-60"
      >
        {sending ? "Sending…" : "Send answer"}
      </button>
    </form>
  );
}

function Notice({ children }: { children: string }) {
  return (
    <p role="status" className="text-2xl font-bold">
      {children}
    </p>
  );
}

/**
 * Render it for an eligible finalist only, and keep it mounted for the whole
 * Final Round. Nothing shows when the game has no Final Round.
 */
export function FinalRound({ view, playerId }: { view: PublicView; playerId: string }) {
  // What the server has accepted from this phone, ahead of the live view.
  const [wagered, setWagered] = useState(false);
  const [answered, setAnswered] = useState(false);
  const onAnswered = useCallback(() => setAnswered(true), []);
  const me = view.final?.players.find((player) => player.playerId === playerId);
  if (!view.final || !me?.eligible) return null;

  if (view.phase === "final_wagers") {
    if (wagered || me.hasWagered) return <Notice>Your wager is locked.</Notice>;
    // The host may have lowered the score since the round started; 0 is still allowed.
    const max = Math.max(0, view.players.find((player) => player.id === playerId)?.score ?? 0);
    return (
      <WagerForm
        min={formatValue(0)}
        max={formatValue(max)}
        submit={async (wager) => {
          const problem = await submitFinalWagerFromPhone(view.sessionId, max, wager);
          if (problem === null) setWagered(true);
          return problem;
        }}
      />
    );
  }

  const sent = answered || me.hasAnswered;
  const { deadline, serverNow } = view.final;
  if (view.phase === "final_clue" && deadline !== undefined && serverNow !== undefined) {
    return sent ? (
      <Notice>Your answer is in.</Notice>
    ) : (
      <AnswerForm
        key={deadline}
        sessionId={view.sessionId}
        deadline={deadline}
        serverNow={serverNow}
        onSent={onAnswered}
      />
    );
  }
  if (view.phase === "final_answers_locked") {
    return (
      <Notice>
        {sent ? "Your answer is in." : "Time's up. No answer was received from this phone."}
      </Notice>
    );
  }
  return null;
}
