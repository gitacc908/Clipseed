// Clipseed artwork review ea0551b5c927950321353a3b564a4e2a3b3bdccfe5c2dc3550ac8eaf01469d80
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { ChalkGym, type GymShot } from "../src/chalkgym";

const shots: GymShot[] = [
  {
    "view": "rack",
    "title": "Look at his depth",
    "cue": "depth",
    "exercise": "goblet-squat-04e0ae17de",
    "phase": "middle",
    "fromPhase": "start",
    "rackVisible": false,
    "reps": [
      0,
      0
    ]
  },
  {
    "view": "muscles",
    "title": "The glutes: barely working",
    "cue": "The glutes",
    "exercise": "goblet-squat-04e0ae17de",
    "labels": [
      "Glutes"
    ],
    "marks": [
      "glutes"
    ],
    "highlight": [
      "glutes"
    ]
  },
  {
    "view": "muscles",
    "title": "Glutes extend a bent hip",
    "cue": "extend the hip",
    "exercise": "goblet-squat-crease-below-knee",
    "labels": [
      "Glutes"
    ],
    "marks": [
      "glutes"
    ],
    "highlight": [
      "glutes"
    ]
  },
  {
    "view": "muscles",
    "title": "What a goblet squat trains",
    "cue": "quads",
    "exercise": "goblet-squat-04e0ae17de",
    "labels": [
      "Quads",
      "Glutes",
      "Adductors",
      "Upper back"
    ],
    "marks": [
      "quads",
      "glutes",
      "adductors",
      "upper back"
    ],
    "highlight": [
      "quads",
      "glutes",
      "adductors",
      "upper-back"
    ]
  },
  {
    "view": "rack",
    "title": "Hip crease below the top of the knee",
    "cue": "below the top of your knee",
    "exercise": "goblet-squat-crease-below-knee",
    "phase": "end",
    "fromPhase": "start",
    "rackVisible": false,
    "reps": [
      0,
      0
    ]
  },
  {
    "view": "rack",
    "title": "Bell at your chest keeps you upright",
    "cue": "bell at your chest",
    "exercise": "goblet-squat-crease-below-knee",
    "phase": "end",
    "rackVisible": false,
    "reps": [
      0,
      0
    ]
  },
  {
    "view": "illustration",
    "title": "Back tucks under? Stop just above it",
    "cue": "lower back tucks under",
    "exercise": "goblet-back-tuck-vs-neutral-card"
  },
  {
    "view": "illustration",
    "title": "Heels lift? Widen your stance a touch",
    "cue": "heels lift",
    "exercise": "goblet-heel-lift-vs-flat-side-card",
    "marks": [
      "heels lift",
      "widen"
    ]
  },
  {
    "view": "log",
    "title": "Add load, not range",
    "cue": "sixteen",
    "exercise": "goblet-squat-crease-below-knee",
    "neutral": true,
    "labels": [
      "Step",
      "Load",
      "Reps"
    ],
    "marks": [
      "sixteen",
      "twenty"
    ],
    "loads": [
      1,
      2
    ],
    "loadLabels": [
      "16 kg",
      "20 kg"
    ],
    "values": [
      10,
      10
    ]
  },
  {
    "view": "rack",
    "title": "20 kg, crease below knee, 10 reps",
    "cue": "ten reps",
    "exercise": "goblet-squat-crease-below-knee",
    "fromPhase": "end",
    "rackVisible": false,
    "reps": [
      9,
      10
    ]
  }
];

export const Scene: FC<BaseProps> = (props) => <ChalkGym {...props} shots={shots} />;
