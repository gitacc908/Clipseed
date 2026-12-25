// Producer and player share one clock. No time or state is derived from the previous render call.
import type { Segment } from "../src/types";
export type Cue = { phrase: string; occurrence: number };
export const finishes = {
  join: "together",
  close: "shut",
  strain: "braced",
  hover: "hovering",
  drop: "landed",
  handoff: "passed",
  grip: "held",
  float: "raised",
  lower: "landed",
  release: "free",
  open: "open",
  look: "looking",
  relax: "relaxed",
  talk: "spoken",
  startle: "startled",
  point: "pointing",
} as const;
export const angles = ["wide", "door", "grip", "wheels", "face", "track"] as const;
export const hallAngles = ["hall", "reverse", "exchange", "hero", "sister"] as const;
export type Actor = "hero" | "sister";
export type Motion = {
  id: string;
  to?: Actor;
  subject: Actor | "fridge";
  target: string;
  action: keyof typeof finishes;
  cue: Cue;
  endCue?: Cue;
  complete: string;
  emotion?: string;
  remember?: string;
  payoff?: string;
  learns?: string;
  reveal?: string;
};
type View = {
  floorDetail?: boolean;
  doorDetail?: boolean;
  solo?: boolean;
  event: string;
  art?: string;
  angle: "insert" | (typeof angles)[number] | (typeof hallAngles)[number];
  cue?: Cue;
};
export type Passage = { version: 2; place: string; events: Motion[]; views: View[]; art?: string };
type TimedEvent = Motion & { frame: number; start: number; end: number; passage: number };
export type Tracks = {
  events: TimedEvent[];
  views: (View & { frame: number; passage: number; place: string })[];
  fps: number;
};

const clean = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
const spaced = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]/u;
// Match words, not the 'in' inside 'ring'. Han and kana need no word boundaries.
export function cueOffset(text: string, cue: Cue) {
  if (
    typeof cue?.phrase !== "string" ||
    !clean(cue.phrase) ||
    !Number.isInteger(cue.occurrence) ||
    cue.occurrence < 1
  )
    throw Error("Use a spoken phrase and a positive occurrence.");
  const line = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ");
  const term = cue.phrase
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
  let left = cue.occurrence;
  for (let i = line.indexOf(term); i >= 0; i = line.indexOf(term, i + 1)) {
    if (spaced.test(term[0]) && spaced.test(line[i - 1] || "")) continue;
    if (spaced.test(term.at(-1)!) && spaced.test(line[i + term.length] || "")) continue;
    if (!--left) return clean(line.slice(0, i)).length;
  }
  throw Error(`Missing “${cue.phrase}” occurrence ${cue.occurrence}.`);
}
export function cueTime(seg: Segment, cue: Cue) {
  const pos = cueOffset(seg.text, cue),
    size = clean(seg.text).length;
  const words = seg.words || [],
    recorded = words.map((w) => clean(w.w)).join("");
  // Services may split a contraction or return one word spanning an entire CJK clause.
  let offset = recorded === clean(seg.text) ? pos : Math.round((pos * recorded.length) / size);
  for (const w of words) {
    const n = clean(w.w).length;
    if (offset < n) return w.start + ((w.end - w.start) * offset) / n;
    offset -= n;
  }
  return seg.start + ((seg.end - seg.start) * pos) / size;
}
export const physical = [
  "grip",
  "float",
  "open",
  "close",
  "lower",
  "release",
  "handoff",
  "drop",
  "hover",
  "join",
];
// A listening cutaway doesn't move the carrier through the doorway. Both the
// storyboard validator and the recorded tracks must agree on the carrier's room.
export const listenerCutaway = (place: string, s: Passage) =>
  s.place === "hall" &&
  place === "kitchen" &&
  s.events.every((e) => e.subject === "sister" && !physical.includes(e.action) && e.target !== "case");
export function compileTracks(shots: Passage[], segments: Segment[], fps: number): Tracks {
  if (!shots.length || shots.length !== segments.length)
    throw Error("Each What If passage needs one timed segment.");
  const tracks: Tracks = { events: [], views: [], fps };
  let place = "";
  let available = 0,
    prior: TimedEvent | undefined;
  shots.forEach((s, i) => {
    const solo = listenerCutaway(place, s);
    if (!solo && s.place !== "insert") place = s.place;
    const seg = segments[i],
      first = Math.round(seg.start * fps),
      limit = Math.round(seg.end * fps);
    const frameOf = (c: Cue) => Math.round(cueTime(seg, c) * fps);
    for (const e of s.events) {
      const frame = frameOf(e.cue);
      let start = frame,
        end = frame + 12;
      if (e.action === "grip") {
        start = Math.max(first, frame - 9);
        end = frame;
        if (!i && !tracks.events.length && cueOffset(seg.text, e.cue) === 0) start = end = first - 1;
      }
      if (e.action === "float") {
        start = frame - 10;
        end = frame + 13;
      }
      if (e.action === "open" || e.action === "close") {
        start = frame - 5;
        end = frame + 16;
      }
      if (e.action === "drop") {
        start = frame - 5;
        end = frame + 4;
      }
      if (e.action === "join") {
        start = frame - 9;
        end = frame + 5;
      }
      if (e.action === "hover") {
        start = frame;
        end = frame + 14;
      }
      if (e.action === "handoff") {
        // Reserve time for both hands on the bar when a lift immediately precedes a transfer.
        if (prior?.action === "float" && prior.end > frame - 6) {
          prior.end = available = Math.max(prior.start + 5, frame - 6);
        }
        const reach = Math.min(13, frame - Math.max(available, first));
        start = frame - reach;
        end = frame + reach;
        if (reach < 3) {
          start = available > frame ? available : frame;
          end = start + 12;
        }
      }
      if (e.action === "lower") {
        end = frameOf(e.endCue!);
        // A short translated phrase can leave only a few frames to land.
        // Anticipate the descent and keep the recorded contact word fixed.
        start = Math.min(frame - 1, end - 10);
      }
      if (e.action === "release") {
        start = frame + 1;
        end = frame + 9;
      }
      if (physical.includes(e.action)) {
        const preHeld = e.action === "grip" && end < first;
        start = preHeld ? first - 1 : Math.max(start, available, first);
        if (
          prior &&
          start > frame &&
          prior.end > frame &&
          prior.start < frame &&
          ["open", "close", "float"].includes(prior.action)
        ) {
          prior.end = frame;
          start = frame;
        }
        if (e.action === "lower" && end <= start)
          throw Error(`Passage ${i + 1}, frame ${frame}: no time to land ${e.id} on its cue.`);
        end = Math.max(start + 1, end);
        available = end;
        if (end > Math.round(segments.at(-1)!.end * fps))
          throw Error(`Passage ${i + 1}, frame ${frame}: too little time to finish ${e.id}.`);
      }
      const timed = { ...e, frame, start, end, passage: i };
      if (physical.includes(e.action)) prior = timed;
      tracks.events.push(timed);
    }
    s.views.forEach((v, j) => {
      const ev = s.events.find((e) => e.id === v.event)!;
      const frame = j === 0 ? first : frameOf(v.cue ?? ev.cue);
      const last = tracks.views.at(-1);
      if (
        j &&
        (frame >= limit || frame <= last!.frame || (frame - last!.frame < 3 && last!.angle === v.angle))
      )
        return;
      tracks.views.push({
        ...v,
        floorDetail: v.angle === "exchange" && s.events.some((e) => e.action === "hover"),
        doorDetail: v.angle === "door" && !s.events.some((e) => e.action === "open" || e.action === "close"),
        solo,
        art: s.art,
        passage: i,
        place: s.place,
        frame,
      });
    });
  });
  return tracks;
}
export const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, p)));
export function sample(tracks: Tracks, frame: number) {
  let view = tracks.views[0];
  for (const v of tracks.views) {
    if (v.frame > frame) break;
    view = v;
  }
  let lift = 0,
    door = 0,
    grab = 0,
    owner: Actor | undefined;
  let acting: TimedEvent | undefined, sister: TimedEvent | undefined;
  let previousHero: TimedEvent | undefined, previousSister: TimedEvent | undefined;
  let side = 1,
    heroGrip = 0,
    sisterGrip = 0,
    together = 0,
    hover = 0,
    impact = 0;
  let casePlace = "kitchen";
  const places = tracks.views;
  for (const v of places) {
    if (v.frame > frame) break;
    if (v.place !== "insert") {
      casePlace = v.place;
      break;
    }
  }
  for (const e of tracks.events) {
    if (frame < e.start) continue;
    const p = ease((frame - e.start) / Math.max(1, e.end - e.start));
    if (e.subject === "hero" && frame >= e.frame) {
      previousHero = acting;
      acting = e;
    }
    if (e.subject === "sister" && frame >= e.frame + 3) {
      previousSister = sister;
      sister = e;
    }
    switch (e.action) {
      case "grip":
        grab = p;
        owner = e.subject as Actor;
        side = owner === "hero" ? 1 : -1;
        heroGrip = side > 0 ? p : 0;
        sisterGrip = side < 0 ? p : 0;
        break;
      case "handoff": {
        const direction = e.subject === "hero" ? 1 : -1;
        const take = ease(p * 2.7),
          give = 1 - ease((p - 0.63) * 2.7);
        side = direction * (1 - 2 * p);
        heroGrip = direction > 0 ? give : take;
        sisterGrip = direction > 0 ? take : give;
        owner = (frame < Math.round((e.start + e.end) / 2) ? e.subject : e.to) as Actor;
        break;
      }
      case "join":
        together = p;
        if (owner === "hero") sisterGrip = p;
        else heroGrip = p;
        break;
      case "hover":
        hover = p * (0.037 + 0.006 * Math.sin((frame - e.start) * 0.155));
        break;
      case "drop":
        lift = 1 - p;
        impact = Math.sin(Math.PI * ease((frame - e.end + 4) / 19));
        if (p === 1) casePlace = tracks.views.find((v) => v.passage === e.passage)!.place;
        break;
      case "close":
        door = 1 - p;
        break;
      case "float":
        lift = p;
        break;
      case "open":
        door = p;
        break;
      case "lower":
        lift = 1 - p;
        if (p === 1) casePlace = tracks.views.find((v) => v.passage === e.passage)!.place;
        break;
      case "release":
        grab = 1 - p;
        if (together || e.subject === "hero") heroGrip = grab;
        if (together || e.subject === "sister") sisterGrip = grab;
        together *= grab;
        if (p === 1) owner = undefined;
        break;
    }
  }
  return {
    view,
    frame,
    hover,
    impact,
    together,
    caseVisible: !view.solo && (!!owner || view.place === casePlace),
    side,
    heroGrip,
    sisterGrip,
    sister,
    previousHero,
    previousSister,
    t: frame / tracks.fps,
    lift,
    door,
    grab,
    owner,
    acting,
  };
}
export type Sample = ReturnType<typeof sample>;
