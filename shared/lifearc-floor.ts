import type { ToonFilm, timeToon } from "./toontales.ts";

type Timed = ReturnType<typeof timeToon>;
export type FloorAction = {
  shot: number; what: string; time: number; duration: number;
  slide?: number; runner?: string;
  wearer?: string; foot?: "L" | "R"; recover?: boolean;
};

// Kept independent of the graphics engine so the film and the piece cache
// agree about which costume an actor wore on entering a later scene.
export function floorActions(film: ToonFilm, shots: Timed) {
  const events: FloorAction[] = [];
  for (const s of shots) {
    const directed = new Set<string>();
    for (const e of s.effects ?? []) {
      const wearer = e.lose ?? e.recover;
      if (e.slide == null && !wearer) continue;
      directed.add(e.what);
      events.push({ shot: s.i, what: e.what, time: s.at[e.on], duration: e.duration,
        ...(wearer ? { wearer, foot: e.foot ?? "R", recover: !!e.recover } : { slide: e.slide }) });
    }
    // Older storyboards have no keys for a shoe or rolling crockery.
    // Require a filmed detail, a placed prop, a performer and a cue.
    const runners = new Set(s.acts.filter((a) => a.do === "run").map((a) => a.who));
    const kicks = new Set(s.acts.filter((a) => a.do === "kick").map((a) => a.who));
    const runner = kicks.size === 1 ? [...kicks][0] : runners.size === 1 ? [...runners][0] : null;
    if (!runner || !runners.has(runner) || !s.story) continue;
    for (const v of s.views) {
      const id = v.of[0], p = film.props[id];
      if (v.size !== "insert" || v.study || !p || p.parts || directed.has(id) ||
          !s.props?.some((q) => q.what === id && !q.platform)) continue;
      const cue = s.at[v.on];
      if (p.kit === "shoe" && /\b(?:slipper|shoe|boot)\b/i.test(s.story) &&
          /\b(?:pulled off|comes off|flies off|left behind|kicks? off|loses? (?:a|one|her|his|their) (?:shoe|slipper|boot))\b/i.test(s.story) &&
          !/\b(?:never|nearly|almost|without|doesn't|does not) (?:lose|losing|loses|come|comes|fly|flies)\b/i.test(s.story) &&
          /^(?:lose|lost|loses|off|slipper|boot|shoe)$/.test(v.on)) {
        const foot = /\bleft (?:shoe|foot|boot|slipper) (?:bare|catches|lands|snags|comes off)\b/i.test(s.story) ? "L" : "R";
        events.push({ shot: s.i, time: cue + .13, what: id, duration: .5, wearer: runner, foot });
        directed.add(id);
      }
      if (["soup", "plate", "cup"].includes(p.kit) && Number.isFinite(s.at.roll ?? s.at.rolls) &&
          /\b(?:bowls?|cups?|plates?)\b.{0,64}\brolls?\b/i.test(s.story) &&
          !/\b(?:never|without|doesn't|does not|cannot|don't) roll\b/i.test(s.story)) {
        events.push({ shot: s.i, time: cue - .21, what: id, duration: 1.18, slide: 2.18, runner });
        directed.add(id);
      }
    }
  }
  return events.sort((a, b) => a.time - b.time);
}

export function enteringCostume(events: FloorAction[], start: number) {
  const lost = new Set<string>();
  for (const e of events) {
    if (!e.wearer || e.shot >= start) continue;
    const key = e.wearer + "/" + e.foot;
    if (e.recover) lost.delete(key);
    else lost.add(key);
  }
  return [...lost].sort();
}
