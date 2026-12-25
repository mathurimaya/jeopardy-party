"use client";

import type { ReactNode } from "react";
import { Board } from "@/components/board";
import { BoardEditor } from "@/app/games/[gameId]/edit/board-editor";
import { HostTopBar } from "@/components/host/host-top-bar";
import { MyGamesView } from "@/components/host/my-games-view";
import { NewGameView } from "@/components/host/new-game-view";
import { ControlLayout } from "@/components/control-layout";
import { ControlCluePanel } from "@/components/control-clue-panel";
import { ControlFinalPanel } from "@/components/control-final-panel";
import { ControlScoresPanel } from "@/components/control-scores-panel";
import { DisplayView } from "@/components/display-view";
import { HowToPlay } from "@/components/how-to-play";
import { Scoreboard } from "@/components/scoreboard";
import { BuzzerButton } from "@/components/player/buzzer";
import { LockedWagerText } from "@/components/player/double-eureka";
import { FinalRound } from "@/components/player/final-round";
import { PhoneFrame } from "@/components/player/phone-frame";
import { PlayerView } from "@/components/player/player-view";
import { WagerFields } from "@/components/player/wager-form";
import type { DoubleEurekaStep } from "@/lib/game/control";
import type { JoinInfo } from "@/components/display-lobby";
import type { PublicView } from "@/lib/game/projection";
import { CodeForm } from "@/app/join/code-form";
import { JoinScreen } from "@/app/join/join-screen";
import { JoinForm } from "@/app/join/[code]/join-form";
import { PendingScreen } from "@/app/join/[code]/pending-screen";
import {
  CLUE, FINAL_CLUE, REVEAL, SCORES, SERVER_NOW, makeBoard, makeEditorBoard, makeFinal, makeGames, makePlayers, makeView,
} from "./fixtures";

const noop = () => {};
const noopAsync = async () => true;
const CONTROLS = {
  start: false, beginRound: false, backToLobby: false, selectClue: false, openBuzzers: true, closeBuzzers: true,
  judge: true, skip: true, showScoreboard: false, hideScoreboard: false,
};

/** Blocks form submits, so a click in the preview can never reach a server action. */
function Inert({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={className} onSubmitCapture={(event) => event.preventDefault()}>
      {children}
    </div>
  );
}

const TV = "flex w-full flex-1 flex-col items-center justify-center gap-8 px-[3vw] py-[3vh] text-center";

function Tv({ view, join, players }: { view: PublicView | null; join: JoinInfo; players?: PublicView["players"] }) {
  return (
    <main className={TV}>
      <DisplayView view={view && players ? { ...view, players } : view} gameName="Mathuri's Holiday Party" join={join} />
    </main>
  );
}

function Phone({ children }: { children: ReactNode }) {
  return (
    <PhoneFrame>
      <Inert className="flex flex-1 flex-col">{children}</Inert>
    </PhoneFrame>
  );
}

function Host({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto flex w-full ${wide ? "max-w-[90rem]" : "max-w-5xl"} flex-1 flex-col gap-6 px-4 py-6 sm:px-6`}>
      <Inert>{children}</Inert>
    </main>
  );
}

const ME = "p1";
const player = (view: PublicView, id = ME) => (
  <PlayerView view={view} playerId={id} />
);
const withClue = (phase: PublicView["phase"], over: Partial<PublicView> = {}) =>
  makeView({ phase, currentClue: CLUE, ...over });
const finalView = (phase: PublicView["phase"], final: Partial<NonNullable<PublicView["final"]>> = {}) =>
  makeView({ phase, final: makeFinal(final), board: [] });
const countdown = { clue: FINAL_CLUE, deadline: SERVER_NOW + 45_000, serverNow: SERVER_NOW };

const DOUBLE: DoubleEurekaStep = { pickerId: "p2", wager: null, rejected: false, maxWager: 1800 };
const finalists = makePlayers(6, SCORES).filter((p) => p.score > 0).map((p) => ({
  id: p.id, name: p.name, hasWagered: p.id !== "p5", hasAnswered: p.id !== "p4",
}));
const sittingOut = [{ id: "p6", name: "Trivia Newton" }];
const revealRows = [
  { id: "p2", name: "Professor Pickle", score: 1800, wager: 1200, answer: "Apollo 11", correct: true },
  { id: "p1", name: "Captain Quizzy", score: 2400, wager: 500, answer: "Apollo 13", correct: null },
  { id: "p3", name: "Sir Buzzalot", score: 1400, wager: 0, answer: "", correct: null },
];

type Ctx = { join: JoinInfo; players: number };

const finalPanel = (phase: PublicView["phase"], extra: Partial<Parameters<typeof ControlFinalPanel>[0]> = {}) => (
  <Host>
    <ControlFinalPanel
      phase={phase}
      finalists={finalists}
      sittingOut={sittingOut}
      category="Moon Landings"
      clueText={FINAL_CLUE}
      answer="Apollo 11"
      deadline={null}
      serverNow={SERVER_NOW}
      pending={false}
      onSend={noop}
      {...extra}
    />
  </Host>
);

export const SCREENS: Record<string, (ctx: Ctx) => ReactNode> = {
  "tv-lobby": ({ join, players }) => (
    <Tv view={makeView({ phase: "lobby", board: [], players: makePlayers(players) })} join={join} />
  ),
  "tv-how-to-play": ({ join }) => <Tv view={makeView({ phase: "how_to_play", board: [] })} join={join} />,
  "tv-board": ({ join }) => <Tv view={makeView()} join={join} />,
  "tv-join-qr": ({ join }) => <Tv view={makeView({ showJoinQr: true })} join={join} />,
  "tv-clue": ({ join }) => <Tv view={withClue("clue")} join={join} />,
  "tv-clue-buzzers-open": ({ join }) => <Tv view={withClue("buzzers_open")} join={join} />,
  "tv-clue-buzzed": ({ join }) => (
    <Tv view={withClue("buzz_won", { buzz: { playerId: "p1", name: "Captain Quizzy" } })} join={join} />
  ),
  "tv-double-eureka": ({ join }) => <Tv view={makeView({ phase: "double_eureka_wager" })} join={join} />,
  "tv-double-eureka-clue": ({ join }) => <Tv view={withClue("double_eureka_clue")} join={join} />,
  "tv-scoreboard": ({ join, players }) => (
    <Tv view={makeView({ phase: "round_scoreboard", players: makePlayers(players) })} join={join} />
  ),
  "tv-final-round": ({ join }) => <Tv view={finalView("final")} join={join} />,
  "tv-final-round-wagers": ({ join }) => <Tv view={finalView("final_wagers")} join={join} />,
  "tv-final-round-locked": ({ join }) => <Tv view={finalView("final_wagers_locked")} join={join} />,
  "tv-final-round-countdown": ({ join }) => <Tv view={finalView("final_clue", countdown)} join={join} />,
  "tv-final-round-answers-locked": ({ join }) => (
    <Tv view={finalView("final_answers_locked", { clue: FINAL_CLUE })} join={join} />
  ),
  "tv-final-round-reveal": ({ join }) => (
    <Tv view={finalView("final_reveal", { clue: FINAL_CLUE, reveal: REVEAL })} join={join} />
  ),
  "tv-final-round-reveal-judged": ({ join }) => (
    <Tv view={finalView("final_reveal", { clue: FINAL_CLUE, reveal: { ...REVEAL, result: "correct" } })} join={join} />
  ),
  "tv-winner": ({ join, players }) => (
    <Tv view={makeView({ phase: "game_over", board: [], players: makePlayers(players) })} join={join} />
  ),

  "phone-join-code": () => (
    <Inert className="flex flex-1 flex-col">
      <JoinScreen>
        <h1 className="sr-only">Join a game</h1>
        <CodeForm />
      </JoinScreen>
    </Inert>
  ),
  "phone-join-name": () => (
    <Inert className="flex flex-1 flex-col">
      <JoinScreen>
        <JoinForm code="QX7KM" gameTitle="Mathuri's Holiday Party" />
      </JoinScreen>
    </Inert>
  ),
  "phone-pending": () => (
    <Inert className="flex flex-1 flex-col">
      <JoinScreen>
        <PendingScreen gameTitle="Mathuri's Holiday Party" />
      </JoinScreen>
    </Inert>
  ),
  "phone-waiting": () => <Phone>{player(makeView({ phase: "lobby", board: [] }))}</Phone>,
  "phone-how-to-play": () => <Phone>{player(makeView({ phase: "how_to_play", board: [] }))}</Phone>,
  "phone-round": () => <Phone>{player(makeView())}</Phone>,
  "phone-buzzer-locked": () => (
    <Phone>
      <PlayerView view={withClue("clue")} playerId={ME} buzzer={<BuzzerButton state="locked" />} />
    </Phone>
  ),
  "phone-buzzer-open": () => (
    <Phone>
      <PlayerView view={withClue("buzzers_open")} playerId={ME} buzzer={<BuzzerButton state="open" onBuzz={noop} />} />
    </Phone>
  ),
  "phone-buzzer-open-long-name": () => (
    <Phone>
      <PlayerView
        view={withClue("buzzers_open", { players: [{ id: ME, name: "W".repeat(40), score: 400 }, { id: "p2", name: "Bo", score: 200 }] })}
        playerId={ME}
        buzzer={<BuzzerButton state="open" onBuzz={noop} />}
      />
    </Phone>
  ),
  "phone-buzzer-won": () => (
    <Phone>
      <PlayerView view={withClue("buzz_won", { buzz: { playerId: ME, name: "Captain Quizzy" } })} playerId={ME} buzzer={<BuzzerButton state="won" />} />
    </Phone>
  ),
  "phone-buzzer-lost": () => (
    <Phone>
      <PlayerView view={withClue("buzz_won", { buzz: { playerId: "p2", name: "Professor Pickle" } })} playerId={ME} buzzer={<BuzzerButton state="lost" winnerName="Professor Pickle" />} />
    </Phone>
  ),
  "phone-buzzer-lost-long-name": () => (
    <Phone>
      <PlayerView view={withClue("buzz_won", { buzz: { playerId: "p2", name: "W".repeat(40) } })} playerId={ME} buzzer={<BuzzerButton state="lost" winnerName={"W".repeat(40)} />} />
    </Phone>
  ),
  "phone-buzzer-pressed": () => (
    <Phone>
      <PlayerView view={withClue("buzzers_open")} playerId={ME} buzzer={<BuzzerButton state="open" pressed />} />
    </Phone>
  ),
  "phone-buzzer-sending": () => (
    <Phone>
      <PlayerView view={withClue("buzzers_open")} playerId={ME} buzzer={<BuzzerButton state="open" sending />} />
    </Phone>
  ),
  "phone-double-eureka-wager": () => (
    <Phone>
      <PlayerView
        view={makeView({ phase: "double_eureka_wager", doubleEureka: { playerId: ME, maxWager: 2400 } })}
        playerId={ME}
        buzzer={<WagerFields min="$5" max="$2,400" />}
      />
    </Phone>
  ),
  "phone-double-eureka-locked": () => (
    <Phone>
      <PlayerView
        view={withClue("double_eureka_clue", { doubleEureka: { playerId: ME, maxWager: null } })}
        playerId={ME}
        buzzer={<LockedWagerText amount={1000} />}
      />
    </Phone>
  ),
  "phone-final-wager": () => (
    <Phone>
      <PlayerView
        view={finalView("final_wagers")}
        playerId={ME}
        finalEntry={<WagerFields min="$0" max="$2,400" />}
      />
    </Phone>
  ),
  "phone-final-wager-locked": () => (
    <Phone>
      <PlayerView
        view={finalView("final_wagers_locked")}
        playerId={ME}
        finalEntry={<p role="status" className="text-2xl font-bold">Your wager is locked.</p>}
      />
    </Phone>
  ),
  "phone-final-answer": () => {
    // The deadline is far away so the timer holds still and never auto-sends.
    const view = finalView("final_clue", {
      clue: FINAL_CLUE,
      deadline: SERVER_NOW + 10 * 365 * 24 * 3600 * 1000,
      serverNow: SERVER_NOW,
    });
    return (
      <Phone>
        <PlayerView view={view} playerId={ME} finalEntry={<FinalRound view={view} playerId={ME} />} />
      </Phone>
    );
  },
  "phone-final-waiting": () => {
    const view = finalView("final_answers_locked");
    return (
      <Phone>
        <PlayerView view={view} playerId={ME} finalEntry={<FinalRound view={view} playerId={ME} />} />
      </Phone>
    );
  },
  "phone-final-sitting-out": () => <Phone>{player(finalView("final_wagers"), "p6")}</Phone>,
  "phone-results": () => <Phone>{player(makeView({ phase: "game_over", board: [] }))}</Phone>,
  "phone-results-lost": () => <Phone>{player(makeView({ phase: "game_over", board: [] }), "p3")}</Phone>,
  "phone-removed": () => <Phone>{player(makeView({ phase: "board" }), "nobody")}</Phone>,

  "host-my-games": () => (
    <Inert>
      <MyGamesView email="host@example.com" games={makeGames()} />
    </Inert>
  ),
  "host-my-games-empty": () => (
    <Inert>
      <MyGamesView email="host@example.com" games={[]} />
    </Inert>
  ),
  "host-new-game": () => (
    <Inert>
      <NewGameView email="host@example.com" requestId="preview-request" />
    </Inert>
  ),
  "host-edit-board": () => (
    <Inert>
      <div className="flex flex-1 flex-col">
        <HostTopBar
          email="host@example.com"
          crumb={
            <>
              My Games / <span className="font-bold text-foreground">Holiday Trivia Night</span>
            </>
          }
        />
        <BoardEditor board={makeEditorBoard()} />
      </div>
    </Inert>
  ),
  "host-board": () => (
    <Host>
      <Board categories={makeBoard()} size="normal" onSelect={noop} />
    </Host>
  ),
  "host-scoreboard": () => (
    <Host>
      <Scoreboard players={makePlayers(6, SCORES)} size="normal" />
      <HowToPlay size="phone" />
    </Host>
  ),
  "host-control": () => (
    <Host wide>
      <h1 className="sr-only">Control panel</h1>
      <ControlLayout
        main={
          <ControlCluePanel
            category={CLUE.category}
            value={CLUE.value}
            clueText={CLUE.text}
            answer="Rome"
            doubleEureka={null}
            players={makePlayers(6, SCORES)}
            buzzWinner="Captain Quizzy"
            buzzersOpen={false}
            controls={CONTROLS}
            pending={false}
            onOpen={noop}
            onClose={noop}
            onPick={noop}
            onJudge={noop}
            onSkip={noop}
          />
        }
        aside={
          <ControlScoresPanel
            players={makePlayers(6, SCORES)}
            lockedOutPlayerIds={["p3"]}
            buzzedPlayerId="p1"
            pending={false}
            onAdjust={noopAsync}
            onRemove={noop}
          />
        }
      />
    </Host>
  ),
  "host-clue-double-eureka": () => (
    <Host>
      <ControlCluePanel
        category={CLUE.category}
        value={CLUE.value}
        clueText={CLUE.text}
        answer="Rome"
        doubleEureka={DOUBLE}
        players={makePlayers(6, SCORES)}
        buzzWinner={null}
        buzzersOpen={false}
        controls={CONTROLS}
        pending={false}
        onOpen={noop}
        onClose={noop}
        onPick={noop}
        onJudge={noop}
        onSkip={noop}
      />
    </Host>
  ),
  "host-final-wagers": () => finalPanel("final_wagers"),
  "host-final-reveal": () =>
    finalPanel("final_reveal", { reveal: revealRows, revealedId: "p1" }),
};

/** Client boundary: the server page passes plain data, the renderer lives here. */
export function PreviewScreen({ id, ctx }: { id: string; ctx: Ctx }) {
  const render = SCREENS[id];
  return render ? <>{render(ctx)}</> : null;
}
