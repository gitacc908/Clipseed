// Clipseed artwork review cde1930a6907cf4ee55ba6c0b6968afd969ce0a6de5ad3267628e94f68ee529a
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { ChalkGym, type GymShot } from "../src/chalkgym";

const shots: GymShot[] = [
  {
    "view": "rack",
    "title": "Ready for the next set?",
    "cue": "Your squat timer says go.",
    "exercise": "squat-rest-timer-zero",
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
    "title": "Still can't brace? Take more time",
    "cue": "give yourself more time",
    "exercise": "squat-rest-hands-on-knees",
    "phase": "end",
    "fromPhase": "middle",
    "rackVisible": false,
    "reps": [
      0,
      0
    ]
  },
  {
    "view": "illustration",
    "title": "Start the timer when the set ends",
    "cue": "as soon as the set ends",
    "exercise": "leg-press-first-rest",
    "labels": [
      "Muscular endurance",
      "Muscle growth",
      "Heavy strength"
    ]
  },
  {
    "view": "rack",
    "title": "Muscular endurance · 30–60 s",
    "detail": "Example: two sets of 15 bodyweight squats",
    "cue": "high-rep bodyweight squats",
    "exercise": "bodyweight-squat-isolated-panels",
    "rackVisible": false,
    "reps": [
      0,
      15
    ]
  },
  {
    "view": "illustration",
    "title": "Muscle growth · 1–2 min",
    "cue": "losing reps on the leg press",
    "exercise": "leg-press-rest-comparison"
  },
  {
    "view": "rack",
    "title": "Heavy strength · 3–5 min",
    "detail": "Example heavy squat rest",
    "cue": "take another minute",
    "exercise": "heavy-squat-extra-minute",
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
    "title": "Planned reps back?",
    "detail": "Example set of 3 planned reps",
    "cue": "four minutes after that set",
    "exercise": "heavy-squat-four-minute-finish",
    "phase": "end",
    "fromPhase": "middle",
    "rackVisible": false,
    "reps": [
      2,
      3
    ],
    "labels": [
      "✓ Planned reps"
    ]
  }
];

export const Scene: FC<BaseProps> = (props) => <ChalkGym {...props} shots={shots} />;
