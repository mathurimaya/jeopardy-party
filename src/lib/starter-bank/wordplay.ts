/**
 * Wordplay categories: every answer follows a word rule. Four end with the
 * letter Y, four start with the letter named in the title, four are Before &
 * After (two phrases joined on the word they share), four are Rhyme Time
 * (a two-word rhyme) and four are Hidden in the Quote (the answer is spelled
 * out across the letters of a quoted phrase). They join the regular pack (see packs.ts).
 *
 * Same rules as the rest of the bank: five clues per category, easiest to
 * hardest, original wording, and nothing that stops being true after the
 * party. Mathuri reviews this content before it is played
 * (see docs/starter-clue-bank-review.md).
 */
import type { StarterCategory } from "./types";

export const WORDPLAY_CATEGORIES: readonly StarterCategory[] = [
  {
    title: "Y Not? Animals",
    difficulty: "easy",
    format: "ends-with-y",
    clues: [
      { clue: "This playful primate swings through trees and loves bananas", answer: "Monkey" },
      { clue: "This large bird is the traditional main dish at a Thanksgiving dinner", answer: "Turkey" },
      { clue: "A baby dog is called this", answer: "Puppy" },
      { clue: "This small yellow songbird shares its name with a group of islands off the coast of Africa", answer: "Canary" },
      { clue: "This bird of prey that plunges into water to catch fish is nicknamed the fish hawk", answer: "Osprey" },
    ],
  },
  {
    title: "Y Not? Tasty Words",
    difficulty: "medium",
    format: "ends-with-y",
    clues: [
      { clue: "Bees make this sweet, golden syrup", answer: "Honey" },
      { clue: "Lollipops and gummy bears are both this kind of sweet treat", answer: "Candy" },
      { clue: "This small red fruit sits on top of an ice cream sundae", answer: "Cherry" },
      { clue: "This sweet-and-spicy condiment from India is often made with mango", answer: "Chutney" },
      { clue: "The roasted root of this plant is used as a coffee substitute, famously in New Orleans", answer: "Chicory" },
    ],
  },
  {
    title: "Y Not? Countries",
    difficulty: "medium",
    format: "ends-with-y",
    clues: [
      { clue: "This country shaped like a boot is famous for pizza and pasta", answer: "Italy" },
      { clue: "This Scandinavian country is known for its fjords and its capital, Oslo", answer: "Norway" },
      { clue: "This European country is famous for Oktoberfest and the Black Forest", answer: "Germany" },
      { clue: "This South American country has Montevideo as its capital and borders Argentina and Brazil", answer: "Uruguay" },
      { clue: "This landlocked South American country has Asunción as its capital", answer: "Paraguay" },
    ],
  },
  {
    title: "Y Not? Around the House",
    difficulty: "medium",
    format: "ends-with-y",
    clues: [
      { clue: "You can borrow books for free from this public building", answer: "Library" },
      { clue: "This small platform with a railing sticks out from an upstairs wall", answer: "Balcony" },
      { clue: "This brick or stone structure carries smoke up and out of a fireplace", answer: "Chimney" },
      { clue: "This heavy woven picture is hung on a wall as decoration", answer: "Tapestry" },
      { clue: "In grand old houses, this small room off the kitchen was where the dishes were washed", answer: "Scullery" },
    ],
  },
  {
    title: "B Is for... Anything",
    difficulty: "easy",
    format: "starts-with-letter",
    clues: [
      { clue: "This long yellow fruit is peeled before you eat it", answer: "Banana" },
      { clue: "This buzzing, striped insect makes honey", answer: "Bee" },
      { clue: "A teddy is a toy version of this furry animal", answer: "Bear" },
      { clue: "A famous wall once divided this German capital in two", answer: "Berlin" },
      { clue: "This African tree with a hugely thick trunk can store water inside it", answer: "Baobab" },
    ],
  },
  {
    title: "S Is for... Anything",
    difficulty: "medium",
    format: "starts-with-letter",
    clues: [
      { clue: "This star at the center of our solar system warms the Earth", answer: "Sun" },
      { clue: "This long reptile has no legs and slithers along the ground", answer: "Snake" },
      { clue: "Madrid is the capital of this European country", answer: "Spain" },
      { clue: "This Italian island is the largest island in the Mediterranean Sea", answer: "Sicily" },
      { clue: "Sailors used this instrument to measure the angle of a star above the horizon", answer: "Sextant" },
    ],
  },
  {
    title: "M Is for... Anything",
    difficulty: "medium",
    format: "starts-with-letter",
    clues: [
      { clue: "In cartoons, this small squeaky rodent loves cheese", answer: "Mouse" },
      { clue: "This rusty-red planet is fourth from the Sun", answer: "Mars" },
      { clue: "This South Dakota mountain has the faces of four U.S. presidents carved into it", answer: "Mount Rushmore" },
      { clue: "Lemurs live on this large island country off the southeast coast of Africa", answer: "Madagascar" },
      { clue: "The extinct dodo lived only on this Indian Ocean island", answer: "Mauritius" },
    ],
  },
  {
    title: "T Is for... Anything",
    difficulty: "easy",
    format: "starts-with-letter",
    clues: [
      { clue: "This big cat has orange fur with black stripes", answer: "Tiger" },
      { clue: "This red fruit is often mistaken for a vegetable and is the base of ketchup", answer: "Tomato" },
      { clue: "This city is the capital of Japan", answer: "Tokyo" },
      { clue: "This is the name for a set of three connected books or films", answer: "Trilogy" },
      { clue: "This city in Mali was a famous center of learning, and its name now means somewhere very far away", answer: "Timbuktu" },
    ],
  },
  {
    title: "Before & After: Snack Attack",
    difficulty: "easy",
    format: "before-and-after",
    clues: [
      { clue: "A spread made from ground nuts meets a colorful insect with big wings", answer: "Peanut Butterfly" },
      { clue: "A ballpark food served in a bun meets the little house where a pet pooch sleeps", answer: "Hot Doghouse" },
      { clue: "A frozen dessert scooped into a cone meets the soft spread for a bagel", answer: "Ice Cream Cheese" },
      { clue: "A classic dessert with a lattice crust meets a circle graph split into slices", answer: "Apple Pie Chart" },
      { clue: "The small, tart citrus fruit in a famous Florida pie meets the center of public attention", answer: "Key Limelight" },
    ],
  },
  {
    title: "Before & After: Around Town",
    difficulty: "medium",
    format: "before-and-after",
    clues: [
      { clue: "Where you wait for a city bus meets the red, eight-sided sign at a corner", answer: "Bus Stop Sign" },
      { clue: "Where you mail letters meets a desk seat that swivels", answer: "Post Office Chair" },
      { clue: "A red emergency vehicle with a ladder meets a highway rest area for big rigs", answer: "Fire Truck Stop" },
      { clue: "The red, yellow and green signal at an intersection meets a coastal tower that guides ships", answer: "Traffic Lighthouse" },
      { clue: "The building where a judge hears cases meets a sentence that keeps you from leaving home", answer: "Courthouse Arrest" },
    ],
  },
  {
    title: "Before & After: Animal Mashups",
    difficulty: "medium",
    format: "before-and-after",
    clues: [
      { clue: "This white Arctic animal meets a big, squeezing embrace", answer: "Polar Bear Hug" },
      { clue: "A whiskered fish of rivers and lakes meets breaded frozen fingers of seafood", answer: "Catfish Sticks" },
      { clue: "A wrinkly, flat-faced dog breed meets a vehicle pulled across the snow by huskies", answer: "Bulldog Sled" },
      { clue: "A tiny fish whose father carries the babies meets the U-shaped iron nailed to a hoof", answer: "Seahorseshoe" },
      { clue: "The big cat also called a cougar meets the biggest portion when something is divided up", answer: "Mountain Lion's Share" },
    ],
  },
  {
    title: "Before & After: Famous Names",
    difficulty: "hard",
    format: "before-and-after",
    clues: [
      { clue: "The copper lady in New York Harbor meets the cracked bell in Philadelphia", answer: "Statue of Liberty Bell" },
      { clue: "The explorer who sailed for Spain in 1492 meets the October holiday named after him", answer: "Christopher Columbus Day" },
      { clue: "The Italian artist who painted The Last Supper meets Dan Brown's 2003 mystery novel", answer: "Leonardo da Vinci Code" },
      { clue: "The film star who became Princess of Monaco meets the first winner of \"American Idol\"", answer: "Grace Kelly Clarkson" },
      { clue: "The author of \"The Call of the Wild\" meets the crossing that keeps falling down in a nursery rhyme", answer: "Jack London Bridge" },
    ],
  },
  {
    title: "Rhyme Time: Starter Rhymes",
    difficulty: "easy",
    format: "rhyme-time",
    clues: [
      { clue: "A large pink farm animal that oinks", answer: "Big Pig" },
      { clue: "A chubby kitty", answer: "Fat Cat" },
      { clue: "A happy father", answer: "Glad Dad" },
      { clue: "A cozy, comfortable carpet", answer: "Snug Rug" },
      { clue: "Identical twins who are both up to mischief", answer: "Double Trouble" },
    ],
  },
  {
    title: "Rhyme Time: Silly Pairs",
    difficulty: "medium",
    format: "rhyme-time",
    clues: [
      { clue: "A comical rabbit", answer: "Funny Bunny" },
      { clue: "A celebrity's automobile", answer: "Star Car" },
      { clue: "The strength of blossoms", answer: "Flower Power" },
      { clue: "A robber who steals only steaks", answer: "Beef Thief" },
      { clue: "A preacher with evil plans", answer: "Sinister Minister" },
    ],
  },
  {
    title: "Rhyme Time: Animal Rhymes",
    difficulty: "medium",
    format: "rhyme-time",
    clues: [
      { clue: "A ship for a billy or a nanny", answer: "Goat Boat" },
      { clue: "Where a rodent lives", answer: "Mouse House" },
      { clue: "Dinner for a flipper-footed animal that barks", answer: "Seal Meal" },
      { clue: "A big fuss made by a woolly animal from the Andes", answer: "Llama Drama" },
      { clue: "The last car on a train, reserved for a giant antlered animal", answer: "Moose Caboose" },
    ],
  },
  {
    title: "Rhyme Time: Brain Benders",
    difficulty: "hard",
    format: "rhyme-time",
    clues: [
      { clue: "A spirit who throws the party", answer: "Ghost Host" },
      { clue: "A fake small horse", answer: "Phony Pony" },
      { clue: "A courtroom official's chocolate candy", answer: "Judge Fudge" },
      { clue: "A feeling that comes from the sea", answer: "Ocean Emotion" },
      { clue: "A diary that gets written only after dark", answer: "Nocturnal Journal" },
    ],
  },
  {
    title: "Hidden Animal in the Quote",
    difficulty: "easy",
    format: "hidden-words",
    clues: [
      { clue: "A pet that purrs hides in \"Look in the magic attic\"", answer: "Cat" },
      { clue: "A pet that barks hides in \"My hairdo got wet\"", answer: "Dog" },
      { clue: "A farm animal that moos hides in \"We love taco Wednesday\"", answer: "Cow" },
      { clue: "A striped jungle hunter hides in \"Spray the anti-germ soap\"", answer: "Tiger" },
      { clue: "A desert animal with humps hides in \"Grandma came late\"", answer: "Camel" },
    ],
  },
  {
    title: "Hidden Fruit in the Quote",
    difficulty: "medium",
    format: "hidden-words",
    clues: [
      { clue: "A green or yellow fruit shaped like a bell hides in \"I hope Ariel wins\"", answer: "Pear" },
      { clue: "A sour green citrus fruit hides in \"Will I meet you there?\"", answer: "Lime" },
      { clue: "A fuzzy brown fruit with green insides hides in \"Let's ski with Grandma\"", answer: "Kiwi" },
      { clue: "A fruit hides in \"Tell me long stories\"", answer: "Melon" },
      { clue: "A fruit hides in \"Grandpa, pay attention\"", answer: "Papaya" },
    ],
  },
  {
    title: "Hidden Color in the Quote",
    difficulty: "medium",
    format: "hidden-words",
    clues: [
      { clue: "The color of a ripe tomato hides in \"Sand the bar edges\"", answer: "Red" },
      { clue: "The color of a light suntan hides in \"We pet animals at the farm\"", answer: "Tan" },
      { clue: "The color of a flamingo hides in \"Hop in, Kim!\"", answer: "Pink" },
      { clue: "A color hides in \"Write all of it down\"", answer: "Teal" },
      { clue: "A color hides in \"Jo lives here\"", answer: "Olive" },
    ],
  },
  {
    title: "Hidden Body Part in the Quote",
    difficulty: "hard",
    format: "hidden-words",
    clues: [
      { clue: "You walk on two of these, hidden in \"a pale gray coat\"", answer: "Leg" },
      { clue: "This joins your shoulder to your hand, hidden in \"Call a car mechanic\"", answer: "Arm" },
      { clue: "This sits below your mouth, hidden in \"a beach in summer\"", answer: "Chin" },
      { clue: "A body part hides in \"Watch the camel bow\"", answer: "Elbow" },
      { clue: "A body part hides in \"It's pine wood\"", answer: "Spine" },
    ],
  },
];
