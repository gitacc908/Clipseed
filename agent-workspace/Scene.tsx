// Clipseed artwork review f354060c0508d1b8a7466c25baf4b7e7a33bdcb0141a83cc1d7765c3744b882c
import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { AnimeExplainer, type AnimeShot } from "../src/anime";

const shots: AnimeShot[] = [
  {
    "pose": "host",
    "heading": "Mira’s training log",
    "cue": "Mira"
  },
  {
    "pose": "point",
    "heading": "What did you train?",
    "cue": "train",
    "diagram": [
      "Last time",
      "Next session"
    ]
  }
];

export const Scene: FC<BaseProps> = (props) => <AnimeExplainer {...props} shots={shots} />;
