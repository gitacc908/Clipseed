// A second controlled rehearsal. These lines and camera choices are confined
// to the benchmark. Both timing and animation use the production pipeline.
import { fixture, sequences } from "./whatif-ensemble.mjs";

export function hotelStory() {
  const take = (name) =>
    structuredClone(sequences.find(([key]) => key === name));
  const opening = take("suitcase"),
    kitchen = take("sugar"),
    storm = take("rescue"),
    end = take("reunion"),
    morning = take("callback");
  const arrival = [
    "arrival",
    "hall",
    "case",
    "mom",
    6,
    "sun",
    [
      ["carry", "proud", "track", 3.5, "All the way to room ten."],
      ["lower", "tired", "low", 2.3, "Mind the tiles."],
      ["look", "tender", "listener", 3, "She never offers to help again."],
      [
        "speak",
        "delighted",
        "two",
        3,
        "Can you start tomorrow at five?",
        "partner",
        "proud",
        null,
        null,
        "partner",
      ],
    ],
  ];
  const first = opening[6];
  first[0][4] = "At six, you get a job at your mother's hotel.";
  first[1][4] = "Your first guest is a suitcase.";
  first[2][4] = "You take it upstairs.";
  first.splice(3, 0, ["look", "ashamed", "low", 2, "That was the plan."]);
  first[4][1] = "uncertain";
  first[4][4] = "Mom checks the tiles. Then you.";
  first[4][2] = "two";
  first[5][4] = "The tiles are fine, Mom.";
  first[7][4] = "It even gets its sticker back.";
  first.push([
    "lift",
    "focused",
    "wide",
    3,
    "It takes you thirty-one tries.",
    "hero",
    "uncertain",
  ]);
  kitchen[6][0] = [
    "stall",
    "suspicious",
    "wide",
    3.5,
    "You're ten when the electric mixer dies.",
  ];
  kitchen[6].splice(1, 0, [
    "speak",
    "focused",
    "two",
    2,
    "I can fix it.",
    "hero",
    "uncertain",
    null,
    null,
    "hero",
  ]);
  kitchen[6][4][4] = "You can taste your eyebrows.";
  kitchen[6][5][4] =
    "Mom bets you a spoonful of frosting you'll need both hands.";
  kitchen[6][6][4] = "You collect.";
  const firstDrink = [
    "wind",
    "terrace",
    "tray",
    "bram",
    14,
    "cloud",
    [
      [
        "look",
        "focused",
        "wide",
        3,
        "At fourteen you're serving drinks to Bram, the lift operator.",
      ],
      [
        "tap",
        "delighted",
        "two",
        3.2,
        "That little knock means he's ready.",
        "partner",
        "tender",
      ],
      [
        "serve",
        "tender",
        "two",
        4.7,
        "You always wait for his second hand. He thinks you haven't noticed.",
        "hero",
        "relieved",
        ["hands", 0.43],
        ["wide", 0.68],
      ],
      [
        "spill",
        "afraid",
        "wide",
        3.0,
        "You do miss one thing.",
        "hero",
        "surprised",
      ],
      ["look", "ashamed", "face", 1.9, "The wind."],
      [
        "tip",
        "proud",
        "two",
        3.2,
        "Bram leaves you a tip.",
        "partner",
        "surprised",
      ],
      [
        "speak",
        "delighted",
        "shoulder",
        2.7,
        "For saving the important one.",
        "partner",
        "delighted",
        null,
        null,
        "partner",
      ],
    ],
  ];
  const secondDrink = [
    "return",
    "terrace",
    "tray",
    "bram",
    14,
    "cloud",
    [
      [
        "look",
        "focused",
        "wide",
        2.9,
        "Next Sunday you keep one eye on the flag.",
      ],
      [
        "balance",
        "focused",
        "wide",
        3.8,
        "When it snaps out, you're already moving.",
        "hero",
        "surprised",
      ],
      ["serve", "tender", "two", 3.7, "And you still wait.", "hero", "tender"],
      [
        "speak",
        "tender",
        "two",
        3.1,
        "Best waiter on this mountain.",
        "partner",
        "proud",
        null,
        null,
        "partner",
      ],
    ],
  ];
  const secret = [
    "secret",
    "cabin",
    "case",
    "mom",
    18,
    "cloud",
    [
      [
        "look",
        "tired",
        "coast",
        3.4,
        "At eighteen, on your last shift, you get the suitcase from room ten.",
      ],
      [
        "unzip",
        "surprised",
        "wide",
        3.3,
        "At least, you find out what he packed.",
        "hero",
        "afraid",
        ["prop", 0.35],
      ],
      ["look", "uncertain", "prop", 2.7, "That's the paint from your kitchen."],
      [
        "speak",
        "angry",
        "face",
        3,
        "How many did you put in there?",
        "hero",
        "ashamed",
        null,
        null,
        "hero",
      ],
      [
        "hesitate",
        "ashamed",
        "listener",
        3,
        "One more every birthday.",
        "partner",
        "angry",
        null,
        null,
        "partner",
      ],
      [
        "speak",
        "uncertain",
        "shoulder",
        2.5,
        "I trained you.",
        "partner",
        "angry",
        null,
        null,
        "partner",
      ],
      [
        "speak",
        "angry",
        "face",
        2.3,
        "Without asking!",
        "hero",
        "afraid",
        null,
        null,
        "hero",
      ],
      [
        "turn",
        "sad",
        "two",
        2.9,
        "For the first time, Mom looks scared.",
        "hero",
        "afraid",
      ],
      [
        "hesitate",
        "afraid",
        "face",
        3.9,
        "I was twelve when this thing broke down.",
        "partner",
        "sad",
        null,
        null,
        "partner",
      ],
      [
        "speak",
        "ashamed",
        "two",
        4.1,
        "They put me on the wheel. I couldn't move it.",
        "partner",
        "sad",
        null,
        null,
        "partner",
      ],
      ["zip", "angry", "two", 2.3, "You're done."],
      ["lift", "angry", "low", 2, "Done with this hotel."],
      ["catch", "surprised", "wide", 2.6, "You almost let it hit the tiles."],
      ["look", "sad", "face", 2.1, "Almost."],
      ["carry", "sad", "wide", 3.4, "Mom rides down alone."],
    ],
  ];
  const danger = storm[6];
  danger[0][4] = "Bram hears it first.";
  danger[1][4] = "His good hand slips. The other can't hold on.";
  danger[4][4] = "Mom's going backwards.";
  danger[6] = [
    "hesitate",
    "surprised",
    "face",
    2.6,
    "Unless somebody else can.",
    "hero",
    "afraid",
    null,
    null,
    "hero",
  ];
  danger[8] = [
    "look",
    "focused",
    "gap",
    1.7,
    "You stay right there.",
    "hero",
    "focused",
    null,
    null,
    "hero",
  ];
  danger[9][4] = "This time it holds.";
  danger[11][4] = "There's that knock again.";
  danger[12][4] = "And when he stops, you stop.";
  const atWheel = [
    "gear",
    "station",
    "winch",
    "bram",
    18,
    "rain",
    [
      [
        "setDown",
        "tired",
        "wide",
        3.8,
        "You make it as far as the wheel house.",
      ],
    ],
  ];
  end[6][3][4] = "You could have asked me.";
  end[6][4][4] = "I thought you'd say no.";
  end[6][6][4] = "I know.";
  morning[6][0][4] = "Would you like to wake the guests?";
  morning[6][1][4] = "She waits for an answer.";
  morning[6][2][4] = "It's five in the morning.";
  morning[6][3] = [
    "laugh",
    "delighted",
    "two",
    3.9,
    "Room ten can sleep in.",
    "hero",
    "delighted",
    null,
    null,
    "hero",
  ];
  const rows = [
    opening,
    arrival,
    kitchen,
    firstDrink,
    secondDrink,
    secret,
    atWheel,
    storm,
    end,
    morning,
  ];
  const result = fixture(rows);
  const sections = {},
    shots = result.shots;
  let i = 0;
  for (const [section, , , , , , lines] of rows) {
    sections[section] = { start: i, end: i + lines.length };
    i += lines.length;
  }
  const cue = (section, offset, settings) =>
    Object.assign(shots[sections[section].start + offset].events[0], settings);
  for (const key of ["return", "callback"])
    shots[sections[key].start].later = true;
  cue("suitcase", 0, { sound: "bell", remember: "service" });
  cue("suitcase", 4, { aim: "floor" });
  cue("wind", 1, { remember: "signal" });
  cue("wind", 2, { remember: "hand" });
  cue("secret", 2, { aim: "prop" });
  cue("secret", 13, { aim: "floor" });
  cue("rescue", 0, { payoff: "service" });
  cue("rescue", 1, { payoff: "hand" });
  cue("rescue", 11, { payoff: "signal" });
  cue("callback", 2, { payoff: "service" });
  cue("reunion", 6, { aim: "floor" });
  return { ...result, sections };
}
