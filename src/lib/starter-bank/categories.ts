/**
 * The starter clue bank: original categories that new games are filled from
 * at random. Each category has five clues ordered easiest to hardest, pitched
 * a little easier than the TV show. Mathuri reviews this content before it is
 * played (see docs/starter-clue-bank-review.md).
 *
 * Bump STARTER_BANK_VERSION whenever the content changes, so a reviewed
 * version can be told apart from an edited one.
 */
import type { StarterBank, StarterCategory, StarterFinalClue } from "./types";

export const STARTER_BANK_VERSION = 3;

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  {
    title: "Animal Kingdom",
    difficulty: "easy",
    clues: [
      { clue: "This black-and-white bear from China eats mostly bamboo", answer: "Giant panda" },
      { clue: "This spotted big cat is the fastest animal on land", answer: "Cheetah" },
      { clue: "A baby kangaroo is called this", answer: "Joey" },
      { clue: "This is the only mammal that can truly fly", answer: "Bat" },
      { clue: "A group of these black birds is called a murder", answer: "Crows" },
    ],
  },
  {
    title: "Out of This World",
    difficulty: "medium",
    clues: [
      { clue: "The planet we all live on", answer: "Earth" },
      { clue: "This planet is known as the Red Planet", answer: "Mars" },
      { clue: "This is the largest planet in our solar system", answer: "Jupiter" },
      { clue: "Our solar system is part of this spiral galaxy", answer: "The Milky Way" },
      { clue: "Thanks to its thick, heat-trapping clouds, this planet is the hottest in our solar system", answer: "Venus" },
    ],
  },
  {
    title: "Kitchen Table",
    difficulty: "easy",
    clues: [
      { clue: "This green fruit is the main ingredient in guacamole", answer: "Avocado" },
      { clue: "This Italian dish is flat dough baked with tomato sauce and cheese", answer: "Pizza" },
      { clue: "This Japanese dish pairs vinegared rice with fish or vegetables", answer: "Sushi" },
      { clue: "Hummus is made mainly from these legumes", answer: "Chickpeas" },
      { clue: "This bright yellow spice gives many curries their color", answer: "Turmeric" },
    ],
  },
  {
    title: "World Capitals",
    difficulty: "hard",
    clues: [
      { clue: "The Eiffel Tower stands in this capital city", answer: "Paris" },
      { clue: "This city is the capital of Japan", answer: "Tokyo" },
      { clue: "Not Toronto: this city is the capital of Canada", answer: "Ottawa" },
      { clue: "Not Sydney: this city is the capital of Australia", answer: "Canberra" },
      { clue: "Not Istanbul: this city is the capital of Turkey", answer: "Ankara" },
    ],
  },
  {
    title: "The Human Body",
    difficulty: "medium",
    clues: [
      { clue: "This organ pumps blood around your body", answer: "Heart" },
      { clue: "This is the largest organ of the human body", answer: "Skin" },
      { clue: "An adult human skeleton has this many bones", answer: "206" },
      { clue: "This is the medical name for the kneecap", answer: "Patella" },
      { clue: "The smallest bone in the body, it sits in the middle ear and is named for a riding stirrup", answer: "Stapes" },
    ],
  },
  {
    title: "Color Wheel",
    difficulty: "easy",
    clues: [
      { clue: "Mix blue and yellow paint to get this color", answer: "Green" },
      { clue: "Mix red and white paint to get this color", answer: "Pink" },
      { clue: "The three traditional primary colors of paint", answer: "Red, yellow and blue" },
      { clue: "This color sits opposite orange on the color wheel", answer: "Blue" },
      { clue: "This color, named for a gemstone, is a blend of blue and green", answer: "Turquoise" },
    ],
  },
  {
    title: "Name That Instrument",
    difficulty: "medium",
    clues: [
      { clue: "This instrument usually has 88 black and white keys", answer: "Piano" },
      { clue: "You strum the six strings of this instrument", answer: "Guitar" },
      { clue: "This string instrument is tucked under the chin and played with a bow", answer: "Violin" },
      { clue: "This brass instrument changes notes with a long sliding tube", answer: "Trombone" },
      { clue: "This double-reed woodwind usually gives the note the orchestra tunes to", answer: "Oboe" },
    ],
  },
  {
    title: "Game On",
    difficulty: "medium",
    clues: [
      { clue: "Teams score touchdowns in this sport", answer: "American football" },
      { clue: "Love, deuce and advantage are scores in this racket sport", answer: "Tennis" },
      { clue: "A soccer team has this many players on the field at once", answer: "11" },
      { clue: "In golf, finishing a hole one stroke under par earns you this bird", answer: "Birdie" },
      { clue: "Three goals by one player in a single game is called this", answer: "Hat trick" },
    ],
  },
  {
    title: "Once Upon a Time",
    difficulty: "medium",
    clues: [
      { clue: "This girl tried the porridge, chairs and beds of three bears", answer: "Goldilocks" },
      { clue: "She left a glass slipper behind at the royal ball", answer: "Cinderella" },
      { clue: "This brother and sister found a house made of gingerbread", answer: "Hansel and Gretel" },
      { clue: "Locked in a tower, she let down her very long hair", answer: "Rapunzel" },
      { clue: "This little man spun straw into gold, then dared the queen to guess his name", answer: "Rumpelstiltskin" },
    ],
  },
  {
    title: "Around the World",
    difficulty: "medium",
    clues: [
      { clue: "This is the largest ocean on Earth", answer: "Pacific Ocean" },
      { clue: "This European country is shaped like a boot", answer: "Italy" },
      { clue: "This is the tallest mountain above sea level", answer: "Mount Everest" },
      { clue: "This long river flows north through Egypt to the Mediterranean Sea", answer: "Nile" },
      { clue: "This is the largest hot desert in the world", answer: "Sahara" },
    ],
  },
  {
    title: "Bright Ideas",
    difficulty: "medium",
    clues: [
      { clue: "Thomas Edison made a long-lasting version of this glowing invention", answer: "Light bulb" },
      { clue: "Alexander Graham Bell is credited with inventing this device", answer: "Telephone" },
      { clue: "In 1903 the Wright brothers made the first powered flight in one of these", answer: "Airplane" },
      { clue: "Johannes Gutenberg's invention that made books much cheaper to produce", answer: "Printing press" },
      { clue: "James Watt improved this engine, which powered the Industrial Revolution", answer: "Steam engine" },
    ],
  },
  {
    title: "At the Movies",
    difficulty: "medium",
    clues: [
      { clue: "A cowboy doll named Woody stars in this animated film", answer: "Toy Story" },
      { clue: "A clownfish dad crosses the ocean to find his son in this film", answer: "Finding Nemo" },
      { clue: "A boy wizard with a lightning-bolt scar goes to Hogwarts", answer: "Harry Potter" },
      { clue: "This 1997 film is about a giant ship that hit an iceberg", answer: "Titanic" },
      { clue: "A great white shark terrorizes a beach town in this 1975 thriller", answer: "Jaws" },
    ],
  },
  {
    title: "Bookshelf",
    difficulty: "medium",
    clues: [
      { clue: "Dr. Seuss wrote about this cat in a tall striped hat", answer: "The Cat in the Hat" },
      { clue: "This playwright wrote Romeo and Juliet", answer: "William Shakespeare" },
      { clue: "This doctor is Sherlock Holmes's friend and partner", answer: "Dr. Watson" },
      { clue: "She wrote Pride and Prejudice", answer: "Jane Austen" },
      { clue: "In Moby-Dick, this captain hunts the white whale", answer: "Captain Ahab" },
    ],
  },
  {
    title: "By the Numbers",
    difficulty: "medium",
    clues: [
      { clue: "A triangle has this many sides", answer: "3" },
      { clue: "A hexagon has this many sides", answer: "6" },
      { clue: "A baker's dozen is this many", answer: "13" },
      { clue: "A right angle measures this many degrees", answer: "90" },
      { clue: "Rounded to two decimal places, pi is this number", answer: "3.14" },
    ],
  },
  {
    title: "Under the Weather",
    difficulty: "medium",
    clues: [
      { clue: "This colorful arc can appear when the sun shines after rain", answer: "Rainbow" },
      { clue: "Balls of ice that fall from storm clouds", answer: "Hail" },
      { clue: "A spinning column of air that reaches down from a storm to the ground", answer: "Tornado" },
      { clue: "This instrument measures air pressure to help forecast the weather", answer: "Barometer" },
      { clue: "These puffy, cotton-ball clouds often appear on fair days", answer: "Cumulus" },
    ],
  },
  {
    title: "Holiday Cheer",
    difficulty: "medium",
    clues: [
      { clue: "On this holiday people carve jack-o'-lanterns and go trick-or-treating", answer: "Halloween" },
      { clue: "This reindeer's shiny red nose lit the way for Santa's sleigh", answer: "Rudolph" },
      { clue: "This Jewish festival of lights lasts eight nights", answer: "Hanukkah" },
      { clue: "Groundhog Day falls in this month", answer: "February" },
      { clue: "Celebrated on November 1 and 2, this Mexican holiday honors loved ones who have died", answer: "Day of the Dead" },
    ],
  },
  {
    title: "Say What?",
    difficulty: "medium",
    clues: [
      { clue: "\"Hola\" means hello in this language", answer: "Spanish" },
      { clue: "\"Merci\" means thank you in this language", answer: "French" },
      { clue: "\"Arigato\" means thank you in this language", answer: "Japanese" },
      { clue: "\"Danke\" means thank you in this language", answer: "German" },
      { clue: "More people speak this as their first language than any other", answer: "Mandarin Chinese" },
    ],
  },
  {
    title: "Prehistoric Pals",
    difficulty: "easy",
    clues: [
      { clue: "This huge meat-eating dinosaur, whose name means tyrant lizard king, had tiny arms", answer: "Tyrannosaurus rex" },
      { clue: "This plant-eating dinosaur had three horns on its face", answer: "Triceratops" },
      { clue: "This shaggy relative of the elephant lived during the Ice Age", answer: "Woolly mammoth" },
      { clue: "This dinosaur had bony plates along its back and a spiked tail", answer: "Stegosaurus" },
      { clue: "These flying reptiles lived alongside the dinosaurs but were not dinosaurs", answer: "Pterosaurs" },
    ],
  },
  {
    title: "Under the Sea",
    difficulty: "easy",
    clues: [
      { clue: "This sea creature is shaped like a star and usually has five arms", answer: "Starfish" },
      { clue: "This eight-armed sea creature can squirt ink", answer: "Octopus" },
      { clue: "This is the largest animal ever known to have lived", answer: "Blue whale" },
      { clue: "Reefs are built by tiny animals called this", answer: "Coral" },
      { clue: "This is the world's largest coral reef system, off the coast of Australia", answer: "Great Barrier Reef" },
    ],
  },
  {
    title: "Art Class",
    difficulty: "medium",
    clues: [
      { clue: "Leonardo da Vinci painted this portrait of a woman with a famous smile", answer: "Mona Lisa" },
      { clue: "This Dutch painter created The Starry Night", answer: "Vincent van Gogh" },
      { clue: "Michelangelo painted the ceiling of this chapel in Vatican City", answer: "Sistine Chapel" },
      { clue: "This Spanish artist is famous for painting melting clocks", answer: "Salvador Dalí" },
      { clue: "Pablo Picasso helped start this art style built from geometric shapes", answer: "Cubism" },
    ],
  },
  {
    title: "State Lines",
    difficulty: "medium",
    clues: [
      { clue: "This US state is made up of islands in the Pacific Ocean", answer: "Hawaii" },
      { clue: "This is the largest US state by area", answer: "Alaska" },
      { clue: "The Golden Gate Bridge is in this California city", answer: "San Francisco" },
      { clue: "The Grand Canyon is in this state", answer: "Arizona" },
      { clue: "This is the only US state whose name has just one syllable", answer: "Maine" },
    ],
  },
  {
    title: "Word Play",
    difficulty: "hard",
    clues: [
      { clue: "This word is the opposite of hot", answer: "Cold" },
      { clue: "A word like \"racecar\" that reads the same backward and forward", answer: "Palindrome" },
      { clue: "A word made by rearranging the letters of another, like \"listen\" and \"silent\"", answer: "Anagram" },
      { clue: "Words like \"pair\" and \"pear\" that sound the same but mean different things", answer: "Homophones" },
      { clue: "Words like \"buzz\" and \"sizzle\" that sound like what they describe", answer: "Onomatopoeia" },
    ],
  },
  {
    title: "Lab Coat",
    difficulty: "medium",
    clues: [
      { clue: "H2O is the chemical formula for this", answer: "Water" },
      { clue: "This force keeps our feet on the ground", answer: "Gravity" },
      { clue: "Plants take in this gas from the air to make food", answer: "Carbon dioxide" },
      { clue: "Au is the chemical symbol for this precious metal", answer: "Gold" },
      { clue: "This is the name for the center of an atom", answer: "Nucleus" },
    ],
  },
  {
    title: "Game Night",
    difficulty: "medium",
    clues: [
      { clue: "In this board game you win by saying \"checkmate\"", answer: "Chess" },
      { clue: "A standard deck of cards, without jokers, has this many cards", answer: "52" },
      { clue: "This chess piece moves in an L shape", answer: "Knight" },
      { clue: "A chessboard has this many squares", answer: "64" },
      { clue: "Add up every number on a standard six-sided die and you get this", answer: "21" },
    ],
  },
  {
    title: "Produce Aisle",
    difficulty: "easy",
    clues: [
      { clue: "One of these a day is said to keep the doctor away", answer: "Apple" },
      { clue: "Rabbits are famous for munching this orange vegetable", answer: "Carrot" },
      { clue: "A dried grape is called this", answer: "Raisin" },
      { clue: "This red fruit wears its seeds on the outside", answer: "Strawberry" },
      { clue: "Botanically a fruit but cooked as a vegetable, it is the base of ketchup", answer: "Tomato" },
    ],
  },
  {
    title: "Ancient Times",
    difficulty: "hard",
    clues: [
      { clue: "The pyramids of Egypt were built as tombs for these rulers", answer: "Pharaohs" },
      { clue: "This very long wall was built across northern China", answer: "Great Wall of China" },
      { clue: "The ancient Romans spoke this language", answer: "Latin" },
      { clue: "The Parthenon sits on a hill above this Greek city", answer: "Athens" },
      { clue: "He was the first emperor of Rome", answer: "Augustus" },
    ],
  },
  {
    title: "On the Move",
    difficulty: "medium",
    clues: [
      { clue: "This vehicle runs along rails and pulls carriages", answer: "Train" },
      { clue: "This two-wheeled vehicle is powered by pedals", answer: "Bicycle" },
      { clue: "This flying vehicle uses spinning rotor blades on top to lift off", answer: "Helicopter" },
      { clue: "This long, flat-bottomed boat carries people along the canals of Venice", answer: "Gondola" },
      { clue: "A boat with two side-by-side hulls is called this", answer: "Catamaran" },
    ],
  },
  {
    title: "Birds of a Feather",
    difficulty: "easy",
    clues: [
      { clue: "This big bird is the star of many Thanksgiving dinners", answer: "Turkey" },
      { clue: "These black-and-white birds of Antarctica cannot fly but swim very well", answer: "Penguins" },
      { clue: "This is the tallest and heaviest bird alive", answer: "Ostrich" },
      { clue: "This bird is the national symbol of the United States", answer: "Bald eagle" },
      { clue: "This tiny bird can hover in place and even fly backward", answer: "Hummingbird" },
    ],
  },
  {
    title: "Myths and Legends",
    difficulty: "medium",
    clues: [
      { clue: "He was king of the ancient Greek gods", answer: "Zeus" },
      { clue: "This Norse god of thunder carries a mighty hammer", answer: "Thor" },
      { clue: "In Greek myth, this horse had wings", answer: "Pegasus" },
      { clue: "This Greek hero could only be hurt in his heel", answer: "Achilles" },
      { clue: "This Roman god of the sea shares his name with the farthest planet from the Sun", answer: "Neptune" },
    ],
  },
  {
    title: "Playground",
    difficulty: "easy",
    clues: [
      { clue: "In this game one player counts while everyone else finds a place to hide", answer: "Hide-and-seek" },
      { clue: "In this game you hop through numbered squares drawn in chalk", answer: "Hopscotch" },
      { clue: "This toy on a string rolls down and climbs back up to your hand", answer: "Yo-yo" },
      { clue: "In this game you freeze when the caller says \"red light\"", answer: "Red light, green light" },
      { clue: "This is another name for a seesaw", answer: "Teeter-totter" },
    ],
  },
  {
    title: "Famous Scientists",
    difficulty: "hard",
    clues: [
      { clue: "This physicist developed the theory of relativity", answer: "Albert Einstein" },
      { clue: "This Polish-born scientist won Nobel Prizes in both physics and chemistry", answer: "Marie Curie" },
      { clue: "This English scientist described the law of gravity, and a falling apple is the famous story about it", answer: "Isaac Newton" },
      { clue: "This naturalist wrote On the Origin of Species in 1859", answer: "Charles Darwin" },
      { clue: "This Italian astronomer was put on trial in 1633 for supporting a Sun-centered solar system", answer: "Galileo Galilei" },
    ],
  },
  {
    title: "Rivers and Lakes",
    difficulty: "hard",
    clues: [
      { clue: "This river carved the Grand Canyon over millions of years", answer: "Colorado River" },
      { clue: "This South American river carries more water than any other river on Earth", answer: "Amazon" },
      { clue: "This is the largest of the five Great Lakes by area", answer: "Lake Superior" },
      { clue: "Not the Thames: this river flows through the middle of Paris", answer: "Seine" },
      { clue: "Lake Baikal, the deepest lake in the world, is in this country", answer: "Russia" },
    ],
  },
  {
    title: "Big Inventions",
    difficulty: "hard",
    clues: [
      { clue: "These two brothers made the first powered airplane flight in 1903", answer: "The Wright brothers" },
      { clue: "He was awarded the first patent for the telephone in 1876", answer: "Alexander Graham Bell" },
      { clue: "Not Edison: this Serbian-American engineer pioneered alternating-current electricity systems", answer: "Nikola Tesla" },
      { clue: "This German printer brought movable-type printing to Europe in the 1400s", answer: "Johannes Gutenberg" },
      { clue: "This Swiss engineer invented Velcro after burrs stuck to his dog's fur", answer: "George de Mestral" },
    ],
  },
  {
    title: "Math Whiz",
    difficulty: "hard",
    clues: [
      { clue: "A shape with eight sides is called this", answer: "Octagon" },
      { clue: "This number, about 3.14, is the circumference of a circle divided by its diameter", answer: "Pi" },
      { clue: "The longest side of a right triangle is called this", answer: "Hypotenuse" },
      { clue: "A number with exactly two factors, 1 and itself, is called this", answer: "Prime number" },
      { clue: "This ancient Greek is known as the father of geometry", answer: "Euclid" },
    ],
  },
  {
    title: "Famous Landmarks",
    difficulty: "hard",
    clues: [
      { clue: "This statue in New York Harbor was a gift from France", answer: "Statue of Liberty" },
      { clue: "The Colosseum, an ancient arena, stands in this Italian city", answer: "Rome" },
      { clue: "This white marble tomb in Agra, India, was built for an emperor's wife", answer: "Taj Mahal" },
      { clue: "This ancient Incan city sits high in the Andes mountains of Peru", answer: "Machu Picchu" },
      { clue: "The rock-carved city of Petra, with its famous Treasury building, is in this country", answer: "Jordan" },
    ],
  },
  {
    title: "Classical Composers",
    difficulty: "hard",
    clues: [
      { clue: "This Austrian child prodigy composed The Magic Flute", answer: "Mozart" },
      { clue: "This Russian composer wrote the music for the ballet The Nutcracker", answer: "Tchaikovsky" },
      { clue: "This German composer kept writing music after he went deaf, including the Ninth Symphony", answer: "Beethoven" },
      { clue: "Not Bach: this Italian composer wrote The Four Seasons", answer: "Vivaldi" },
      { clue: "This German-born composer wrote the oratorio Messiah, with its Hallelujah Chorus", answer: "George Frideric Handel" },
    ],
  },
  {
    title: "Farm Life",
    difficulty: "easy",
    clues: [
      { clue: "This fluffy farm animal gives us wool", answer: "Sheep" },
      { clue: "Hens lay these, which we can scramble for breakfast", answer: "Eggs" },
      { clue: "This male chicken crows at sunrise", answer: "Rooster" },
      { clue: "A baby pig is called this", answer: "Piglet" },
      { clue: "Farmers store grain in this tall, round tower", answer: "Silo" },
    ],
  },
  {
    title: "Around the House",
    difficulty: "easy",
    clues: [
      { clue: "You brush your teeth with this", answer: "Toothbrush" },
      { clue: "This kitchen appliance keeps your food cold", answer: "Refrigerator" },
      { clue: "This kitchen appliance heats leftovers in a minute or two", answer: "Microwave" },
      { clue: "This machine sucks up dust and crumbs from the floor", answer: "Vacuum cleaner" },
      { clue: "This wall device lets you set the temperature of your home", answer: "Thermostat" },
    ],
  },
  {
    title: "Calendar Fun",
    difficulty: "easy",
    clues: [
      { clue: "This is the day after Friday", answer: "Saturday" },
      { clue: "This is the day after Sunday", answer: "Monday" },
      { clue: "This is the first month of the year", answer: "January" },
      { clue: "Halloween falls in this month", answer: "October" },
      { clue: "In a leap year, February has this many days", answer: "29" },
    ],
  },
];

export const STARTER_FINAL_CLUES: readonly StarterFinalClue[] = [
  {
    category: "Wonders of the World",
    clue: "It is the only one of the original Seven Wonders of the Ancient World still standing",
    answer: "The Great Pyramid of Giza",
  },
  {
    category: "Planets",
    clue: "It is the only planet in our solar system not named after a Greek or Roman god",
    answer: "Earth",
  },
  {
    category: "The Air We Breathe",
    clue: "This gas makes up about 78 percent of Earth's atmosphere",
    answer: "Nitrogen",
  },
  {
    category: "Authors",
    clue: "This writer created both Tom Sawyer and Huckleberry Finn",
    answer: "Mark Twain",
  },
  {
    category: "Continents",
    clue: "It is the only continent with no permanent human residents",
    answer: "Antarctica",
  },
  {
    category: "Animals",
    clue: "The only mammals that lay eggs are echidnas and this duck-billed animal",
    answer: "Platypus",
  },
  {
    category: "Geography",
    clue: "It is the smallest country in the world by area",
    answer: "Vatican City",
  },
  {
    category: "Mountains",
    clue: "It is the highest mountain on Earth above sea level",
    answer: "Mount Everest",
  },
  {
    category: "The Human Body",
    clue: "It is the longest bone in the human body",
    answer: "Femur",
  },
  {
    category: "Elements",
    clue: "This metal, chemical symbol Fe, is the main ingredient in steel",
    answer: "Iron",
  },
  {
    category: "Light and Sound",
    clue: "Sound cannot travel through this, which is why space is silent",
    answer: "A vacuum",
  },
];

export const STARTER_BANK: StarterBank = {
  categories: STARTER_CATEGORIES,
  finalClues: STARTER_FINAL_CLUES,
};
