// The kutzergast style's storyboard: one shot per narration paragraph, drawn in Canvas code, timed by spoken words.
import type { Segment } from "../src/types";
import { cueTime, type Cue } from "./whatif.ts";

export const ENTRANCES = ["cut", "dive", "pull", "whip", "flash", "fade"] as const;
/** Sound effects a shot may place on a spoken word, with the level each one plays at. */
export const SOUNDS = {
  whoosh: 0.8, whoosh_soft: 0.8, swish: 0.8, boom_low: 1, hit: 0.9, thump: 0.9, slam: 0.7, impact_digital: 0.7, ding: 0.55, done: 0.6,
  pop: 0.6, plop: 0.7, blip: 0.5, tick: 0.6, bell: 0.45, land: 0.8, wood: 0.7, tear: 0.6, crumple: 0.6, shutter: 0.6,
} as const;
/** Browser names a drawing may use for its own variables (top, parent…): the engine hides the browser's ones from it. */
export const HIDDEN = ["top", "parent", "self", "frames", "location", "history", "performance", "Image", "crypto", "window", "document", "globalThis", "fetch"];
export const AMBIENCES = ["amb_wind", "amb_rain", "amb_fire"] as const;

export type KutzCue = Cue & { id: string; sound?: keyof typeof SOUNDS; fast?: boolean };
export type KutzShot = {
  title: string;
  /** What the viewer sees, for the reader of the storyboard; the picture itself is `draw`. */
  story: string;
  draw: string;
  cues: KutzCue[];
  labels: Record<string, string>;
  enter?: { kind: (typeof ENTRANCES)[number]; x?: number; y?: number };
  ambience?: (typeof AMBIENCES)[number];
  /** Drawings every shot shares (the recurring subject, its props and settings). On the first shot only. */
  world?: string;
};
export type TimedShot = {
  start: number; end: number; at: Record<string, number>; labels: Record<string, string>; enter?: KutzShot["enter"]; blur: [number, number][];
};

/** Shots on the film clock: `at` holds each cue in seconds since its shot began. */
export function timeShots(shots: KutzShot[], segments: Segment[], duration?: number): TimedShot[] {
  return shots.map((shot, i) => {
    const seg = segments[i], start = i ? seg.start : 0, end = segments[i + 1]?.start ?? duration ?? seg.end;
    const at = Object.fromEntries(shot.cues.map((c) => [c.id, Math.max(0, cueTime(seg, c) - start)]));
    return { start, end, at, labels: shot.labels, enter: i ? shot.enter : undefined,
      blur: shot.cues.filter((c) => c.fast).map((c): [number, number] => [start + at[c.id] - 0.14, start + at[c.id] + 0.46]) };
  });
}
