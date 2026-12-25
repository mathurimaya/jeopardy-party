/**
 * The baby shower pack: a separate set of starter categories for baby showers.
 * There are 12 categories, enough for a full two-round board of only baby
 * shower categories, plus baby shower Final Round clues. The theme is hidden
 * from new choices and kept so games that already use it load and rebuild
 * (see packs.ts).
 *
 * Same rules as the regular bank: five clues per category, easiest to hardest,
 * original wording, and nothing that stops being true after the party.
 * Mathuri reviews this content before it is played
 * (see docs/starter-clue-bank-review.md).
 */
import type { StarterBank, StarterCategory, StarterFinalClue } from "./types";

export const BABY_SHOWER_CATEGORIES: readonly StarterCategory[] = [
  {
    title: "Baby Basics",
    difficulty: "easy",
    clues: [
      { clue: "Babies drink milk from this container with a rubber nipple on top", answer: "Bottle" },
      { clue: "This small rubber piece is sucked on to calm a fussy baby", answer: "Pacifier" },
      { clue: "This is a baby's bed, with tall bars on the sides", answer: "Crib" },
      { clue: "This one-piece baby outfit snaps shut at the bottom", answer: "Onesie" },
      { clue: "In Britain, a baby carriage is often called by this short name", answer: "Pram" },
    ],
  },
  {
    title: "Baby Animals",
    difficulty: "easy",
    clues: [
      { clue: "A baby dog is called this", answer: "Puppy" },
      { clue: "A baby cow is called this", answer: "Calf" },
      { clue: "A baby kangaroo, carried in its mother's pouch, is called this", answer: "Joey" },
      { clue: "A baby goat is called this, which is also a word for a child", answer: "Kid" },
      { clue: "A baby swan is called this", answer: "Cygnet" },
    ],
  },
  {
    title: "Nursery Rhymes",
    difficulty: "easy",
    clues: [
      { clue: "Mary had a little one of these, whose fleece was white as snow", answer: "Lamb" },
      { clue: "Jack and Jill went up this to fetch a pail of water", answer: "Hill" },
      { clue: "Humpty Dumpty sat on this and had a great fall", answer: "Wall" },
      { clue: "Little Miss Muffet ran away from this eight-legged visitor", answer: "Spider" },
      { clue: "In \"Hey Diddle Diddle\", the cow jumped over this", answer: "Moon" },
    ],
  },
  {
    title: "Shower Party",
    difficulty: "easy",
    clues: [
      { clue: "Guests at a baby shower bring these, wrapped in pretty paper", answer: "Gifts" },
      { clue: "Pink and this color are the classic shades for baby decorations", answer: "Blue" },
      { clue: "This popular centerpiece looks like a tiered cake but is made of rolled-up diapers", answer: "Diaper cake" },
      { clue: "A party where parents reveal whether the baby is a boy or a girl is called this", answer: "Gender reveal" },
      { clue: "In a classic shower game, guests who say this one word lose their clothespin", answer: "Baby" },
    ],
  },
  {
    title: "Name Game",
    difficulty: "medium",
    clues: [
      { clue: "A short, friendly name used instead of your full name is called this", answer: "Nickname" },
      { clue: "This is the name that sits between a first name and a last name", answer: "Middle name" },
      { clue: "A son named after his father often adds this word after his name", answer: "Junior" },
      { clue: "This is another word for a last name or family name", answer: "Surname" },
      { clue: "This term is used for a woman's last name before she marries", answer: "Maiden name" },
    ],
  },
  {
    title: "Cartoon Babies",
    difficulty: "medium",
    clues: [
      { clue: "On The Simpsons, this baby always has a pacifier", answer: "Maggie" },
      { clue: "Peppa Pig has a little brother with this name", answer: "George" },
      { clue: "This hit kids' song about a family of sea creatures goes \"doo doo doo doo doo doo\"", answer: "Baby Shark" },
      { clue: "In The Incredibles, this baby has many surprising superpowers", answer: "Jack-Jack" },
      { clue: "In Rugrats, this brave baby carries a screwdriver and leads the gang", answer: "Tommy Pickles" },
    ],
  },
  {
    title: "Storybook Babies",
    difficulty: "medium",
    clues: [
      { clue: "This baby elephant with enormous ears learns to fly", answer: "Dumbo" },
      { clue: "This tiny girl, no bigger than a thumb, stars in a fairy tale named after her", answer: "Thumbelina" },
      { clue: "This boy who never grows up lives in Neverland", answer: "Peter Pan" },
      { clue: "In The Jungle Book, this boy is raised by wolves", answer: "Mowgli" },
      { clue: "This boy, raised by apes in the jungle, swings from vines", answer: "Tarzan" },
    ],
  },
  {
    title: "Sweet Dreams",
    difficulty: "medium",
    clues: [
      { clue: "This stuffed bear is named after President Theodore Roosevelt", answer: "Teddy bear" },
      { clue: "Counting these woolly jumping animals is said to help you fall asleep", answer: "Sheep" },
      { clue: "A soft cloth that a child holds to feel safe at bedtime has this two-word name", answer: "Security blanket" },
      { clue: "Hung above a crib, this toy with dangling shapes often plays music", answer: "Mobile" },
      { clue: "In folklore, this character sprinkles sand in children's eyes to bring sleep", answer: "Sandman" },
    ],
  },
  {
    title: "Lullaby Land",
    difficulty: "medium",
    clues: [
      { clue: "\"Twinkle, Twinkle, Little ...\" what?", answer: "Star" },
      { clue: "In \"Rock-a-Bye Baby\", the cradle sits at the top of this", answer: "Treetop" },
      { clue: "In \"Hush, Little Baby\", Papa promises to buy a baby this songbird", answer: "Mockingbird" },
      { clue: "In \"Hush, Little Baby\", if the mockingbird won't sing, Papa buys this piece of jewelry", answer: "Diamond ring" },
      { clue: "This German composer wrote the famous lullaby that begins \"Lullaby and goodnight\"", answer: "Brahms" },
    ],
  },
  {
    title: "Multiples",
    difficulty: "medium",
    clues: [
      { clue: "Two babies born to the same mother at the same time are called this", answer: "Twins" },
      { clue: "Three babies born together are called this", answer: "Triplets" },
      { clue: "Four babies born together are called this", answer: "Quadruplets" },
      { clue: "Five babies born together are called this", answer: "Quintuplets" },
      { clue: "Twins who come from a single egg and look alike are called this", answer: "Identical twins" },
    ],
  },
  {
    title: "Baby Science",
    difficulty: "hard",
    clues: [
      { clue: "Most children have this many baby teeth by age three", answer: "20" },
      { clue: "Before birth, a baby floats in this protective fluid", answer: "Amniotic fluid" },
      { clue: "This cord connects a baby to its mother before birth", answer: "Umbilical cord" },
      { clue: "The soft spot on top of a newborn's head has this name", answer: "Fontanelle" },
      { clue: "Babies are born with around 300 bones, but adults have this many after some fuse together", answer: "206" },
    ],
  },
  {
    title: "Baby Talk Abroad",
    difficulty: "hard",
    clues: [
      { clue: "In Italian, a baby is called this", answer: "Bambino" },
      { clue: "In German, \"Kindergarten\" means a garden for these", answer: "Children" },
      { clue: "In French, a \"berceuse\" is this kind of soothing song", answer: "Lullaby" },
      { clue: "In Spanish, a \"cuna\" is the piece of furniture where a baby sleeps, which is this", answer: "Crib" },
      { clue: "In Spanish, \"abuela\" means this family member", answer: "Grandmother" },
    ],
  },
];

export const BABY_SHOWER_FINAL_CLUES: readonly StarterFinalClue[] = [
  {
    category: "Delivery Service",
    clue: "In folklore, this large wading bird is said to deliver newborn babies to their parents",
    answer: "Stork",
  },
  {
    category: "Newborn Firsts",
    clue: "A newborn's first cry helps fill the lungs with this gas from the air",
    answer: "Oxygen",
  },
  {
    category: "Same Tune",
    clue: "\"Twinkle, Twinkle, Little Star\" uses the same tune as this song that teaches the letters",
    answer: "The alphabet song",
  },
  {
    category: "Baby Animals",
    clue: "A baby owl is called this",
    answer: "Owlet",
  },
  {
    category: "Pat-a-Cake",
    clue: "In the nursery rhyme, you mark the baker's cake with this letter",
    answer: "B",
  },
];

export const BABY_SHOWER_BANK: StarterBank = {
  categories: BABY_SHOWER_CATEGORIES,
  finalClues: BABY_SHOWER_FINAL_CLUES,
};
