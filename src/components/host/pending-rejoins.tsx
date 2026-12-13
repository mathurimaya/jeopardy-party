"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { confirmRejoinAction, denyRejoinAction } from "@/app/games/[gameId]/control/actions";
import type { PendingRejoin } from "@/lib/game/rejoin";

/** How often the control panel asks for new requests. */
const POLL_MS = 2500;
/** Missed checks in a row before the host is told. */
const WARN_AFTER = 3;

/** The waiting requests, or null when they couldn't be read. */
export async function fetchPendingRejoins(url: string): Promise<PendingRejoin[] | null> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    // A signed-out host is redirected to the sign-in page.
    if (!response.ok || response.redirected) return null;
    const { requests } = (await response.json()) as { requests: PendingRejoin[] };
    return requests;
  } catch {
    return null;
  }
}

export type DecisionOutcome = "done" | "signed_out" | "failed";

/** Sends the host's answer. "done" means the request is no longer waiting. */
export async function decideRejoin(requestId: string, approve: boolean): Promise<DecisionOutcome> {
  try {
    const result = await (approve ? confirmRejoinAction : denyRejoinAction)(requestId);
    // Any other refusal means it was decided elsewhere or can't be decided.
    if (result.ok) return "done";
    return result.reason === "signed_out" || result.reason === "failed" ? result.reason : "done";
  } catch {
    return "failed";
  }
}

/** One row per waiting request; nothing at all when there are none. */
export function PendingRejoinList({
  requests,
  pending,
  onDecide,
}: {
  requests: PendingRejoin[];
  pending: boolean;
  onDecide: (requestId: string, approve: boolean) => void;
}) {
  if (requests.length === 0) return null;
  return (
    <section aria-label="Rejoin requests" className="space-y-3">
      <h2 className="text-xl font-bold">Rejoin requests</h2>
      <ul className="space-y-2">
        {requests.map(({ id, name }) => (
          <li key={id} className="flex flex-wrap items-center gap-3 rounded-xl border border-accent px-4 py-2">
            <span className="min-w-0 flex-1 break-words">
              <strong>{name}</strong> wants to rejoin from a new phone
            </span>
            <button
              type="button"
              className="rounded-lg bg-accent px-3 py-1 font-semibold text-background disabled:opacity-40"
              disabled={pending}
              aria-label={`Confirm ${name}'s new phone`}
              onClick={() => onDecide(id, true)}
            >
              Confirm
            </button>
            <button
              type="button"
              className="rounded-lg border border-muted/40 px-3 py-1 font-semibold disabled:opacity-40"
              disabled={pending}
              aria-label={`Deny ${name}'s new phone`}
              onClick={() => onDecide(id, false)}
            >
              Deny
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** HOST ONLY: rejoin requests for the live session, checked every few seconds. */
export function PendingRejoins({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const url = `${usePathname()}/rejoins?session=${sessionId}`;
  const [requests, setRequests] = useState<PendingRejoin[]>([]);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [missed, setMissed] = useState(0);
  // State updates too late to stop a fast double click.
  const busy = useRef(false);
  // A check that was already on its way must not bring an answered request back.
  const answered = useRef(new Set<string>());

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    // The next check is booked after this one returns, so they never overlap.
    async function check() {
      const next = await fetchPendingRejoins(url);
      if (stopped) return;
      if (next) setRequests(next.filter((request) => !answered.current.has(request.id)));
      setMissed((count) => (next ? 0 : count + 1));
      timer = setTimeout(check, POLL_MS);
    }
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url]);

  async function decide(requestId: string, approve: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const outcome = await decideRejoin(requestId, approve);
    if (outcome === "signed_out") {
      router.push("/sign-in");
      return;
    }
    if (outcome === "done") {
      answered.current.add(requestId);
      setRequests((current) => current.filter((request) => request.id !== requestId));
    }
    setFailed(outcome === "failed");
    setPending(false);
    busy.current = false;
  }

  return (
    <>
      {failed && (
        <p role="alert" className="text-accent">
          That didn&apos;t go through. Try again, or ask the player to re-enter their name.
        </p>
      )}
      {missed >= WARN_AFTER && (
        <p role="alert" className="text-accent">
          Can&apos;t check for rejoin requests. Refresh the page.
        </p>
      )}
      <PendingRejoinList requests={requests} pending={pending} onDecide={decide} />
    </>
  );
}
