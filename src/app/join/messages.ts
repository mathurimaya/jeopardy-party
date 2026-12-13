import type { JoinFailure } from "@/lib/game/join-game";

/** What a player is told when they cannot join. */
export const JOIN_ERRORS: Record<JoinFailure, string> = {
  not_found: "We can't find a game with that code. It may have finished. Check the code on the TV.",
  finished: "That game has finished.",
  throttled: "Too many wrong codes. Wait a minute, then try again.",
  invalid_name: "Enter a name.",
  name_too_long: "That name is too long. Use 40 characters or fewer.",
  taken: "Someone already has that name. Pick another one.",
  busy: "Lots of people are joining at once. Try again.",
};
