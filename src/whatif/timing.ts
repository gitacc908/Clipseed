import type { Segment } from "../types";
import type { WhatIfShot } from "./stage";

export function cutsFor(shots: WhatIfShot[], segments: Segment[], duration: number) {
  const suitcaseSets = new Set(
    shots.filter((s) => s.beats.some((b) => b.action === "pull" || b.action === "lift")).map((s) => s.place),
  );
  const cuts = shots.flatMap((s, i) => {
    const seg = segments[i];
    if (!seg) throw Error("What If needs a narration segment for every passage.");
    const count = seg.text.trim().split(/\s+/u).length;
    const min = Math.min(0.4, (seg.end - seg.start) / s.beats.length);
    let last = seg.start - min;
    return s.beats.map((beat, j) => {
      const fraction = (beat.word - 1) / Math.max(1, count);
      const words = seg.words || [];
      const when =
        words[Math.round(fraction * words.length)]?.start ?? seg.start + fraction * (seg.end - seg.start);
      const start =
        j === 0
          ? i === 0
            ? 0
            : seg.start
          : Math.max(last + min, Math.min(when, seg.end - min * (s.beats.length - j)));
      last = start;
      return {
        place: s.place,
        showCase: suitcaseSets.has(s.place),
        beat,
        start,
        end: duration,
        actionStart: start,
        actionEnd: duration,
      };
    });
  });
  // Changing lens during a movement keeps the animation clock running.
  let first = 0;
  for (let i = 0; i < cuts.length; i++) {
    const c = cuts[i],
      next = cuts[i + 1];
    c.end = next?.start ?? duration;
    if (next && !c.beat.art && !next.beat.art && c.place === next.place && c.beat.action === next.beat.action)
      continue;
    for (let j = first; j <= i; j++) {
      cuts[j].actionStart = cuts[first].start;
      cuts[j].actionEnd = c.end;
    }
    first = i + 1;
  }
  return cuts;
}
