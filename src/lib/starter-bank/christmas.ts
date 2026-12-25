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
      { clue: "Tradition says you should kiss anyone standing under this hanging plant", answer: "Mistletoe" },
      { clue: "Tradition says decorations should come down by this night, January 5, the eve of Epiphany", answer: "Twelfth Night" },
      { clue: "The winter flower nicknamed the Christmas rose is not a rose at all, but a kind of this plant", answer: "Hellebore" },
    ],
  },
  {
    title: "Santa's Workshop",
    difficulty: "easy",
    clues: [
      { clue: "Santa and Mrs. Claus live at this snowy spot at the top of the world", answer: "North Pole" },
      { clue: "Santa's list sorts children into naughty and this", answer: "Nice" },
      { clue: "These little helpers build the toys in Santa's workshop", answer: "Elves" },
      { clue: "In Britain, Santa is often called by this two-word name", answer: "Father Christmas" },
      { clue: "Dutch children call St. Nicholas by this name, which gave us the words \"Santa Claus\"", answer: "Sinterklaas" },
    ],
  },
  {
    title: "Reindeer Games",
    difficulty: "medium",
    clues: [
      { clue: "Santa's reindeer pull this snow vehicle through the sky", answer: "Sleigh" },
      { clue: "The poem \"A Visit from St. Nicholas\" names this many reindeer", answer: "Eight" },
      { clue: "This reindeer shares its name with the winged god of love", answer: "Cupid" },
      { clue: "This reindeer's name comes from the German word for thunder", answer: "Donner" },
      { clue: "Rudolph first appeared in a 1939 booklet written for this American department store chain", answer: "Montgomery Ward" },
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
      { clue: "This German fruit bread, dusted with powdered sugar, is a Christmas classic", answer: "Stollen" },
    ],
  },
  {
    title: "Carol Corner",
    difficulty: "medium",
    clues: [
      { clue: "\"Dashing through the snow\" is the opening line of this song", answer: "Jingle Bells" },
      { clue: "\"Deck the halls with boughs of\" this prickly plant", answer: "Holly" },
      { clue: "On the first day of Christmas, my true love gave me this bird in a pear tree", answer: "Partridge" },
      { clue: "In a well-known carol, this good king looks out on the Feast of Stephen", answer: "Wenceslas" },
      { clue: "This composer's melody became the usual tune for \"Hark! The Herald Angels Sing\"", answer: "Felix Mendelssohn" },
    ],
  },
  {
    title: "Snow Day",
    difficulty: "easy",
    clues: [
      { clue: "You stack three big balls of snow to build this frosty figure", answer: "Snowman" },
      { clue: "This dome-shaped shelter is built from blocks of snow", answer: "Igloo" },
      { clue: "This is a huge mass of snow sliding down a mountainside", answer: "Avalanche" },
      { clue: "Most snowflakes have this many sides or points", answer: "Six" },
      { clue: "Skiers use this word for the bumps of packed snow on a slope", answer: "Moguls" },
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
      { clue: "In the 1954 film \"White Christmas,\" the big show is staged at a country inn in this state", answer: "Vermont" },
    ],
  },
  {
    title: "A Christmas Carol",
    difficulty: "medium",
    clues: [
      { clue: "This grumpy miser is famous for saying \"Bah! Humbug!\"", answer: "Ebenezer Scrooge" },
      { clue: "This English author wrote \"A Christmas Carol\" in 1843", answer: "Charles Dickens" },
      { clue: "After his old partner's visit, this many spirits come to see Scrooge", answer: "Three" },
      { clue: "This was the name of Scrooge's dead business partner, who appears in chains", answer: "Jacob Marley" },
      { clue: "This jolly merchant threw a lively Christmas Eve party when he had two young apprentices", answer: "Fezziwig" },
    ],
  },
  {
    title: "Christmas Around the World",
    difficulty: "hard",
    clues: [
      { clue: "In Australia, Christmas comes during this season", answer: "Summer" },
      { clue: "At Mexican holiday parties, children break open this candy-filled figure", answer: "Piñata" },
      { clue: "The custom of decorating a Christmas tree is usually traced to this European country", answer: "Germany" },
      { clue: "In Italy, this kindly witch brings gifts on the night of January 5", answer: "La Befana" },
      { clue: "In Iceland, thirteen mischievous figures visit one by one before Christmas. In English they are called this", answer: "Yule Lads" },
    ],
  },
  {
    title: "Under the Wrapping",
    difficulty: "medium",
    clues: [
      { clue: "This looped ribbon decoration often sits on top of a wrapped gift", answer: "Bow" },
      { clue: "Christmas stockings are traditionally hung by this", answer: "Fireplace" },
      { clue: "In this office gift swap, you don't know who drew your name", answer: "Secret Santa" },
      { clue: "In this gift-exchange game, named after a pale animal, players can steal each other's presents", answer: "White elephant" },
      { clue: "In 1917 the brothers behind this greeting card company began selling envelope liners as gift wrap", answer: "Hallmark" },
    ],
  },
  {
    title: "Christmas by the Numbers",
    difficulty: "medium",
    clues: [
      { clue: "Christmas Day falls on this date in December", answer: "25" },
      { clue: "A typical Advent calendar has this many little doors", answer: "24" },
      { clue: "New Year's Eve is this many days after Christmas Day", answer: "Six" },
      { clue: "Christmas Day comes this many days after Halloween", answer: "55" },
      { clue: "Counting every repeat, \"The Twelve Days of Christmas\" hands out this many gifts in total", answer: "364" },
    ],
  },
  {
    title: "Winter Wonderland",
    difficulty: "medium",
    clues: [
      { clue: "This warm drink is often topped with marshmallows", answer: "Hot chocolate" },
      { clue: "This long knitted strip is wrapped around your neck to keep warm", answer: "Scarf" },
      { clue: "Unlike gloves, these keep all four fingers together", answer: "Mittens" },
      { clue: "This winter sport combines cross-country skiing with rifle shooting", answer: "Biathlon" },
      { clue: "In this Olympic sliding sport, racers hurtle down an icy track head first on a small sled", answer: "Skeleton" },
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
