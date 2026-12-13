/** Time left in the Final Round. Pure apart from the hook's clock. */
import { useEffect, useState } from "react";
import { FINAL_ANSWER_SECONDS } from "./rules";

/** Whole seconds until `deadline`, from 0 to the length of the countdown. */
export function secondsLeft(deadline: number, serverNow: number): number {
  return Math.min(FINAL_ANSWER_SECONDS, Math.max(0, Math.ceil((deadline - serverNow) / 1000)));
}

/**
 * The server's clock as best this device can tell, ticking. `serverNow` is what
 * the server said when the view was loaded, so a wrong device clock cancels out.
 */
export function useServerNow(serverNow: number): number {
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setNow(Date.now() + offset);
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [serverNow]);

  return Math.max(now, serverNow);
}
