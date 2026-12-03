import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { Chronicle, type ChronicleShot } from "../src/chronicle";
const shots: ChronicleShot[] = [
  {
    "mood": "tense",
    "beats": [
      {
        "set": "6d7080db88c913e9c814743e",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "fx": [
          "rain",
          "glints"
        ],
        "label": {
          "text": "the last elephant",
          "on": "52fb591c2c8732c49651eb6d"
        }
      },
      {
        "cue": "through",
        "set": "6d7080db88c913e9c814743e",
        "framing": "medium",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "stand"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "fx": [
          "rain",
          "bubbles"
        ],
        "label": {
          "text": "flooded marsh",
          "on": "set"
        }
      },
      {
        "cue": "He",
        "set": "6d7080db88c913e9c814743e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "rain"
        ]
      }
    ]
  },
  {
    "mood": "sad",
    "beats": [
      {
        "insert": {
          "kind": "number",
          "value": "37",
          "label": "elephants led out of Spain"
        }
      },
      {
        "cue": "over",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "snow"
        ],
        "label": {
          "text": "the alps",
          "on": "set"
        }
      },
      {
        "cue": "This",
        "set": "6d7080db88c913e9c814743e",
        "framing": "close",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "sad"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "rain"
        ]
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "proud"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "happy",
            "do": "hop"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "shocked",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "pull",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "still",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          }
        ],
        "light": "dusk",
        "move": "push",
        "fx": [
          "dust"
        ]
      }
    ]
  },
  {
    "mood": "calm",
    "beats": [
      {
        "title": "A Son of Carthage"
      },
      {
        "cue": "trading",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "wide",
        "cast": [],
        "light": "day",
        "move": "pan",
        "fx": [
          "glints"
        ],
        "label": {
          "text": "carthage",
          "on": "set"
        }
      },
      {
        "cue": "247",
        "insert": {
          "kind": "year",
          "value": "247 BC",
          "label": "Carthage, North Africa"
        }
      },
      {
        "cue": "boy",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "medium",
        "cast": [
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "happy",
            "do": "hop"
          },
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "glints"
        ],
        "label": {
          "text": "young hannibal",
          "on": "a1f67e5fdc5593604e1ac010"
        }
      },
      {
        "cue": "Hamilcar",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "close",
        "cast": [
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "angry"
          }
        ],
        "light": "dusk",
        "move": "push",
        "label": {
          "text": "hamilcar",
          "on": "c63addedcee67d928a34f628"
        }
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "eb26a552138b64175036a69e",
        "framing": "wide",
        "cast": [
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "stand",
            "do": "enter"
          },
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "stand",
            "do": "enter"
          }
        ],
        "light": "fire",
        "move": "pull",
        "fx": [
          "embers",
          "dust"
        ]
      },
      {
        "cue": "swore",
        "set": "eb26a552138b64175036a69e",
        "framing": "medium",
        "cast": [
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "angry"
          },
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "proud"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ],
        "label": {
          "text": "the altar",
          "on": "set"
        }
      },
      {
        "cue": "never",
        "set": "eb26a552138b64175036a69e",
        "framing": "close",
        "cast": [
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "angry"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "He",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "talk"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "happy"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ]
      }
    ]
  },
  {
    "mood": "calm",
    "beats": [
      {
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "wide",
        "cast": [
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "walk",
            "do": "exit"
          },
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "walk",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "glints"
        ]
      },
      {
        "cue": "Spain",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "wide",
        "cast": [
          {
            "art": "c63addedcee67d928a34f628",
            "pose": "point",
            "do": "enter"
          },
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "glints",
          "dust"
        ],
        "label": {
          "text": "spain",
          "on": "set"
        }
      },
      {
        "cue": "He",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "medium",
        "cast": [
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "walk"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "stand"
          }
        ],
        "light": "dusk",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "sleeping",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "close",
        "cast": [
          {
            "art": "a1f67e5fdc5593604e1ac010",
            "pose": "think"
          }
        ],
        "light": "night",
        "move": "push",
        "fx": [
          "stars"
        ]
      }
    ]
  },
  {
    "mood": "epic",
    "beats": [
      {
        "insert": {
          "kind": "year",
          "value": "221 BC",
          "label": "father and brother-in-law dead"
        }
      },
      {
        "cue": "father",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "sad"
          }
        ],
        "light": "dusk",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "Hannibal",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "proud"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "happy",
            "do": "hop"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ],
        "label": {
          "text": "hannibal",
          "on": "7fbea6639970af5c3a554845"
        }
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "bdf9e78aa7654037e298f289",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "point"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "angry",
            "do": "run"
          }
        ],
        "light": "fire",
        "move": "pan",
        "fx": [
          "embers",
          "dust"
        ],
        "label": {
          "text": "siege of saguntum",
          "on": "set"
        }
      },
      {
        "cue": "for",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          }
        ],
        "light": "night",
        "move": "push",
        "fx": [
          "stars"
        ]
      },
      {
        "cue": "declared",
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "angry"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "shocked"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ],
        "label": {
          "text": "roman senate",
          "on": "set"
        }
      },
      {
        "cue": "which",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "happy"
          }
        ],
        "light": "dusk",
        "move": "push"
      }
    ]
  },
  {
    "mood": "epic",
    "beats": [
      {
        "set": "1a821440343167440e728359",
        "framing": "medium",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "point"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "In",
        "insert": {
          "kind": "year",
          "value": "218 BC",
          "label": "he walked"
        }
      },
      {
        "cue": "walked",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "exit"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "walk",
            "do": "exit"
          },
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "dust"
        ],
        "label": {
          "text": "the pyrenees",
          "on": "set"
        }
      },
      {
        "cue": "Across",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "walk"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "glints"
        ],
        "label": {
          "text": "the rhône",
          "on": "set"
        }
      },
      {
        "cue": "rafts",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "shocked"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "point"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "glints",
          "bubbles"
        ]
      },
      {
        "cue": "Then",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "walk"
          }
        ],
        "light": "dusk",
        "move": "pan",
        "fx": [
          "snow"
        ]
      },
      {
        "cue": "autumn",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "snow"
        ]
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "wide",
        "cast": [
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "shocked",
            "do": "run"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "shocked"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "fx": [
          "dust",
          "snow"
        ]
      },
      {
        "cue": "Livy",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "medium",
        "cast": [
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "point"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers",
          "snow"
        ]
      },
      {
        "cue": "fire",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "close",
        "cast": [
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "proud"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "Historians",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          },
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "stand"
          }
        ],
        "light": "dusk",
        "move": "pull",
        "fx": [
          "snow"
        ]
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "walk",
            "do": "enter"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "snow"
        ]
      },
      {
        "cue": "twenty-six",
        "insert": {
          "kind": "number",
          "value": "~26,000",
          "label": "men who came down into Italy"
        }
      },
      {
        "cue": "under",
        "set": "5d95b34dff8def1eabbb3b50",
        "framing": "close",
        "cast": [
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "sad"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          }
        ],
        "light": "gloom",
        "move": "pull",
        "fx": [
          "snow"
        ]
      }
    ]
  },
  {
    "mood": "sad",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "proud"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "shocked",
            "do": "run"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "snow"
        ],
        "label": {
          "text": "river trebia",
          "on": "set"
        }
      },
      {
        "cue": "beat",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "angry",
            "do": "run"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "shocked",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "cold",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "sad"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "sad"
          }
        ],
        "light": "gloom",
        "move": "pull",
        "fx": [
          "snow"
        ]
      },
      {
        "cue": "elephant",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "close",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "stand"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "snow"
        ],
        "label": {
          "text": "the last elephant",
          "on": "52fb591c2c8732c49651eb6d"
        }
      },
      {
        "cue": "spring",
        "set": "6d7080db88c913e9c814743e",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "fx": [
          "rain",
          "glints"
        ],
        "label": {
          "text": "flooded marshes",
          "on": "set"
        }
      },
      {
        "cue": "infection",
        "set": "6d7080db88c913e9c814743e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "rain"
        ]
      }
    ]
  },
  {
    "mood": "epic",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "stand"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "label": {
          "text": "lake trasimene",
          "on": "set"
        }
      },
      {
        "cue": "destroyed",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "shocked",
            "do": "hop"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "angry",
            "do": "run"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "dust"
        ]
      }
    ]
  },
  {
    "mood": "funny",
    "beats": [
      {
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "talk"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "Fabius",
        "set": "1a821440343167440e728359",
        "framing": "medium",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "think",
            "do": "enter"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ],
        "label": {
          "text": "fabius",
          "on": "6642d4e4567e3633af7e51ea"
        }
      },
      {
        "cue": "shadowed",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "stand"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          }
        ],
        "light": "day",
        "move": "pan"
      },
      {
        "cue": "picked",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry",
            "do": "run"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "shocked",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "Romans",
        "set": "1a821440343167440e728359",
        "framing": "medium",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "happy"
          },
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "compliment",
        "set": "1a821440343167440e728359",
        "framing": "close",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "sad"
          }
        ],
        "light": "day",
        "move": "push"
      },
      {
        "cue": "Yet",
        "set": "1a821440343167440e728359",
        "framing": "medium",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "proud"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "sparkles"
        ]
      }
    ]
  },
  {
    "mood": "epic",
    "beats": [
      {
        "set": "1a821440343167440e728359",
        "framing": "medium",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "216",
        "insert": {
          "kind": "year",
          "value": "216 BC",
          "label": "Cannae"
        }
      },
      {
        "cue": "Cannae",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "dust"
        ],
        "label": {
          "text": "cannae",
          "on": "set"
        }
      },
      {
        "cue": "closed",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "point"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "angry",
            "do": "run"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "Tens",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "sad"
          }
        ],
        "light": "dusk",
        "move": "pull",
        "fx": [
          "dust"
        ]
      }
    ]
  },
  {
    "mood": "tense",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "talk"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "push"
      },
      {
        "cue": "Rome",
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "sad",
            "do": "exit"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "delaying",
        "set": "1a821440343167440e728359",
        "framing": "close",
        "cast": [
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "happy"
          }
        ],
        "light": "day",
        "move": "push"
      }
    ]
  },
  {
    "mood": "sad",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "happy"
          }
        ],
        "light": "day",
        "move": "pan"
      },
      {
        "cue": "Most",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry"
          }
        ],
        "light": "day",
        "move": "push"
      },
      {
        "cue": "Rome",
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "proud",
            "do": "enter"
          },
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "pull",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "machines",
        "set": "bdf9e78aa7654037e298f289",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "think"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "sad"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "Year",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "stand"
          }
        ],
        "light": "dusk",
        "move": "pull",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "nothing",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "dusk",
        "move": "push"
      }
    ]
  },
  {
    "mood": "epic",
    "beats": [
      {
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "stand"
          }
        ],
        "light": "dusk",
        "move": "pull"
      },
      {
        "cue": "Scipio",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "medium",
        "cast": [
          {
            "art": "2f46f300f65026fb53eb99a5",
            "pose": "proud",
            "do": "enter"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "walk"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "glints"
        ],
        "label": {
          "text": "scipio",
          "on": "2f46f300f65026fb53eb99a5"
        }
      },
      {
        "cue": "Carthage",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "glints"
        ]
      },
      {
        "cue": "202",
        "insert": {
          "kind": "year",
          "value": "202 BC",
          "label": "Zama"
        }
      },
      {
        "cue": "elephants",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "angry",
            "do": "run"
          },
          {
            "art": "2f46f300f65026fb53eb99a5",
            "pose": "point"
          },
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "stand"
          }
        ],
        "light": "day",
        "move": "pan",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "lost",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "dusk",
        "move": "push",
        "fx": [
          "dust"
        ]
      }
    ]
  },
  {
    "mood": "sad",
    "beats": [
      {
        "title": "The Exile"
      },
      {
        "cue": "became",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "talk"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "glints"
        ]
      },
      {
        "cue": "Rome",
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry"
          }
        ],
        "light": "day",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "fled",
        "set": "46c300e3fe0b61aef8a796b6",
        "framing": "wide",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "exit"
          }
        ],
        "light": "night",
        "move": "pan",
        "fx": [
          "stars",
          "glints"
        ]
      },
      {
        "cue": "asking",
        "set": "1a821440343167440e728359",
        "framing": "close",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "point"
          }
        ],
        "light": "day",
        "move": "push"
      },
      {
        "cue": "soldiers",
        "set": "eb26a552138b64175036a69e",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "angry",
            "do": "enter"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "stand"
          }
        ],
        "light": "night",
        "move": "push",
        "fx": [
          "embers"
        ]
      },
      {
        "cue": "poison",
        "set": "eb26a552138b64175036a69e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "sad"
          }
        ],
        "light": "fire",
        "move": "push",
        "fx": [
          "embers"
        ]
      }
    ]
  },
  {
    "mood": "sad",
    "beats": [
      {
        "set": "6d7080db88c913e9c814743e",
        "framing": "wide",
        "cast": [
          {
            "art": "52fb591c2c8732c49651eb6d",
            "pose": "walk",
            "do": "enter"
          },
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "walk",
            "do": "enter"
          }
        ],
        "light": "gloom",
        "move": "pan",
        "fx": [
          "rain",
          "glints"
        ]
      },
      {
        "cue": "One",
        "set": "6d7080db88c913e9c814743e",
        "framing": "close",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "proud"
          }
        ],
        "light": "gloom",
        "move": "push",
        "fx": [
          "rain"
        ]
      },
      {
        "cue": "Hannibal",
        "set": "d10300de7cd87d2d2028a36e",
        "framing": "medium",
        "cast": [
          {
            "art": "7fbea6639970af5c3a554845",
            "pose": "proud"
          },
          {
            "art": "e4ccd5a4aeb589a93e5b9ea4",
            "pose": "happy"
          }
        ],
        "light": "dusk",
        "move": "push",
        "fx": [
          "dust"
        ]
      },
      {
        "cue": "Rome",
        "set": "1a821440343167440e728359",
        "framing": "wide",
        "cast": [
          {
            "art": "7cdf3194ff4d13409a3093d9",
            "pose": "proud"
          },
          {
            "art": "6642d4e4567e3633af7e51ea",
            "pose": "stand"
          }
        ],
        "light": "dusk",
        "move": "pull",
        "fx": [
          "dust"
        ]
      }
    ]
  }
];
export const Scene: FC<BaseProps> = (props) => <Chronicle {...props} shots={shots} />;
