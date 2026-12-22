/** Fake data for the dev preview. No real people, emails or keys. */
import type { Board, BoardCategory, BoardClue, BoardRound } from "@/lib/board/load";
import type { PublicCategory, PublicView } from "@/lib/game/projection";
import type { GameListEntry } from "@/lib/games/queries";

export const NAMES = [
  "Captain Quizzy", "Professor Pickle", "Sir Buzzalot", "Lady Lightning", "Quiz Khalifa",
  "Trivia Newton", "Brainy Smurf", "The Answerer", "Ms. Know-It-All", "Buzz Lightyear",
  "Fact Checker", "Wiki Wanda", "Mind Flayer", "Nerdy Nancy", "Clue Cleaver",
  "Riddle Rick", "Eureka Emma", "Pop Quiz Pete", "Dr. Jeopardy", "Smarty Pants",
  "Lucky Larry", "Genius Jen", "Hot Take Hank", "Mx. Trivia", "Last Place Louie",
];

const TITLES = [
  "Holiday Movies", "World Capitals", "Science Lab", "Food and Drink", "Space Race", "Name That Tune",
];

export function makePlayers(count: number, scores?: readonly number[]) {
  const base = [2400, 1800, 1400, 1000, 600, 200, -400];
  return NAMES.slice(0, count).map((name, i) => ({
    id: `p${i + 1}`,
    name,
    score: scores?.[i] ?? base[i % base.length] - Math.floor(i / base.length) * 100,
  }));
}

export const SCORES = [2400, 1800, 1400, 1000, 600, -200];

const PLAYED = new Set(["0-0", "0-1", "1-0", "2-2", "3-0", "3-1", "3-2", "5-0"]);

export function makeBoard(): PublicCategory[] {
  return TITLES.map((title, c) => ({
    id: `cat${c}`,
    title,
    cells: [200, 400, 600, 800, 1000].map((value, row) => ({
      clueId: `clue-${c}-${row}`,
      row,
      value,
      played: PLAYED.has(`${c}-${row}`),
    })),
  }));
}

export const SERVER_NOW = 1_800_000_000_000;

export const CLUE = {
  clueId: "clue-1-2",
  category: "World Capitals",
  value: 600,
  text: "This city, built on seven hills, is the capital of Italy and sits on the Tiber river.",
};

export const FINAL_CLUE =
  "This 1969 mission put the first humans on the Moon, and its lunar module was named Eagle.";

type Over = Partial<PublicView>;

export function makeView(over: Over = {}): PublicView {
  return {
    sessionId: "preview-session",
    version: 1,
    phase: "board",
    round: 1,
    roundCount: 2,
    finalRoundEnabled: true,
    board: makeBoard(),
    currentClue: null,
    buzz: null,
    lockedOutPlayerIds: [],
    players: makePlayers(6, SCORES),
    final: null,
    ...over,
  };
}

/** The Final Round part of a view, with the first four players as finalists. */
export function makeFinal(over: Partial<NonNullable<PublicView["final"]>> = {}): NonNullable<PublicView["final"]> {
  return {
    category: "Moon Landings",
    players: makePlayers(6, SCORES).map((p) => ({
      playerId: p.id,
      name: p.name,
      eligible: p.score > 0,
      hasWagered: p.score > 0,
      hasAnswered: p.score > 0,
      result: null,
    })),
    ...over,
  };
}

export const REVEAL = {
  playerId: "p2",
  name: "Professor Pickle",
  answer: "Apollo 11",
  wager: 1200,
  score: 1800,
  result: null,
} as const;

/** Fake games for the My Games preview: one scheduled, one with a past date, one with a very long name. */
export function makeGames(): GameListEntry[] {
  return [
    { id: "g1", name: "Holiday Trivia Night", scheduled_date: "2026-12-24", round_count: 2, final_round_enabled: true, live: true },
    { id: "g2", name: "Priya’s Birthday Quiz", scheduled_date: "2026-12-01", round_count: 1, final_round_enabled: true, live: false },
    {
      id: "g3",
      name: "The Extremely Long Annual Office Winter Celebration Trivia Showdown With Prizes",
      scheduled_date: "2027-01-10",
      round_count: 1,
      final_round_enabled: false,
      live: false,
    },
  ];
}

const EDITOR_CATEGORIES = [
  ["Science Stuff", ["The closest star to Earth", "H2O, to a chemist", "Planet with the most moons", "The powerhouse of the cell", "Speed of light, roughly, in km/s"]],
  ["Famous Firsts", ["First woman to fly solo across the Atlantic", "First person to walk on the moon", "Year of the first iPhone", "First ever Olympic host city", "First email was sent in this decade"]],
  ["Pop Music", ["Singer of \"Bad Guy\"", "Empty", "Her 2014 album was named after the year she was born", "Band behind \"Dancing Queen\"", "Best-selling album of all time"]],
  ["Food Fights", ["This cheese is the star of a fondue", "Sushi rice is seasoned with this", "Sweet Spanish fried dough sticks", "Spice that colours paella yellow", "Most expensive spice by weight"]],
  ["Around the World", ["The longest river in Africa", "Capital of Australia", "Country with the most islands", "Smallest country in the world", "Mountain range with K2"]],
  ["\"Un\" Endings", ["Not done yet, or this word", "Opposite of tie", "Empty", "Not likely, or this word", "Shows no fear, or this word"]],
] as const;

const EDITOR_VALUES = [200, 400, 600, 800, 1000];

/** A board for the editor preview: two rounds and a Final Round, some Double Eureka! cells, a few empty slots. */
export function makeEditorBoard(): Board {
  const round = (number: 1 | 2, doubles: readonly string[]): BoardRound => ({
    round: number,
    categories: EDITOR_CATEGORIES.map(([title, clues], position): BoardCategory => ({
      id: `r${number}-c${position}`,
      position: position as BoardCategory["position"],
      title: number === 1 ? title : `${title} II`,
      clues: clues.map((text, row) =>
        text === "Empty" && number === 1
          ? null
          : {
              id: `r${number}-c${position}-${row}`,
              row: row as BoardClue["row"],
              value: EDITOR_VALUES[row] * number,
              clue_text: text === "Empty" ? "A second-round clue" : text,
              answer: "An answer for the host",
              is_double_eureka: doubles.includes(`${position}-${row}`),
            },
      ),
    })),
  });
  return {
    game: { id: "preview-game", name: "Holiday Trivia Night", scheduled_date: "2026-12-24", round_count: 2, final_round_enabled: true },
    rounds: [round(1, ["3-4"]), round(2, ["1-2", "4-3"])],
    finalRound: { category: "Winter Wonders", clue_text: "This is the shortest day of the year in the northern hemisphere.", answer: "The winter solstice" },
  };
}
