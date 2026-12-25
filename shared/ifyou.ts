// If You Were: one performance model shared by the storyboard check (server) and the renderer (src/ifyou).
// A passage holds views (one camera shot each). A view names a place, a framing and what each puppet does.
// Everything below is a pure function of time, so any frame can be drawn by any render worker.
import { cueOffset, cueTime, type Cue } from "./whatif.ts";

export const W = 1920, H = 1080;
/** Name → colour. The director picks names, so every film keeps one palette. */
export const COLORS: Record<string, string> = {
  coral: "#EE6A4C", yellow: "#EDBE2E", blue: "#2F6FC2", sky: "#6FA8DC", navy: "#2B3A67", teal: "#2A9D8F", green: "#2F8F5B",
  mint: "#8FCFB0", red: "#CF4037", rust: "#B4583A", orange: "#E8893A", pink: "#E58FA8", purple: "#7A5BB5", grey: "#8B909C",
  charcoal: "#474B59", white: "#EDEBE6", cream: "#EADFC8", brown: "#7A4F36", black: "#23222E",
};
export const SETS = ["classroom", "hallway", "gym", "cafeteria", "schoolfront", "street", "house", "kitchen", "livingroom", "bedroom",
  "diner", "hospital", "office", "lab", "park", "pond", "forest", "beach", "store", "studio", "stage", "stadium", "rooftop", "bus", "car",
  "space", "sky", "blank"] as const;
export const TIMES = ["day", "dusk", "night", "storm"] as const;
export const FRAMES = ["wide", "full", "medium", "close"] as const;
export const MOVES = ["hold", "push", "pull", "left", "right", "shake"] as const;
export const DEPTHS = ["front", "mid", "back"] as const;
export const FACINGS = ["front", "left", "right", "back"] as const;
export const EMOTIONS = ["neutral", "happy", "laugh", "smug", "sad", "cry", "worried", "scared", "shocked", "angry", "annoyed", "asleep", "strain"] as const;
export const POSES = ["stand", "talk", "walk", "run", "sneak", "sit", "desk", "sit_floor", "lie", "fall", "kneel", "crouch", "jump", "float",
  "wave", "point", "reach", "hold", "hold_up", "lift", "carry", "throw", "kick", "push", "pull", "shrug", "arms_crossed", "hands_hips",
  "cheer", "think", "phone", "pray", "hug", "shiver", "dance", "bow"] as const;
export const ITEMS = ["ball", "phone", "book", "notebook", "paper", "pencil", "backpack", "lunchtray", "pizza", "burger", "pancakes", "cup",
  "cake", "cash", "coin", "trophy", "medal", "star", "heart", "key", "lightbulb", "umbrella", "flower", "gift", "box", "microphone", "camera",
  "laptop", "tv", "glasses", "hat", "crown", "sock", "snowball", "rock", "cone", "sign", "balloon", "clock", "bell", "map", "letter", "bag",
  "car", "bus", "van", "bike", "skateboard", "cat", "dog", "bird", "fish", "rocket", "ufo", "planet", "moon", "sun", "meteor", "tree", "bush",
  "chair", "table", "bed", "door", "fridge", "vending", "locker", "lamp", "ladder", "flag", "hole", "puddle", "cloud", "bolt",
  "boat", "milk", "bowl", "rope", "apple", "egg", "plant", "robot", "dinosaur", "plane"] as const;
/** Sets with a sky. Weather falls only here. */
export const OUTDOORS = ["schoolfront", "street", "house", "park", "pond", "forest", "beach", "stadium", "rooftop", "space", "sky", "blank"];
export const FX = ["sparkle", "glow", "shock", "lightning", "rain", "snow", "meteors", "fire", "smoke", "confetti", "hearts", "crack", "dust", "freeze"] as const;
export const HAIR = ["none", "short", "curly", "long", "bun", "buns", "ponytail", "braids", "spiky", "cap", "beanie", "balding"] as const;
export const TOPS = ["hoodie", "tee", "jacket", "suit", "coat", "dress", "uniform"] as const;
export const EXTRAS = ["glasses", "tie", "scarf", "apron", "badge", "crown", "cape", "headphones"] as const;
export const HEIGHTS: Record<string, number> = { small: 0.74, kid: 1, teen: 1.1, adult: 1.22, tall: 1.34 };
export const SCREENS = ["chat", "post", "news", "counter", "bars", "paper", "list", "map", "calendar", "closeup"] as const;

type Of<T extends readonly string[]> = T[number];
export type Pose = Of<typeof POSES>;
export type Emotion = Of<typeof EMOTIONS>;
export type Facing = Of<typeof FACINGS>;
export type Character = {
  id: string; name: string; height: string; top: Of<typeof TOPS>; color: string; accent?: string; pants?: string;
  hair: Of<typeof HAIR>; hairColor?: string; extra?: Of<typeof EXTRAS>[];
};
export type Place = { set: Of<typeof SETS>; wall?: string; accent?: string; art?: string; sky?: "empty" };
export type Change = { cue: Cue; pose?: Pose; emotion?: Emotion; facing?: Facing; look?: string; hold?: string; glow?: boolean };
export type Actor = {
  who: string; x: number; to?: number; depth?: Of<typeof DEPTHS>; pose?: Pose; emotion?: Emotion; facing?: Facing;
  look?: string; hold?: string; glow?: boolean; then?: Change[];
};
/** A prop drawn for one film, in the same units as the library: x is centred, y runs from -h at the top to 0 on the ground. */
export type Prop = { w: number; h: number; parts: { d?: string; ellipse?: [number, number, number, number]; fill?: string; line?: number }[] };
export type Thing = { item: string; x: number; y?: number; to?: [number, number]; depth?: Of<typeof DEPTHS>; size?: number; color?: string; motion?: "still" | "spin" | "shake" | "grow" | "drop" | "float"; text?: string };
export type Effect = { kind: Of<typeof FX>; x?: number; y?: number };
export type Screen = {
  kind: Of<typeof SCREENS>; title?: string; lines?: { text: string; from?: "you" | "them"; mark?: "tick" | "cross" }[];
  value?: number; start?: number; unit?: string; bars?: { label: string; value: number }[]; who?: string; stamp?: string; item?: string; color?: string;
};
export type View = {
  cue?: Cue; place?: string; time?: Of<typeof TIMES>; frame?: Of<typeof FRAMES>; focus?: string[]; move?: Of<typeof MOVES>;
  cast?: Actor[]; crowd?: { count: number; pose?: Pose; emotion?: Emotion; facing?: Facing; look?: string }; things?: Thing[]; fx?: Effect[];
  say?: { who: string; text: string }; screen?: Screen;
};
export type IfShot = { place: string; views: View[]; cast?: Character[]; places?: Record<string, Place>; props?: Record<string, Prop> };
export type TimedView = View & { frame0: number; frame1: number; passage: number; index: number };

// ───────────── timing ─────────────
type Segment = { text: string; start: number; end: number; words?: { w: string; start: number; end: number }[] };
/** The recorded voice sets the cuts. Every worker compiles the same table from the same segments. */
export function compileViews(shots: IfShot[], segments: Segment[], fps: number, seconds: number): TimedView[] {
  const out: TimedView[] = [];
  shots.forEach((shot, i) => {
    const seg = segments[i];
    if (!seg) throw Error("If You Were needs one timed segment per passage.");
    shot.views.forEach((view, j) => {
      const at = j ? cueTime(seg, view.cue!) : i ? seg.start : 0;
      const last = out[out.length - 1];
      // A picture needs a moment to read: a cut that follows too closely waits.
      const frame0 = last ? Math.max(Math.round(at * fps), last.frame0 + Math.round(fps * 0.7)) : 0;
      out.push({ ...view, frame0, frame1: 0, passage: i, index: out.length });
    });
  });
  const total = Math.round(seconds * fps);
  out.forEach((v, i) => { v.frame1 = out[i + 1]?.frame0 ?? Math.max(total, v.frame0 + 1); });
  return out;
}
/** Exact words → a cue, taking the first occurrence that starts after `after` characters. */
export function findCue(text: string, phrase: string, after: number): { cue: Cue; offset: number } {
  for (let occurrence = 1; ; occurrence++) {
    const cue = { phrase, occurrence };
    const offset = cueOffset(text, cue); // throws once the phrase runs out
    if (offset > after) return { cue, offset };
  }
}

// ───────────── the puppet ─────────────
export const LEG = 52, ARM = 50, SHOE = 10, BODY = 100, HEAD = 54, SHOULDER = 32;
type Pair = [number, number];
/** Limb angles are absolute, in degrees from straight down, positive to the right of the picture. */
export type Rig = {
  dx: number; dy: number; rot: number; lean: number; tilt: number; aL: Pair; aR: Pair; lL: Pair; lR: Pair; thigh: number; shin: number; arm: number;
};
const REST: Rig = { dx: 0, dy: 0, rot: 0, lean: 0, tilt: 0, aL: [-11, -5], aR: [11, 5], lL: [-4, -3], lR: [4, 3], thigh: 1, shin: 1, arm: 1 };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const back = (v: number) => { const k = clamp(v) - 1; return 1 + 2.2 * k * k * k + 1.2 * k * k; };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** t — film time (loops), s — seconds since this pose began. */
export function rigOf(pose: Pose, t: number, s: number, seed = 0, side = false): Rig {
  const r: Rig = { ...REST, dy: Math.sin(t * 2.1 + seed) * 1.1, tilt: Math.sin(t * 0.9 + seed * 2) * 1.4 };
  const w = (f: number, a: number, p = 0) => Math.sin(t * f + seed + p) * a;
  const gait = (f: number, swing: number, bend: number) => {
    const a = Math.sin(t * f + seed), b = Math.cos(t * f + seed);
    r.lL = [a * swing, a * swing - Math.max(0, b) * bend]; r.lR = [-a * swing, -a * swing - Math.max(0, -b) * bend];
    r.dy = -Math.abs(b) * swing * 0.12 + swing * 0.1;
    return a;
  };
  switch (pose) {
    case "talk": r.aR = [26, 96 + w(5.2, 24)]; r.aL = [-15, -20 + w(3.1, 8)]; r.tilt += w(4.4, 2.6); break;
    case "walk": { const a = gait(7.4, 25, 34); r.aL = [-a * 24 - 3, -a * 24 + 10]; r.aR = [a * 24 + 3, a * 24 + 12]; r.lean = 3; break; }
    case "run": { const a = gait(13, 44, 72); r.aL = [-a * 46, -a * 46 + 72]; r.aR = [a * 46, a * 46 + 72]; r.lean = 13; r.dy -= 6; break; }
    case "sneak": { const a = gait(4.4, 27, 44); r.dy += 14; r.lean = 15; r.aL = [22 + a * 6, 88]; r.aR = [40 - a * 6, 100]; break; }
    case "sit":
      if (side) { r.dy = LEG; r.lL = [84, 4]; r.lR = [88, 8]; r.aL = [14, 58]; r.aR = [20, 64]; }
      else { r.dy = 36; r.thigh = 0.3; r.lL = [-22, -3]; r.lR = [22, 3]; r.aL = [-20, 14]; r.aR = [20, -14]; } break;
    case "desk": r.dy = 36; r.thigh = 0.3; r.lL = [-22, -3]; r.lR = [22, 3]; r.aL = [-34, 46]; r.aR = [34, -46 + w(6, 3)]; break;
    case "sit_floor": r.dy = LEG * 2 - 8; r.thigh = 0.62; r.shin = 0.86; r.lL = [-155, -20]; r.lR = [155, 20]; r.aL = [-26, 6]; r.aR = [26, -6]; break;
    case "lie": r.rot = -88; r.dy = LEG * 2 - 40; r.aL = [-16, -8]; r.aR = [18, 8]; r.tilt = 0; break;
    case "fall": { const k = ease(s / 0.55), bounce = Math.max(0, Math.sin((s - 0.55) * 11)) * Math.exp(-Math.max(0, s - 0.55) * 7) * (s > 0.55 ? 10 : 0);
      r.rot = -88 * k; r.dy = (LEG * 2 - 40) * k * k - bounce; const f = Math.sin(Math.PI * clamp(s / 0.7));
      r.aL = [-20 - 120 * f, -14 - 150 * f]; r.aR = [20 + 110 * f, 14 + 140 * f]; r.lR = [4 + 30 * f, 3 + 10 * f]; r.lL = [-4 + 14 * f, -3]; break; }
    case "kneel": r.dy = LEG - 14; r.shin = 0.26; r.lL = [-9, -4]; r.lR = [9, 4]; r.aL = [-12, 6]; r.aR = [12, -6]; break;
    case "crouch": r.dy = 46; r.lL = [-52, 24]; r.lR = [52, -24]; r.aL = [-24, 44]; r.aR = [24, -44]; r.lean = 4; break;
    case "jump": { const k = clamp(s / 0.75), up = Math.sin(Math.PI * k); r.dy = -92 * up; r.aL = [-20 - 100 * up, -10 - 142 * up]; r.aR = [20 + 100 * up, 10 + 142 * up];
      r.lL = [-6 - 20 * up, -3 + 44 * up]; r.lR = [6 + 20 * up, 3 - 44 * up]; break; }
    case "float": r.dy = -58 * ease(s / 0.9) + w(1.9, 7); r.aL = [-52, -66 + w(1.7, 6)]; r.aR = [52, 66 - w(1.7, 6)]; r.lL = [-7, -12 + w(1.4, 5)]; r.lR = [7, 16 + w(1.4, 5)]; r.rot = w(1.1, 2.5); break;
    case "wave": r.aR = [122, 168 + w(9, 20)]; break;
    case "point": r.aR = [80 * back(s / 0.25), 86 * back(s / 0.25)]; break;
    case "reach": r.aR = [76 * back(s / 0.3), 84 * back(s / 0.3)]; r.lean = 7; break;
    case "hold": r.aL = [-28, 56]; r.aR = [28, -56]; break;
    case "hold_up": r.aR = [124, 168]; break;
    case "lift": r.aL = [-122, -170]; r.aR = [122, 170]; r.dy += w(18, 0.8); r.arm = 1.34; break;
    case "carry": r.aL = [-34, 34]; r.aR = [34, -34]; r.lean = -4; break;
    case "throw": { const a = ease(s / 0.35), b = ease((s - 0.35) / 0.16); r.aR = [mix(mix(11, 128, a), 66, b), mix(mix(5, 176, a), 78, b)]; r.aL = [-34 * a, -48 * a]; r.lean = mix(-9 * a, 14, b); r.lR = [4 + 16 * a, 3 + 10 * a]; break; }
    case "kick": { const a = ease(s / 0.28), b = ease((s - 0.28) / 0.14); r.lR = [mix(-26 * a, 66, b), mix(-60 * a, 70, b)]; r.lean = mix(0, -12, b); r.aL = [-40, -58]; r.aR = [30, 44]; break; }
    case "push": r.aL = [66, 84]; r.aR = [78, 86]; r.lean = 14 + w(9, 1.2); r.lL = [-30, -32]; r.lR = [16, -4]; r.dy = 10; break;
    case "pull": r.aL = [62, 78]; r.aR = [72, 82]; r.lean = -15 + w(9, 1.4); r.lL = [4, -10]; r.lR = [34, 24]; r.dy = 10; break;
    case "shrug": { const k = back(s / 0.3); r.aL = [-24 * k - 5, -104 * k]; r.aR = [24 * k + 5, 104 * k]; r.tilt = 9 * k; break; }
    case "arms_crossed": r.aL = [-22, 72]; r.aR = [22, -72]; break;
    case "hands_hips": r.aL = [-52, 32]; r.aR = [52, -32]; break;
    case "cheer": r.aL = [-120 + w(9, 6), -152 + w(9, 9)]; r.aR = [120 + w(9, 6, 1), 152 + w(9, 9, 1)]; r.dy = -Math.abs(Math.sin(t * 6 + seed)) * 13; break;
    case "think": r.aR = [40, -128]; r.aL = [-24, 66]; r.tilt = 6; break;
    case "phone": r.aR = [30, -44]; r.aL = [-24, 44]; r.tilt = 5; break;
    case "pray": r.aL = [-40, 112]; r.aR = [40, -112]; r.tilt = 4; break;
    case "hug": r.aL = [30, 72]; r.aR = [52, 88]; r.lean = 7; break;
    case "shiver": r.aL = [-20, 76]; r.aR = [20, -76]; r.dx = w(46, 1.5); r.dy = 4; break;
    case "dance": r.dy = -Math.abs(w(7, 9)); r.aL = [-70 + w(7, 40), -120 + w(7, 40)]; r.aR = [70 + w(7, 40), 120 + w(7, 40)]; r.lean = w(3.5, 9); r.lL = [-12 + w(7, 8), 4]; r.lR = [12 + w(7, 8), -4]; break;
    case "bow": r.lean = 44 * ease(s / 0.5); r.aL = [-8, 6]; r.aR = [30, -30]; break;
  }
  return r;
}
export function blendRig(a: Rig, b: Rig, k: number): Rig {
  if (k >= 1) return b;
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(b) as (keyof Rig)[]) {
    const x = a[key], y = b[key];
    out[key] = Array.isArray(y) ? y.map((v, i) => mix((x as Pair)[i], v, k)) : mix(x as number, y as number, k);
  }
  return out as Rig;
}
export const rad = (d: number) => (d * Math.PI) / 180;
export const along = ([x, y]: Pair, angle: number, length: number): Pair => [x + Math.sin(rad(angle)) * length, y + Math.cos(rad(angle)) * length];
const turnAbout = ([x, y]: Pair, [cx, cy]: Pair, deg: number): Pair => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
};
/** Joints in puppet units: the ground under the feet is 0,0 and up is negative. */
export function joints(r: Rig, headScale = 1) {
  const hip: Pair = [r.dx, -(LEG * 2 + SHOE) + r.dy];
  const up = (x: number, y: number): Pair => turnAbout([hip[0] + x, hip[1] + y], hip, r.lean + r.rot);
  const neck = up(0, -BODY), sL = up(-SHOULDER, -BODY + 17), sR = up(SHOULDER, -BODY + 17);
  const head = turnAbout(turnAbout([hip[0], hip[1] - BODY - 40 * headScale - 4], [hip[0], hip[1] - BODY], r.tilt), hip, r.lean + r.rot);
  // Limbs follow the whole-body turn but not the lean, so a leaning puppet still plants its feet.
  const limb = (from: Pair, [a, b]: Pair, l1: number, l2: number) => { const mid = along(from, a - r.rot, l1); return [from, mid, along(mid, b - r.rot, l2)] as [Pair, Pair, Pair]; };
  const leg = (x: number, l: Pair) => limb(turnAbout([hip[0] + x, hip[1]], hip, r.rot), l, LEG * r.thigh, LEG * r.shin);
  return { hip, neck, head, angle: r.lean + r.rot, headAngle: r.lean + r.rot + r.tilt, armL: limb(sL, r.aL, ARM * r.arm, ARM * r.arm), armR: limb(sR, r.aR, ARM * r.arm, ARM * r.arm), legL: leg(-17, r.lL), legR: leg(17, r.lR) };
}

// ───────────── staging ─────────────
export const DEPTH = { front: { s: 1.95, y: 1005 }, mid: { s: 1.42, y: 868 }, back: { s: 0.86, y: 742 } } as const;
export type Staged = {
  actor: Actor; who: Character; seed: number; x: number; y: number; scale: number; headScale: number; flip: boolean; pose: Pose; emotion: Emotion;
  facing: Facing; look?: string; hold?: string; glow: boolean; rig: Rig; j: ReturnType<typeof joints>; head: { x: number; y: number; r: number }; since: number;
};
const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 40;

/** Named puppets never stand on top of each other: x is spread out while keeping the director's order. */
export function spread(cast: Actor[], people: Record<string, Character>): { x: number; to: number }[] {
  const solve = (xs: number[]) => {
    const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b] || a - b), out = [...xs];
    const flat = (i: number) => [cast[i].pose, ...(cast[i].then ?? []).map((c) => c.pose)].some((p) => p === "lie" || p === "fall");
    const half = (i: number) => ((flat(i) ? 150 : 66) * DEPTH[cast[i].depth ?? "front"].s * (HEIGHTS[people[cast[i].who]?.height] ?? 1)) / W * 100;
    for (let k = 1; k < order.length; k++) out[order[k]] = Math.max(out[order[k]], out[order[k - 1]] + (half(order[k]) + half(order[k - 1])) * 0.96);
    const last = order[order.length - 1], over = out[last] - Math.max(93, xs[last]);
    if (order.length > 1 && over > 0) {
      out[last] -= over;
      for (let k = order.length - 2; k >= 0; k--) out[order[k]] = Math.min(out[order[k]], out[order[k + 1]] - (half(order[k]) + half(order[k + 1])) * 0.96);
    }
    return out;
  };
  const from = solve(cast.map((a) => a.x)), to = solve(cast.map((a) => a.to ?? a.x));
  return cast.map((a, i) => ({ x: from[i], to: a.to === undefined ? from[i] : to[i] }));
}
const directional = new Set<Pose>(["walk", "run", "sneak", "push", "pull", "kick", "throw", "reach", "point", "hug"]);

/** Every named puppet of a view at film frame f. */
export function stageAt(view: TimedView, seg: Segment, people: Record<string, Character>, f: number, fps: number): Staged[] {
  const cast = view.cast ?? [], spots = spread(cast, people);
  const t = f / fps, start = view.frame0 / fps, length = Math.max(0.2, (view.frame1 - view.frame0) / fps);
  const list = cast.map((actor, i) => {
    const who = people[actor.who], seed = seedOf(actor.who + i);
    let now = { pose: actor.pose ?? "stand", emotion: actor.emotion ?? "neutral", facing: actor.facing, look: actor.look, hold: actor.hold, glow: !!actor.glow } as
      { pose: Pose; emotion: Emotion; facing?: Facing; look?: string; hold?: string; glow: boolean };
    let since = start, before: { pose: Pose; since: number } | undefined;
    for (const c of actor.then ?? []) {
      const at = Math.max(start, cueTime(seg, c.cue));
      if (t < at) break;
      if (c.pose && c.pose !== now.pose) { before = { pose: now.pose, since }; since = at; }
      const { cue: _, ...rest } = c;
      now = { ...now, ...rest } as typeof now;
    }
    // Someone travelling who is told to stand still walks there, and stops on arrival.
    const travel = spots[i].to !== spots[i].x, running = now.pose === "run";
    const need = Math.abs(spots[i].to - spots[i].x) / (running ? 52 : now.pose === "sneak" ? 14 : 24);
    const k = travel ? clamp((t - start) / Math.max(0.3, Math.min(length, need))) : 1;
    const x = mix(spots[i].x, spots[i].to, now.pose === "float" ? ease(k) : k);
    let pose = now.pose;
    if (travel && k < 1 && (pose === "stand" || pose === "talk")) pose = "walk";
    if (travel && k >= 1 && ["walk", "run", "sneak"].includes(pose)) pose = "stand";
    const heading = travel && k < 1 ? (spots[i].to < spots[i].x ? "left" : "right") : undefined;
    const facing: Facing = now.facing === "back" ? "back" : heading ?? now.facing ?? "front";
    const flip = facing === "left" && (directional.has(pose) || pose === "sit" || pose === "bow");
    const side = facing === "left" || facing === "right";
    let rig = rigOf(pose, t, t - since, seed, side);
    if (before && t - since < 0.24) rig = blendRig(rigOf(before.pose, t, t - before.since, seed, side), rig, ease((t - since) / 0.24));
    const tall = HEIGHTS[who.height] ?? 1, headScale = 1 / Math.sqrt(tall), d = DEPTH[actor.depth ?? "front"];
    const scale = d.s * tall, j = joints(rig, headScale);
    const px = (x / 100) * W, sign = flip ? -1 : 1;
    return { actor, who, seed, x: px, y: d.y, scale, headScale, flip, pose, emotion: now.emotion, facing, look: now.look, hold: now.hold, glow: now.glow, rig, j, since,
      head: { x: px + sign * j.head[0] * scale, y: d.y + j.head[1] * scale, r: HEAD * headScale * scale } };
  });
  return list;
}

export type Camera = { x: number; y: number; zoom: number; shake: [number, number] };
/** The camera is chosen from the heads, so a close shot always holds its whole face. */
export function cameraAt(view: TimedView, heads: { who: string; x: number; y: number; r: number }[], f: number, fps: number, side = -1): Camera {
  const p = clamp((f - view.frame0) / Math.max(1, view.frame1 - view.frame0)), frame = view.frame ?? "wide";
  const picked = heads.filter((h) => (view.focus?.length ? view.focus.includes(h.who) : view.say && frame === "close" ? h.who === view.say.who : true));
  const focus = picked.length ? picked : heads;
  let zoom = 1, x = W / 2, y = H / 2;
  if (frame !== "wide" && focus.length) {
    const r = Math.max(...focus.map((h) => h.r));
    // A full shot also holds the things standing beside its people; tighter shots are about the faces.
    const beside = frame === "full" && !view.focus?.length ? (view.things ?? []).filter((o) => o.y === undefined && o.depth !== "back").flatMap((o) => [o.x, ...(o.to ? [o.to[0]] : [])]).filter((x) => x > 4 && x < 96).map((x) => (x / 100) * W) : [];
    const left = Math.min(...focus.map((h) => h.x - h.r), ...beside.map((x) => x - 130)), right = Math.max(...focus.map((h) => h.x + h.r), ...beside.map((x) => x + 130));
    const top = Math.min(...focus.map((h) => h.y - h.r)), low = Math.max(...focus.map((h) => h.y + h.r));
    zoom = { full: 122, medium: 172, close: 262 }[frame] / r;
    // A speaker leaves room beside the head for the words.
    zoom = Math.min(zoom, (W * (view.say && focus.length === 1 ? 0.52 : 0.84)) / (right - left), (H * 0.66) / (low - top));
    zoom = clamp(zoom, 0.94, 5.5);
    const cx = (left + right) / 2, cy = (top + low) / 2;
    const room = view.say && focus.length === 1 ? side * 0.2 : 0;
    x = cx - (room * W) / zoom;
    y = cy + ({ full: 0.2, medium: 0.12, close: view.say ? 0.02 : 0.03 }[frame] * H) / zoom;
  }
  const move = view.move ?? "hold", drift = ease(p) * 0.4 + p * 0.6;
  const size = move === "push" ? 1 + 0.11 * drift : move === "pull" ? 1.11 - 0.11 * drift : 1.01 + 0.022 * drift;
  zoom *= size;
  if (move === "left" || move === "right") x += ((move === "left" ? -1 : 1) * (drift - 0.5) * 150) / zoom;
  const halfW = W / 2 / zoom, halfH = H / 2 / zoom, m = 300;
  x = clamp(x, halfW - m, W + m - halfW); y = clamp(y, halfH - m * 0.7, H + m * 0.6 - halfH);
  const s = (f - view.frame0) / fps, k = move === "shake" ? 15 * Math.exp(-s * 3.2) : 0;
  return { x, y, zoom, shake: [Math.sin(s * 71) * k, Math.cos(s * 57) * k] };
}
export const project = (c: Camera, x: number, y: number): Pair => [(x - c.x) * c.zoom + W / 2 + c.shake[0], (y - c.y) * c.zoom + H / 2 + c.shake[1]];

/** Bystanders: where they stand and how large they are. Named puppets get clear space in front of them. */
export function crowdSpots(count: number, seed: number, avoid: { x: number; w: number }[]) {
  const rand = (i: number, k: number) => { const v = Math.sin((i + 1) * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };
  return Array.from({ length: count }, (_, i) => {
    const row = i % 3, scale = [0.8, 0.94, 1.1][row] * (0.93 + rand(i, 2) * 0.14);
    let x = ((Math.floor(i / 3) + 0.5 + (row - 1) * 0.33 + (rand(i, 1) - 0.5) * 0.35) / Math.ceil(count / 3)) * W;
    for (const a of avoid) if (Math.abs(x - a.x) < a.w) x = a.x + (x < a.x ? -1 : 1) * a.w;
    return { x, y: [728, 756, 792][row], scale, i };
  }).sort((a, b) => a.y - b.y);
}

// ───────────── speech ─────────────
export type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
export function wrap(text: string, limit = 24) {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last + " " + word).length <= limit) lines[lines.length - 1] = last + " " + word;
    else lines.push(word);
  }
  return lines;
}
/** Screen boxes of every named face through the view, camera move and acting included. */
export function faceBoxes(view: TimedView, seg: Segment, people: Record<string, Character>, fps: number) {
  const out: (Box & { who: string })[] = [], n = 12;
  for (let i = 0; i <= n; i++) {
    const f = Math.min(view.frame1 - 1, view.frame0 + Math.round(((view.frame1 - view.frame0) * i) / n));
    const { staged, camera } = sceneAt(view, seg, people, f, fps);
    // The back of a head counts too: words across it look like a mistake.
    for (const s of staged) {
      const [x, y] = project(camera, s.head.x, s.head.y), r = s.head.r * camera.zoom * 1.06;
      if (x + r > 0 && x - r < W && y + r > 0 && y - r < H) out.push({ who: s.actor.who, x: x - r, y: y - r, w: 2 * r, h: 2 * r });
    }
  }
  return out;
}
/** Both the check and the renderer ask here, so the picture always matches what was approved. */
export function sceneAt(view: TimedView, seg: Segment, people: Record<string, Character>, f: number, fps: number) {
  const staged = stageAt(view, seg, people, f, fps);
  // The framing is held on where the heads are as the view opens and where they end up; the camera does not chase each step.
  const a = stageAt(view, seg, people, view.frame0 + 1, fps), b = stageAt(view, seg, people, Math.max(view.frame0, view.frame1 - 1), fps);
  const k = ease((f - view.frame0) / Math.max(1, view.frame1 - view.frame0));
  // A jump rises between those two moments, so the frame leaves room for its top.
  const lift = (s: Staged) => ([s.actor.pose, ...(s.actor.then ?? []).map((c) => c.pose)].includes("jump") ? 46 * s.scale : 0);
  const heads = a.map((s, i) => ({ who: s.actor.who, x: mix(s.head.x, b[i].head.x, k), y: mix(s.head.y, b[i].head.y, k) - lift(s), r: s.head.r }));
  // The side left free for speech is chosen once, so a head near the middle cannot flip the framing mid-shot.
  const speaker = a.find((s) => s.actor.who === view.say?.who);
  return { staged, camera: cameraAt(view, heads, f, fps, speaker && speaker.head.x > W / 2 + 40 ? 1 : -1) };
}
export type Bubble = Box & { lines: string[]; tail: [Pair, Pair, Pair]; size: number };
/** A shaking camera swings between the moments we sample, so it gets extra room. */
const shaky = (view: View, gap: number) => gap + (view.move === "shake" ? 24 : 0);
/** How far the crowd layer follows the camera. */
export const CROWD_DEPTH = 0.93;
/** Screen box of a bystander's head, hair and hop included. */
export function crowdHead(c: { x: number; y: number; scale: number }, camera: Camera): Box {
  const z = 1 + (camera.zoom - 1) * CROWD_DEPTH, x = W / 2 + (camera.x - W / 2) * CROWD_DEPTH, y = H / 2 + (camera.y - H / 2) * CROWD_DEPTH;
  const at = (px: number, py: number): Pair => [(px - x) * z + W / 2 + camera.shake[0], (py - y) * z + H / 2 + camera.shake[1]];
  const [x0, y0] = at(c.x - 62 * c.scale, c.y - 334 * c.scale), [x1, y1] = at(c.x + 62 * c.scale, c.y - 156 * c.scale);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** The crowd of one view. Whoever would stand under the words at any moment is left out, so no face is ever covered. */
export function crowdFor(view: TimedView, seg: Segment, people: Record<string, Character>, fps: number, bubble?: Bubble) {
  if (!view.crowd?.count) return [];
  const last = Math.max(view.frame0, view.frame1 - 1), scenes = Array.from({ length: 13 }, (_, i) => sceneAt(view, seg, people, Math.round(mix(view.frame0, last, i / 12)), fps));
  const near = [scenes[0], scenes[12]].flatMap((s) => s.staged).filter((p) => p.y > 800).map((p) => ({ x: p.x, w: 60 * p.scale }));
  const spots = crowdSpots(view.crowd.count, view.passage, near);
  if (!bubble) return spots;
  const [a, b, tip] = bubble.tail, words: Box[] = [bubble, ...[0.25, 0.5, 0.75, 1].map((q) => ({ x: mix((a[0] + b[0]) / 2, tip[0], q) - 10, y: mix((a[1] + b[1]) / 2, tip[1], q) - 10, w: 20, h: 20 }))];
  return spots.filter((c) => !scenes.some((s) => words.some((box) => hits(box, crowdHead(c, s.camera), shaky(view, 8)))));
}
/** A bubble beside its speaker, clear of every face for the whole view; undefined when there is no such spot. */
export function placeBubble(view: TimedView, seg: Segment, people: Record<string, Character>, fps: number): Bubble | undefined {
  if (!view.say) return;
  const heads = faceBoxes(view, seg, people, fps), own = heads.filter((b) => b.who === view.say!.who);
  // Hair and the hero's curl stand above the head.
  const faces = heads.map((b) => ({ ...b, y: b.y - b.h * 0.14, h: b.h * 1.14 }));
  for (const size of [50, 42, 36]) {
    const lines = wrap(view.say.text, size > 45 ? 22 : 26);
    const w = Math.max(...lines.map((l) => l.length)) * size * 0.57 + 72, h = lines.length * size * 1.2 + 46;
    const speaker = own.length ? { x: own.reduce((n, b) => n + b.x + b.w / 2, 0) / own.length, y: own.reduce((n, b) => n + b.y + b.h / 2, 0) / own.length, r: own[0].w / 2 } : { x: W / 2, y: H * 0.9, r: 0 };
    let best: Bubble | undefined, score = Infinity;
    for (let y = 44; y + h < H * 0.74; y += 32) for (let x = 48; x + w < W - 48; x += 36) {
      const box = { x, y, w, h };
      if (faces.some((b) => hits(box, b, shaky(view, 20)))) continue;
      const cx = clamp(speaker.x, x + 60, x + w - 60), cy = clamp(speaker.y, y + 30, y + h - 30);
      const dx = speaker.x - cx, dy = speaker.y - cy, d = Math.max(1, Math.hypot(dx, dy)), ex = clamp(speaker.x, x, x + w), ey = clamp(speaker.y, y, y + h);
      // Near enough to belong to the head, far enough for a tail, and beside or above it.
      const gap = Math.hypot(speaker.x - ex, speaker.y - ey) - speaker.r;
      if (gap < 44) continue;
      const cost = Math.abs(gap - 70) * 2 + Math.max(0, y + h / 2 - speaker.y + speaker.r * 0.2) * 5 + Math.abs(dy) * 0.3;
      if (cost >= score) continue;
      const base: Pair = [cx, cy], n: Pair = [-dy / d, dx / d];
      // The tail leaves the box and stops short of the head it points at.
      const tip: Pair = [speaker.x - (dx / d) * (speaker.r + 14), speaker.y - (dy / d) * (speaker.r + 14)];
      if (faces.some((b) => b.who !== view.say!.who && [0.25, 0.5, 0.75, 1].some((q) => hits({ x: mix(base[0], tip[0], q) - 8, y: mix(base[1], tip[1], q) - 8, w: 16, h: 16 }, b, 0)))) continue;
      score = cost;
      best = { ...box, lines, size, tail: [[base[0] + n[0] * 22, base[1] + n[1] * 22], [base[0] - n[0] * 22, base[1] - n[1] * 22], tip] };
    }
    if (best) return best;
  }
}
