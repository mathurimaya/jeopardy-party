import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerShell } from "@/app/join/[code]/player-shell";
import type { Phase } from "@/lib/game/engine";
import type { PublicView } from "@/lib/game/projection";
import { useWakeLock } from "@/lib/use-wake-lock";

vi.mock("@/lib/use-wake-lock", () => ({ useWakeLock: vi.fn() }));
vi.mock("@/lib/game/use-live-session", () => ({ useLiveSession: () => null }));
vi.mock("@/app/join/[code]/remembered-name", () => ({ rememberName: () => {} }));
vi.mock("@/components/player/player-view", () => ({ PlayerView: () => null }));
vi.mock("@/components/player/buzzer", () => ({ Buzzer: () => null }));
vi.mock("@/components/player/double-eureka", () => ({ DoubleEureka: () => null }));
vi.mock("@/components/player/final-round", () => ({ FinalRound: () => null }));

const view = (phase: Phase) =>
  ({ phase, players: [], doubleEureka: undefined }) as unknown as PublicView;

const render = (phase: Phase) =>
  renderToStaticMarkup(
    createElement(PlayerShell, { sessionId: "s1", playerId: "p1", initialView: view(phase) }),
  );

describe("PlayerShell keeps the phone awake", () => {
  beforeEach(() => vi.mocked(useWakeLock).mockClear());

  it.each<Phase>(["lobby", "how_to_play", "board", "buzzers_open", "final_clue", "final_reveal"])(
    "asks for the wake lock during %s",
    (phase) => {
      render(phase);
      expect(useWakeLock).toHaveBeenLastCalledWith(true);
    },
  );

  it("lets the phone sleep once the game is over", () => {
    render("game_over");
    expect(useWakeLock).toHaveBeenLastCalledWith(false);
  });
});
