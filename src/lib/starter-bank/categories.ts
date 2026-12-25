/**
 * The starter clue bank: original categories that new games are filled from
 * at random. Each category has five clues ordered easiest to hardest: row 1 is
 * something almost everyone knows and row 5 is a real stretch. Mathuri reviews this content before it is
 * played (see docs/starter-clue-bank-review.md).
 *
 * Bump STARTER_BANK_VERSION whenever the content changes, so a reviewed
 * version can be told apart from an edited one.
 */
import type { StarterBank, StarterCategory, StarterFinalClue } from "./types";

export const STARTER_BANK_VERSION = 4;

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  {
    title: "Animal Kingdom",
    difficulty: "easy",
    clues: [
      { clue: "This black-and-white bear from China eats mostly bamboo", answer: "Giant panda" },
      { clue: "This spotted big cat is the fastest animal on land", answer: "Cheetah" },
      { clue: "A baby kangaroo is called this", answer: "Joey" },
      { clue: "A group of lions is called this", answer: "Pride" },
      { clue: "This shy forest animal of central Africa has zebra-striped legs, but its closest living relative is the giraffe", answer: "Okapi" },
    ],
  },
  {
    title: "Out of This World",
    difficulty: "medium",
    clues: [
      { clue: "The planet we all live on", answer: "Earth" },
      { clue: "This planet is known as the Red Planet", answer: "Mars" },
      { clue: "Thanks to its thick, heat-trapping clouds, this planet is the hottest in our solar system", answer: "Venus" },
      { clue: "This is the largest moon of Saturn, wrapped in a thick orange haze", answer: "Titan" },
      { clue: "This is the largest moon in our solar system, bigger even than the planet Mercury", answer: "Ganymede" },
    ],
  },
  {
    title: "Kitchen Table",
    difficulty: "easy",
    clues: [
      { clue: "This green fruit is the main ingredient in guacamole", answer: "Avocado" },
      { clue: "This Italian dish is flat dough baked with tomato sauce and cheese", answer: "Pizza" },
      { clue: "This Japanese dish pairs vinegared rice with fish or vegetables", answer: "Sushi" },
      { clue: "The dried threads of a certain crocus flower give us this very expensive spice", answer: "Saffron" },
      { clue: "Sheets of this paper-thin pastry are layered with nuts and honey to make baklava", answer: "Phyllo" },
    ],
  },
  {
    title: "World Capitals",
    difficulty: "hard",
    clues: [
      { clue: "The Eiffel Tower stands in this capital city", answer: "Paris" },
      { clue: "This city is the capital of Japan", answer: "Tokyo" },
      { clue: "Not Sydney: this city is the capital of Australia", answer: "Canberra" },
      { clue: "Not Casablanca: this city is the capital of Morocco", answer: "Rabat" },
      { clue: "This city is the capital of Mongolia", answer: "Ulaanbaatar" },
    ],
  },
  {
    title: "The Human Body",
    difficulty: "medium",
    clues: [
      { clue: "This organ pumps blood around your body", answer: "Heart" },
      { clue: "This is the largest organ of the human body", answer: "Skin" },
      { clue: "An adult human skeleton has this many bones", answer: "206" },
      { clue: "This is the medical name for the shoulder blade", answer: "Scapula" },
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
      { clue: "In a rainbow, this color sits between blue and violet", answer: "Indigo" },
      { clue: "This is the M in the CMYK inks used by printers", answer: "Magenta" },
    ],
  },
  {
    title: "Name That Instrument",
    difficulty: "medium",
    clues: [
      { clue: "This instrument usually has 88 black and white keys", answer: "Piano" },
      { clue: "You strum the six strings of this instrument", answer: "Guitar" },
      { clue: "This brass instrument changes notes with a long sliding tube", answer: "Trombone" },
      { clue: "This double-reed woodwind usually gives the note the orchestra tunes to", answer: "Oboe" },
      { clue: "This Russian stringed instrument has a triangle-shaped body and usually three strings", answer: "Balalaika" },
    ],
  },
  {
    title: "Game On",
    difficulty: "medium",
    clues: [
      { clue: "Teams score touchdowns in this sport", answer: "American football" },
      { clue: "Love, deuce and advantage are scores in this racket sport", answer: "Tennis" },
      { clue: "A soccer team has this many players on the field at once", answer: "11" },
      { clue: "In fencing, the three weapons are the foil, the sabre and this one", answer: "Épée" },
      { clue: "In golf, finishing a hole three strokes under par earns you the name of this seabird", answer: "Albatross" },
    ],
  },
  {
    title: "Once Upon a Time",
    difficulty: "medium",
    clues: [
      { clue: "This girl tried the porridge, chairs and beds of three bears", answer: "Goldilocks" },
      { clue: "She left a glass slipper behind at the royal ball", answer: "Cinderella" },
      { clue: "This little man spun straw into gold, then dared the queen to guess his name", answer: "Rumpelstiltskin" },
      { clue: "This Danish author wrote \"The Little Mermaid\" and \"The Ugly Duckling\"", answer: "Hans Christian Andersen" },
      { clue: "This French author's 1697 collection gave us famous versions of \"Puss in Boots\" and \"Bluebeard\"", answer: "Charles Perrault" },
    ],
  },
  {
    title: "Around the World",
    difficulty: "medium",
    clues: [
      { clue: "This is the largest ocean on Earth", answer: "Pacific Ocean" },
      { clue: "This European country is shaped like a boot", answer: "Italy" },
      { clue: "This long river flows north through Egypt to the Mediterranean Sea", answer: "Nile" },
      { clue: "This narrow strait separates Spain from Morocco", answer: "Strait of Gibraltar" },
      { clue: "This mountain kingdom is completely surrounded by South Africa", answer: "Lesotho" },
    ],
  },
  {
    title: "Bright Ideas",
    difficulty: "medium",
    clues: [
      { clue: "Thomas Edison made a long-lasting version of this glowing invention", answer: "Light bulb" },
      { clue: "Alexander Graham Bell is credited with inventing this device", answer: "Telephone" },
      { clue: "Johannes Gutenberg's invention that made books much cheaper to produce", answer: "Printing press" },
      { clue: "Mary Anderson patented this car feature in 1903 to help drivers clear snow and rain from the glass", answer: "Windshield wiper" },
      { clue: "John Harrison spent decades perfecting this kind of precise sea clock, which let sailors find longitude", answer: "Marine chronometer" },
    ],
  },
  {
    title: "At the Movies",
    difficulty: "medium",
    clues: [
      { clue: "A cowboy doll named Woody stars in this animated film", answer: "Toy Story" },
      { clue: "A clownfish dad crosses the ocean to find his son in this film", answer: "Finding Nemo" },
      { clue: "A great white shark terrorizes a beach town in this 1975 thriller", answer: "Jaws" },
      { clue: "In \"Casablanca,\" Humphrey Bogart plays this nightclub owner", answer: "Rick Blaine" },
      { clue: "This 1927 film starring Al Jolson is famous as the first feature-length \"talkie\"", answer: "The Jazz Singer" },
    ],
  },
  {
    title: "Bookshelf",
    difficulty: "medium",
    clues: [
      { clue: "Dr. Seuss wrote about this cat in a tall striped hat", answer: "The Cat in the Hat" },
      { clue: "This playwright wrote Romeo and Juliet", answer: "William Shakespeare" },
      { clue: "This doctor is Sherlock Holmes's friend and partner", answer: "Dr. Watson" },
      { clue: "She wrote the 1818 novel \"Frankenstein\"", answer: "Mary Shelley" },
      { clue: "In \"Moby-Dick,\" this is the name of Captain Ahab's whaling ship", answer: "Pequod" },
    ],
  },
  {
    title: "By the Numbers",
    difficulty: "medium",
    clues: [
      { clue: "A triangle has this many sides", answer: "3" },
      { clue: "A hexagon has this many sides", answer: "6" },
      { clue: "A baker's dozen is this many", answer: "13" },
      { clue: "In Roman numerals, the letter D stands for this number", answer: "500" },
      { clue: "Written in binary, the number ten looks like this", answer: "1010" },
    ],
  },
  {
    title: "Under the Weather",
    difficulty: "medium",
    clues: [
      { clue: "This colorful arc can appear when the sun shines after rain", answer: "Rainbow" },
      { clue: "Balls of ice that fall from storm clouds", answer: "Hail" },
      { clue: "A spinning column of air that reaches down from a storm to the ground", answer: "Tornado" },
      { clue: "These thin, wispy clouds high in the sky are made of ice crystals", answer: "Cirrus" },
      { clue: "Weather stations use this instrument to measure how fast the wind is blowing", answer: "Anemometer" },
    ],
  },
  {
    title: "Holiday Cheer",
    difficulty: "medium",
    clues: [
      { clue: "On this holiday people carve jack-o'-lanterns and go trick-or-treating", answer: "Halloween" },
      { clue: "This reindeer's shiny red nose lit the way for Santa's sleigh", answer: "Rudolph" },
      { clue: "This Jewish festival of lights lasts eight nights", answer: "Hanukkah" },
      { clue: "Mooncakes are shared at this festival, held when the harvest moon is full", answer: "Mid-Autumn Festival" },
      { clue: "In Scotland, this is the name for the New Year's Eve celebrations", answer: "Hogmanay" },
    ],
  },
  {
    title: "Say What?",
    difficulty: "medium",
    clues: [
      { clue: "\"Hola\" means hello in this language", answer: "Spanish" },
      { clue: "\"Merci\" means thank you in this language", answer: "French" },
      { clue: "\"Arigato\" means thank you in this language", answer: "Japanese" },
      { clue: "\"Obrigado\" means thank you in this language", answer: "Portuguese" },
      { clue: "\"Asante\" means thank you in this language", answer: "Swahili" },
    ],
  },
  {
    title: "Prehistoric Pals",
    difficulty: "easy",
    clues: [
      { clue: "This huge meat-eating dinosaur, whose name means tyrant lizard king, had tiny arms", answer: "Tyrannosaurus rex" },
      { clue: "This plant-eating dinosaur had three horns on its face", answer: "Triceratops" },
      { clue: "This shaggy relative of the elephant lived during the Ice Age", answer: "Woolly mammoth" },
      { clue: "This armored plant-eating dinosaur had a heavy bony club at the end of its tail", answer: "Ankylosaurus" },
      { clue: "This sail-backed meat-eater, often mistaken for a dinosaur, died out before the first dinosaurs appeared", answer: "Dimetrodon" },
    ],
  },
  {
    title: "Under the Sea",
    difficulty: "easy",
    clues: [
      { clue: "This sea creature is shaped like a star and usually has five arms", answer: "Starfish" },
      { clue: "This eight-armed sea creature can squirt ink", answer: "Octopus" },
      { clue: "This is the largest animal ever known to have lived", answer: "Blue whale" },
      { clue: "This gentle, spotted giant is the largest fish alive", answer: "Whale shark" },
      { clue: "The deepest known spot in any ocean lies in this Pacific trench", answer: "Mariana Trench" },
    ],
  },
  {
    title: "Art Class",
    difficulty: "medium",
    clues: [
      { clue: "Leonardo da Vinci painted this portrait of a woman with a famous smile", answer: "Mona Lisa" },
      { clue: "This Dutch painter created The Starry Night", answer: "Vincent van Gogh" },
      { clue: "Michelangelo painted the ceiling of this chapel in Vatican City", answer: "Sistine Chapel" },
      { clue: "This Norwegian artist painted \"The Scream\"", answer: "Edvard Munch" },
      { clue: "This Austrian artist painted \"The Kiss,\" shimmering with gold leaf", answer: "Gustav Klimt" },
    ],
  },
  {
    title: "State Lines",
    difficulty: "medium",
    clues: [
      { clue: "This US state is made up of islands in the Pacific Ocean", answer: "Hawaii" },
      { clue: "This is the largest US state by area", answer: "Alaska" },
      { clue: "The Grand Canyon is in this state", answer: "Arizona" },
      { clue: "This is the only US state whose name has just one syllable", answer: "Maine" },
      { clue: "This is the only US state whose legislature has just one chamber", answer: "Nebraska" },
    ],
  },
  {
    title: "Word Play",
    difficulty: "hard",
    clues: [
      { clue: "This word is the opposite of hot", answer: "Cold" },
      { clue: "A word like \"racecar\" that reads the same backward and forward", answer: "Palindrome" },
      { clue: "A word made by rearranging the letters of another, like \"listen\" and \"silent\"", answer: "Anagram" },
      { clue: "A phrase like \"jumbo shrimp\" that puts two opposite ideas together", answer: "Oxymoron" },
      { clue: "A word blended from two others, like \"brunch\" or \"smog\"", answer: "Portmanteau" },
    ],
  },
  {
    title: "Lab Coat",
    difficulty: "medium",
    clues: [
      { clue: "H2O is the chemical formula for this", answer: "Water" },
      { clue: "This force keeps our feet on the ground", answer: "Gravity" },
      { clue: "Plants take in this gas from the air to make food", answer: "Carbon dioxide" },
      { clue: "Na is the chemical symbol for this element, one of the two in table salt", answer: "Sodium" },
      { clue: "This is the name for a solid turning straight into a gas, as dry ice does", answer: "Sublimation" },
    ],
  },
  {
    title: "Game Night",
    difficulty: "medium",
    clues: [
      { clue: "In this board game you win by saying \"checkmate\"", answer: "Chess" },
      { clue: "A standard deck of cards, without jokers, has this many cards", answer: "52" },
      { clue: "This chess piece moves in an L shape", answer: "Knight" },
      { clue: "On the classic American Monopoly board, this is the most expensive property", answer: "Boardwalk" },
      { clue: "In backgammon, each player starts the game with this many checkers", answer: "15" },
    ],
  },
  {
    title: "Produce Aisle",
    difficulty: "easy",
    clues: [
      { clue: "One of these a day is said to keep the doctor away", answer: "Apple" },
      { clue: "Rabbits are famous for munching this orange vegetable", answer: "Carrot" },
      { clue: "A dried grape is called this", answer: "Raisin" },
      { clue: "This pale bulb with feathery green fronds tastes a bit like licorice", answer: "Fennel" },
      { clue: "This member of the cabbage family has a swollen, bulb-like stem and a German name", answer: "Kohlrabi" },
    ],
  },
  {
    title: "Ancient Times",
    difficulty: "hard",
    clues: [
      { clue: "The pyramids of Egypt were built as tombs for these rulers", answer: "Pharaohs" },
      { clue: "This very long wall was built across northern China", answer: "Great Wall of China" },
      { clue: "He was the first emperor of Rome", answer: "Augustus" },
      { clue: "This general from Carthage crossed the Alps with elephants to attack Rome", answer: "Hannibal" },
      { clue: "This Babylonian king is famous for an early law code carved on a tall stone pillar", answer: "Hammurabi" },
    ],
  },
  {
    title: "On the Move",
    difficulty: "medium",
    clues: [
      { clue: "This vehicle runs along rails and pulls carriages", answer: "Train" },
      { clue: "This two-wheeled vehicle is powered by pedals", answer: "Bicycle" },
      { clue: "This flying vehicle uses spinning rotor blades on top to lift off", answer: "Helicopter" },
      { clue: "A boat with two side-by-side hulls is called this", answer: "Catamaran" },
      { clue: "This old two-wheeler with a huge front wheel and tiny back wheel is nicknamed after two British coins", answer: "Penny-farthing" },
    ],
  },
  {
    title: "Birds of a Feather",
    difficulty: "easy",
    clues: [
      { clue: "This big bird is the star of many Thanksgiving dinners", answer: "Turkey" },
      { clue: "These black-and-white birds of Antarctica cannot fly but swim very well", answer: "Penguins" },
      { clue: "This is the tallest and heaviest bird alive", answer: "Ostrich" },
      { clue: "This tiny bird can hover in place and even fly backward", answer: "Hummingbird" },
      { clue: "This small seabird with a brightly striped bill is nicknamed the \"sea parrot\"", answer: "Puffin" },
    ],
  },
  {
    title: "Myths and Legends",
    difficulty: "medium",
    clues: [
      { clue: "He was king of the ancient Greek gods", answer: "Zeus" },
      { clue: "This Norse god of thunder carries a mighty hammer", answer: "Thor" },
      { clue: "In Greek myth, this horse had wings", answer: "Pegasus" },
      { clue: "In Norse myth, this is the great hall where slain warriors feast with Odin", answer: "Valhalla" },
      { clue: "In Greek myth, this ferryman carries the souls of the dead across the river Styx", answer: "Charon" },
    ],
  },
  {
    title: "Playground",
    difficulty: "easy",
    clues: [
      { clue: "In this game one player counts while everyone else finds a place to hide", answer: "Hide-and-seek" },
      { clue: "In this game you hop through numbered squares drawn in chalk", answer: "Hopscotch" },
      { clue: "This toy on a string rolls down and climbs back up to your hand", answer: "Yo-yo" },
      { clue: "In this game two players hit a ball on a rope in opposite directions around a pole", answer: "Tetherball" },
      { clue: "In this old game, you bounce a ball and scoop up small six-pointed metal pieces before catching it", answer: "Jacks" },
    ],
  },
  {
    title: "Famous Scientists",
    difficulty: "hard",
    clues: [
      { clue: "This physicist developed the theory of relativity", answer: "Albert Einstein" },
      { clue: "This Polish-born scientist won Nobel Prizes in both physics and chemistry", answer: "Marie Curie" },
      { clue: "This naturalist wrote On the Origin of Species in 1859", answer: "Charles Darwin" },
      { clue: "Her X-ray images were a key clue to the double-helix shape of DNA", answer: "Rosalind Franklin" },
      { clue: "This Austrian-born physicist helped explain nuclear fission, and element 109 is named in her honor", answer: "Lise Meitner" },
    ],
  },
  {
    title: "Rivers and Lakes",
    difficulty: "hard",
    clues: [
      { clue: "This river carved the Grand Canyon over millions of years", answer: "Colorado River" },
      { clue: "This South American river carries more water than any other river on Earth", answer: "Amazon" },
      { clue: "This is the largest of the five Great Lakes by area", answer: "Lake Superior" },
      { clue: "Shared by Peru and Bolivia, this Andean lake is often called the world's highest navigable lake", answer: "Lake Titicaca" },
      { clue: "This African river crosses the equator twice and is the deepest river in the world", answer: "Congo River" },
    ],
  },
  {
    title: "Big Inventions",
    difficulty: "hard",
    clues: [
      { clue: "These two brothers made the first powered airplane flight in 1903", answer: "The Wright brothers" },
      { clue: "He was awarded the first patent for the telephone in 1876", answer: "Alexander Graham Bell" },
      { clue: "Not Edison: this Serbian-American engineer pioneered alternating-current electricity systems", answer: "Nikola Tesla" },
      { clue: "This Scottish inventor gave the first public demonstration of a working television", answer: "John Logie Baird" },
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
      { clue: "The sequence 1, 1, 2, 3, 5, 8 is named after this Italian mathematician", answer: "Fibonacci" },
      { clue: "This regular solid has 20 faces, each an equilateral triangle", answer: "Icosahedron" },
    ],
  },
  {
    title: "Famous Landmarks",
    difficulty: "hard",
    clues: [
      { clue: "This statue in New York Harbor was a gift from France", answer: "Statue of Liberty" },
      { clue: "The Colosseum, an ancient arena, stands in this Italian city", answer: "Rome" },
      { clue: "This white marble tomb in Agra, India, was built for an emperor's wife", answer: "Taj Mahal" },
      { clue: "The rock-carved city of Petra, with its famous Treasury building, is in this country", answer: "Jordan" },
      { clue: "This huge ancient Buddhist temple stands on the Indonesian island of Java", answer: "Borobudur" },
    ],
  },
  {
    title: "Classical Composers",
    difficulty: "hard",
    clues: [
      { clue: "This Austrian child prodigy composed The Magic Flute", answer: "Mozart" },
      { clue: "This Russian composer wrote the music for the ballet The Nutcracker", answer: "Tchaikovsky" },
      { clue: "This German composer kept writing music after he went deaf, including the Ninth Symphony", answer: "Beethoven" },
      { clue: "This French composer's \"Boléro\" repeats one melody as the orchestra steadily builds", answer: "Maurice Ravel" },
      { clue: "This English composer wrote the orchestral suite \"The Planets\"", answer: "Gustav Holst" },
    ],
  },
  {
    title: "Farm Life",
    difficulty: "easy",
    clues: [
      { clue: "This fluffy farm animal gives us wool", answer: "Sheep" },
      { clue: "Hens lay these, which we can scramble for breakfast", answer: "Eggs" },
      { clue: "This male chicken crows at sunrise", answer: "Rooster" },
      { clue: "Farmers store grain in this tall, round tower", answer: "Silo" },
      { clue: "A young cow that has not yet had a calf is called this", answer: "Heifer" },
    ],
  },
  {
    title: "Around the House",
    difficulty: "easy",
    clues: [
      { clue: "You brush your teeth with this", answer: "Toothbrush" },
      { clue: "This kitchen appliance keeps your food cold", answer: "Refrigerator" },
      { clue: "This kitchen appliance heats leftovers in a minute or two", answer: "Microwave" },
      { clue: "This wall device lets you set the temperature of your home", answer: "Thermostat" },
      { clue: "This is the name for the triangle of wall under the two slopes of a pointed roof", answer: "Gable" },
    ],
  },
  {
    title: "Calendar Fun",
    difficulty: "easy",
    clues: [
      { clue: "This is the day after Friday", answer: "Saturday" },
      { clue: "This is the day after Sunday", answer: "Monday" },
      { clue: "This is the first month of the year", answer: "January" },
      { clue: "This month is named in honor of Julius Caesar", answer: "July" },
      { clue: "This is the name for either day of the year when day and night are nearly equal in length", answer: "Equinox" },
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
