// Tiny Cinema (style id tinycinema): one directed 3D scene per narration paragraph. The scene is code for the director
// skill's stage (prompts/director); everything it does is timed by the narrator's words.
import type { Segment } from "../src/types";
import { cueTime, type Cue } from "./whatif.ts";

/** Music beds the skill can play (prompts/director/lib/sound.js). */
export const BEDS = ["warm", "wonder", "night", "tense", "bright", "air"] as const;
/** Where a line of words may stand: its top, as a share of the frame height. Clear of the phone app's own buttons. */
export const PLACES = { top: 0.11, low: 0.64 } as const;
export const HOLD = 2.2; // seconds the last picture stays after the voice ends
export const SIZE = [1080, 1920] as const;

export type CinemaCue = Cue & { id: string };
export type CinemaShot = {
  title: string;
  /** What the viewer sees, for the reader of the storyboard; the picture itself is `draw`. */
  story: string;
  /** Body of scene(at, d, L), which returns the skill's film({...}) object. */
  draw: string;
  cues: CinemaCue[];
  labels: Record<string, string>;
  /** Which label comes up on which cue, and where. */
  words?: { label: string; cue: string; place: keyof typeof PLACES }[];
  /** The music falls silent just before this cue. */
  hush?: string;
  /** Drawings every scene shares. On the first shot only. */
  world?: string;
  /** The film's music bed. On the first shot only. */
  bed?: (typeof BEDS)[number];
};
export type TimedScene = { start: number; end: number; at: Record<string, number> };

/** Scenes on the film clock: `at` holds each cue in seconds since its scene began. */
export function timeScenes(shots: Pick<CinemaShot, "cues">[], segments: Segment[], duration?: number): TimedScene[] {
  return shots.map((shot, i) => {
    const seg = segments[i], start = i ? seg.start : 0, end = segments[i + 1]?.start ?? duration ?? seg.end;
    return { start, end, at: Object.fromEntries(shot.cues.map((c) => [c.id, Math.min(end - start, Math.max(0, cueTime(seg, c) - start))])) };
  });
}

/** When the music is silent, in film seconds: a breath before each hushed cue, and back just after it. */
export function hushes(shots: Pick<CinemaShot, "cues" | "hush">[], segments: Segment[], duration?: number): [number, number][] {
  return timeScenes(shots, segments, duration).flatMap((s, i): [number, number][] => {
    const cue = shots[i].hush, t = cue === undefined ? undefined : s.at[cue];
    return t === undefined ? [] : [[Math.max(0, s.start + t - 0.7), s.start + t + 0.15]];
  });
}
