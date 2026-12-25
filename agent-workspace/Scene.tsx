import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { GainScanReel, type GainScanShot } from "../src/gainscan";
const shots: GainScanShot[] = [
  {
    "kind": "hook",
    "muscle": "Upper back",
    "exercise": "Chest-Supported Row",
    "view": "side",
    "title": "Lighter isn't backwards",
    "clip": "e226ff51dd24271d5d3518140b97d4ec"
  },
  {
    "kind": "board",
    "board": "compare",
    "heading": "Who's pulling?",
    "wrong": [
      "Leaning moves weight"
    ],
    "right": [
      "Pinned, back pulls"
    ],
    "cues": [
      "balanceo",
      "Pegado"
    ]
  },
  {
    "kind": "exercise",
    "view": "side",
    "exercise": "Chest-Supported Row",
    "dose": "3x10",
    "cue": "codos",
    "clip": "e226ff51dd24271d5d3518140b97d4ec"
  },
  {
    "kind": "exercise",
    "view": "front",
    "exercise": "Band lat pulldown",
    "clip": "1a0bf955ce64c38f5d225a39d33541fa",
    "dose": "3x12",
    "cue": "codos"
  },
  {
    "kind": "exercise",
    "view": "front",
    "exercise": "Band Pull-Apart",
    "dose": "2x15",
    "cue": "banda",
    "clip": "dfd782ceab578ce75c0e3c95effde7f2"
  },
  {
    "kind": "end",
    "view": "three-quarter",
    "headline": "Beat it by one rep",
    "cta": "Logged in GainScan",
    "clip": "b8b6fb2840f17f01a1ceba3595738dff"
  }
];
export const Scene: FC<BaseProps> = (props) => <GainScanReel {...props} shots={shots} />;
