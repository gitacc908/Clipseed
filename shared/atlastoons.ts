// The Atlas Toons storyboard: one 3D scene per narration paragraph, built in Three.js code, filmed from several angles that
// cut on spoken words.
import type { Segment } from "../src/types";
import { cueTime, type Cue } from "./whatif.ts";
import { SOUNDS } from "./kutzergast.ts";

export { SOUNDS };
export type AtlasCue = Cue & { id: string; sound?: keyof typeof SOUNDS; /** The picture cuts to a new angle or place on this word. */ cut?: boolean };
export type AtlasShot = {
  title: string;
  /** What the viewer sees, for the reader of the storyboard; the picture itself is `draw`. */
  story: string;
  draw: string;
  cues: AtlasCue[];
  labels: Record<string, string>;
  /** Characters, props and sets every scene shares. On the first scene only. */
  world?: string;
};
/** `at`: each cue in seconds since the scene began. `cuts`: where each view starts, the first at 0. */
export type TimedScene = { start: number; end: number; at: Record<string, number>; labels: Record<string, string>; cuts: number[] };
export type Caption = { text: string; start: number; end: number };

export function timeScenes(shots: AtlasShot[], segments: Segment[], duration?: number): TimedScene[] {
  return shots.map((shot, i) => {
    const seg = segments[i], start = i ? seg.start : 0, end = segments[i + 1]?.start ?? duration ?? seg.end;
    const at = Object.fromEntries(shot.cues.map((c) => [c.id, Math.max(0, cueTime(seg, c) - start)]));
    const cuts = [0, ...shot.cues.filter((c) => c.cut).map((c) => at[c.id]).filter((s) => s > 0.25 && s < end - start - 0.25)];
    return { start, end, at, labels: shot.labels, cuts };
  });
}

/** The skill's captions: a breath of one to three words at a time, split at punctuation and pauses. */
export function captionsOf(segments: Segment[]): Caption[] {
  const out: Caption[] = [];
  for (const seg of segments) {
    const words = seg.words ?? [], spoken = seg.text.split(/\s+/).filter(Boolean);
    // Recordings can return bare words; the script has their punctuation.
    const list = words.map((w, i) => ({ ...w, w: (words.length === spoken.length ? spoken[i] : w.w).trim() })).filter((w) => w.w);
    const spaced = /\s/.test(seg.text.trim());
    let group: typeof list = [];
    const text = () => group.map((w) => w.w).join(spaced ? " " : "");
    const flush = () => { if (group.length) out.push({ text: text(), start: group[0].start, end: group[group.length - 1].end }); group = []; };
    list.forEach((w, i) => {
      if (group.length && (text() + " " + w.w).length > (spaced ? 15 : 7)) flush();
      group.push(w);
      if (/[.,!?;:…。、，！？—]["”’)]*$/.test(w.w) || (list[i + 1] && list[i + 1].start - w.end > 0.35) || (spaced && group.length === 3)) flush();
    });
    flush();
  }
  // A caption stays until the next one, or half a second into a pause.
  return out.map((c, i) => ({ ...c, end: Math.min(out[i + 1]?.start ?? Infinity, c.end + 0.5) }));
}
