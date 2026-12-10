import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { GymMotion, type MotionShot } from "../src/gymmotion";
const shots: MotionShot[] = [
  {
    "kind": "title",
    "pose": "think",
    "headline": "6 p.m. lift, noon fuel",
    "accent": "noon",
    "props": [
      "noon-sandwich"
    ],
    "cue": "noon"
  },
  {
    "kind": "stat",
    "pose": "squat",
    "headline": "Legs quit by set three",
    "value": "6h",
    "unit": "since eating",
    "cue": "six"
  },
  {
    "kind": "pose",
    "pose": "point",
    "headline": "The fix: easy carbs",
    "accent": "carbs",
    "tags": [
      "easy carbs",
      "sized to timing"
    ],
    "cue": "carbs"
  },
  {
    "kind": "pose",
    "pose": "deadlift",
    "headline": "Hard sets run on carbs",
    "accent": "carbs",
    "tags": [
      "fuel: carbs",
      "sandwich: gone"
    ],
    "cue": "carbs"
  },
  {
    "kind": "stat",
    "pose": "talk",
    "headline": "Hours away? Real meal",
    "value": "2–3h",
    "unit": "out: real meal",
    "props": [
      "rice-chicken-plate"
    ],
    "cue": "meal"
  },
  {
    "kind": "show",
    "pose": "point",
    "headline": "Minutes out? Go small",
    "props": [
      "banana",
      "toast-with-honey"
    ],
    "items": [
      "Banana",
      "Toast + honey"
    ],
    "cue": "small"
  },
  {
    "kind": "stat",
    "pose": "think",
    "headline": "Double cheeseburger?",
    "value": "40 min",
    "unit": "before leg day",
    "props": [
      "double-cheeseburger"
    ],
    "cue": "cheeseburger"
  },
  {
    "kind": "pose",
    "pose": "squat",
    "headline": "Fat digests slowly",
    "accent": "slowly",
    "tags": [
      "fat = slow",
      "still there"
    ],
    "cue": "slowly"
  },
  {
    "kind": "show",
    "pose": "thumbsup",
    "headline": "Noon sandwich? Banana at 5",
    "props": [
      "banana"
    ],
    "items": [
      "Banana at 5"
    ],
    "cue": "banana"
  },
  {
    "kind": "steps",
    "pose": "point",
    "headline": "Check the clock first",
    "items": [
      "Hours away: real meal",
      "Minutes away: banana"
    ],
    "cue": "clock"
  }
];
export const Scene: FC<BaseProps> = (props) => <GymMotion {...props} shots={shots} />;
