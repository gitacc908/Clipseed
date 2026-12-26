import type { FC } from "react";
import type { BaseProps } from "../src/types";
import { GainScanReel, type GainScanShot } from "../src/gainscan";
const shots: GainScanShot[] = [
  {
    "kind": "hook",
    "muscle": "Chest",
    "exercise": "Close-grip bench press",
    "view": "side",
    "title": "Stop benching too high",
    "aura": "dark",
    "track": "beats/Dark - Night Terrors 130 BPM.mp3",
    "clip": "7716c742ae879acc378cb7f9d19b0906"
  },
  {
    "kind": "exercise",
    "view": "three-quarter",
    "exercise": "Flat bench press",
    "dose": "3x6",
    "clip": "2a6996374205c1cc8c73d3ec22981d2f"
  },
  {
    "kind": "exercise",
    "view": "side",
    "exercise": "Close-grip bench press",
    "clip": "7716c742ae879acc378cb7f9d19b0906",
    "dose": "3x8"
  },
  {
    "kind": "exercise",
    "view": "side",
    "exercise": "Incline bench press",
    "clip": "2c8a4818e9593f3a6d7dbeb8d29d2ca8",
    "dose": "3x8"
  },
  {
    "kind": "exercise",
    "view": "three-quarter",
    "exercise": "Paused push-up",
    "clip": "ace3532d4c07868b6321b153a7b8ef17",
    "dose": "3x10"
  },
  {
    "kind": "exercise",
    "view": "side",
    "exercise": "Chest-supported row",
    "clip": "6468436e84a71708d742af8a053a490a",
    "dose": "3x10"
  },
  {
    "kind": "end",
    "view": "front",
    "headline": "Log every bench",
    "cta": "Try GainScan free",
    "clip": "556df6fcdcffa8a7d3edbb3718cd3988"
  }
];
export const Scene: FC<BaseProps> = (props) => <GainScanReel {...props} shots={shots} />;
