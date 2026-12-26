import type { Score } from "./whatif-ensemble.ts";
// Saved drawings are bounded vector data. No SVG markup, scripts, fonts or links.
export type Drawing = {
  name: string;
  parts: [string, string, ("tick" | "swing" | "float" | "pulse")?][];
};
export type Design = {
  holder?: "partner" | "hero";
  friendVoice?: "mira" | "default";
  air?: "leaves" | "dust" | "breeze" | "still";
  dressing?: "bottle" | "ball" | "plant" | Drawing;
  edge?: "left" | "right";
  object?: Drawing;
  location?: string;
  backdrop?: string;
};
export type Gesture = [number, number, number, number][];
export type Delivery = "curious" | "dry" | "rush" | "hushed" | "warm";
export type Move = "push" | "pull" | "slide" | "still";

export function gestureAt(keys: Gesture, p: number) {
  // Cubic easing into each key. Blend to the current live pose at either end.
  const ease = (x: number) => x * x * (3 - 2 * x);
  const first = keys[0],
    last = keys[keys.length - 1];
  if (p <= first[0])
    return { key: first, weight: ease(Math.max(0, p / first[0])) };
  if (p >= last[0])
    return { key: last, weight: ease(Math.max(0, (1 - p) / (1 - last[0]))) };
  const i = keys.findIndex((k) => k[0] >= p);
  const a = keys[i - 1],
    b = keys[i],
    u = ease((p - a[0]) / (b[0] - a[0]));
  return { key: a.map((v, j) => v + (b[j] - v) * u), weight: 1 };
}

export const impacts = new Set([
  "sideFall",
  "relayFall",
  "jump",
  "stamp",
  "slip",
  "topple",
  "drop",
  "kickback",
  "collide",
  "dock",
]);

// One clock drives both the animated dial and the delayed room sounds.
const ranges = new WeakMap<Score, { start: number; end: number }[]>();
export function heldSounds(tracks: Score) {
  const cached = ranges.get(tracks);
  if (cached) return cached;
  const waits: { start: number; end: number }[] = [];
  for (const e of tracks.events) {
    const last = waits.at(-1);
    if (e.sound === "hold" && last?.end !== Infinity)
      waits.push({ start: e.start, end: Infinity });
    if (e.sound === "release" && last?.end === Infinity) last.end = e.frame;
  }

  ranges.set(tracks, waits);
  return waits;
}
export function tickAt(tracks: Score, frame: number) {
  const ranges = heldSounds(tracks);
  if (!ranges.length) return Math.floor(frame / tracks.fps);
  const active = ranges.find((r) => frame >= r.start && frame < r.end);
  return active && Number.isFinite(active.end)
    ? -Math.ceil((active.end - frame) / tracks.fps)
    : 0;
}
