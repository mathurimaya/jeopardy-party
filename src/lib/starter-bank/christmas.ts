/**
 * The Christmas pack: a separate set of starter categories for holiday games.
 * There are 12 categories, enough for a full two-round board of only
 * Christmas categories, plus Christmas Final Round clues. A host picks this
 * pack, or a mix with the regular bank, when creating a game (see packs.ts).
 *
 * Same rules as the regular bank: five clues per category, easiest to hardest,
 * original wording, and nothing that stops being true after the party.
 * Mathuri reviews this content before it is played
 * (see docs/starter-clue-bank-review.md).
 */
import type { StarterBank, StarterCategory, StarterFinalClue } from "./types";

export const CHRISTMAS_CATEGORIES: readonly StarterCategory[] = [
  {
    title: "Deck the Halls",
    difficulty: "medium",
    clues: [
      { clue: "This evergreen is brought indoors and covered in lights and ornaments", answer: "Christmas tree" },
      { clue: "This ring of evergreen branches is often hung on a front door", answer: "Wreath" },
      { clue: "These thin, sparkly strips are draped on branches to look like icicles", answer: "Tinsel" },
      { clue: "Tradition says you should kiss anyone standing under this hanging plant", answer: "Mistletoe" },
      { clue: "This plant from Mexico, with bright red leaves, is a favorite Christmas flower", answer: "Poinsettia" },
    ],
  },
  {
    title: "Santa's Workshop",
    difficulty: "easy",
    clues: [
      { clue: "Santa and Mrs. Claus live at this snowy spot at the top of the world", answer: "North Pole" },
      { clue: "Santa's list sorts children into naughty and this", answer: "Nice" },
      { clue: "These little helpers build the toys in Santa's workshop", answer: "Elves" },
      { clue: "In stories, Santa slides down this to deliver presents", answer: "Chimney" },
      { clue: "In Britain, Santa is often called by this two-word name", answer: "Father Christmas" },
    ],
  },
  {
    title: "Reindeer Games",
    difficulty: "medium",
    clues: [
      { clue: "Santa's reindeer pull this snow vehicle through the sky", answer: "Sleigh" },
      { clue: "The poem \"A Visit from St. Nicholas\" names this many reindeer", answer: "Eight" },
      { clue: "This reindeer shares its name with the winged god of love", answer: "Cupid" },
      { clue: "In North America, wild reindeer are known by this name", answer: "Caribou" },
      { clue: "This reindeer's name comes from the German word for thunder", answer: "Donner" },
    ],
  },
  {
    title: "Christmas Treats",
    difficulty: "easy",
    clues: [
      { clue: "Children leave milk and a plate of these out for Santa", answer: "Cookies" },
      { clue: "This red-and-white striped candy is shaped like a hook", answer: "Candy cane" },
      { clue: "Bakers build little holiday houses out of this spiced cookie", answer: "Gingerbread" },
      { clue: "This creamy holiday drink is made with milk, sugar and eggs", answer: "Eggnog" },
      { clue: "This dense cake packed with candied fruit and nuts is a famously joked-about gift", answer: "Fruitcake" },
    ],
  },
  {
    title: "Carol Corner",
    difficulty: "medium",
    clues: [
      { clue: "\"Dashing through the snow\" is the opening line of this song", answer: "Jingle Bells" },
      { clue: "\"Deck the halls with boughs of\" this prickly plant", answer: "Holly" },
      { clue: "On the first day of Christmas, my true love gave me this bird in a pear tree", answer: "Partridge" },
      { clue: "This peaceful carol was first sung in Austria in 1818", answer: "Silent Night" },
      { clue: "In \"The Twelve Days of Christmas,\" this many lords are a-leaping", answer: "Ten" },
    ],
  },
  {
    title: "Snow Day",
    difficulty: "easy",
    clues: [
      { clue: "You stack three big balls of snow to build this frosty figure", answer: "Snowman" },
      { clue: "This dome-shaped shelter is built from blocks of snow", answer: "Igloo" },
      { clue: "This is a huge mass of snow sliding down a mountainside", answer: "Avalanche" },
      { clue: "This is a heavy snowstorm with strong winds that make it hard to see", answer: "Blizzard" },
      { clue: "Most snowflakes have this many sides or points", answer: "Six" },
    ],
  },
  {
    title: "Holiday Movies",
    difficulty: "medium",
    clues: [
      { clue: "This green grump who hates Christmas was created by Dr. Seuss", answer: "The Grinch" },
      { clue: "In this 1990 movie, 8-year-old Kevin is left behind when his family flies to Paris", answer: "Home Alone" },
      { clue: "Will Ferrell plays a human raised at the North Pole in this 2003 comedy", answer: "Elf" },
      { clue: "In \"Miracle on 34th Street,\" Kris Kringle works as Santa at this New York department store", answer: "Macy's" },
      { clue: "In \"It's a Wonderful Life,\" this guardian angel helps George Bailey to earn his wings", answer: "Clarence" },
    ],
  },
  {
    title: "A Christmas Carol",
    difficulty: "medium",
    clues: [
      { clue: "This grumpy miser is famous for saying \"Bah! Humbug!\"", answer: "Ebenezer Scrooge" },
      { clue: "This English author wrote \"A Christmas Carol\" in 1843", answer: "Charles Dickens" },
      { clue: "After his old partner's visit, this many spirits come to see Scrooge", answer: "Three" },
      { clue: "This is the name of Bob Cratchit's sick young son", answer: "Tiny Tim" },
      { clue: "This was the name of Scrooge's dead business partner, who appears in chains", answer: "Jacob Marley" },
    ],
  },
  {
    title: "Christmas Around the World",
    difficulty: "hard",
    clues: [
      { clue: "In Australia, Christmas comes during this season", answer: "Summer" },
      { clue: "At Mexican holiday parties, children break open this candy-filled figure", answer: "Piñata" },
      { clue: "The custom of decorating a Christmas tree is usually traced to this European country", answer: "Germany" },
      { clue: "In Japan, many families have fried chicken from this fast-food chain at Christmas", answer: "KFC" },
      { clue: "In Italy, this kindly witch brings gifts on the night of January 5", answer: "La Befana" },
    ],
  },
  {
    title: "Under the Wrapping",
    difficulty: "medium",
    clues: [
      { clue: "This looped ribbon decoration often sits on top of a wrapped gift", answer: "Bow" },
      { clue: "Christmas stockings are traditionally hung by this", answer: "Fireplace" },
      { clue: "In this office gift swap, you don't know who drew your name", answer: "Secret Santa" },
      { clue: "In Canada and the UK, December 26 is this holiday", answer: "Boxing Day" },
      { clue: "In this gift-exchange game, named after a pale animal, players can steal each other's presents", answer: "White elephant" },
    ],
  },
  {
    title: "Christmas by the Numbers",
    difficulty: "medium",
    clues: [
      { clue: "Christmas Day falls on this date in December", answer: "25" },
      { clue: "A typical Advent calendar has this many little doors", answer: "24" },
      { clue: "New Year's Eve is this many days after Christmas Day", answer: "Six" },
      { clue: "Kwanzaa, which begins on December 26, lasts this many days", answer: "Seven" },
      { clue: "In \"The Twelve Days of Christmas,\" this many maids are a-milking", answer: "Eight" },
    ],
  },
  {
    title: "Winter Wonderland",
    difficulty: "medium",
    clues: [
      { clue: "This warm drink is often topped with marshmallows", answer: "Hot chocolate" },
      { clue: "This long knitted strip is wrapped around your neck to keep warm", answer: "Scarf" },
      { clue: "Unlike gloves, these keep all four fingers together", answer: "Mittens" },
      { clue: "This long, flat-bottomed sled has a front that curls up", answer: "Toboggan" },
      { clue: "This shortest day of the year in the Northern Hemisphere falls around December 21", answer: "Winter solstice" },
    ],
  },
];

export const CHRISTMAS_FINAL_CLUES: readonly StarterFinalClue[] = [
  {
    category: "The Real Saint Nick",
    clue: "Saint Nicholas, who inspired Santa Claus, was a bishop in what is now this country",
    answer: "Turkey",
  },
  {
    category: "Royal Traditions",
    clue: "This queen and her husband, Prince Albert, helped make Christmas trees popular in Britain",
    answer: "Queen Victoria",
  },
  {
    category: "Holiday Plants",
    clue: "The poinsettia is named after Joel Poinsett, the first U.S. ambassador to this country",
    answer: "Mexico",
  },
  {
    category: "History",
    clue: "In 1914, soldiers in this war stopped fighting on Christmas to sing carols and play soccer",
    answer: "World War I",
  },
  {
    category: "Reindeer",
    clue: "Unlike almost all other deer, female reindeer grow these too",
    answer: "Antlers",
  },
];

export const CHRISTMAS_BANK: StarterBank = {
  categories: CHRISTMAS_CATEGORIES,
  finalClues: CHRISTMAS_FINAL_CLUES,
};
