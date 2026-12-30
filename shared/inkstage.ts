// Ink Stage: one staging model shared by the storyboard check (server) and the renderer (src/inkstage).
// A passage holds views (one camera shot each). A view names a place, a framing, the light and what everybody does.
// Everything here is a pure function of time, so any render worker can draw any frame.
// Units: an adult is about 570 tall. y goes down with the ground at 0, z goes away from the viewer.
import { cueOffset, cueTime, type Cue } from "./whatif.ts";

export const W = 1920, H = 1080, FOCAL = 1600;
/** Name → colour. Muted print colours; the hero's own family is separate, so nobody else can wear it by accident. */
export const COLORS: Record<string, string> = {
  crimson: "#a2334b", rust: "#b4572f", ochre: "#cf8f36", mustard: "#e6b34a", olive: "#7d8044", forest: "#3f6350", teal: "#2f7a78", sky: "#8fb4c4",
  blue: "#54708f", navy: "#304b7c", plum: "#6b4a86", rose: "#c9747d", cream: "#fdf3dc", sand: "#d3b687", brown: "#7a4526", steel: "#a9b4c6",
  grey: "#8d8794", charcoal: "#3b3348", black: "#241a30", white: "#f4efe6",
};
export const TONES = ["crimson", "forest", "teal", "navy", "plum", "ochre", "rust", "slate", "rose", "olive", "ice", "sand"] as const;
export const HEROES = ["teal", "lime", "violet", "orange", "yellow", "pink", "blue", "mint"] as const;
/** A hero never plays in a room of the same colour: the bright figure has to be found at once. */
export const CLASH: Record<string, string[]> = { teal: ["teal", "forest", "ice"], lime: ["olive", "forest"], violet: ["plum", "navy"], orange: ["ochre", "rust", "sand"], yellow: ["ochre", "sand"], pink: ["rose", "crimson"], blue: ["navy", "slate", "ice"], mint: ["forest", "teal", "ice"] };
export const KINDS = ["room", "hall", "stairs", "street", "outdoor", "cabin", "void"] as const;
export const WALLS = ["paper", "plain", "panels", "tiles", "brick", "planks", "curtain", "metal"] as const;
export const FLOORS = ["checker", "tiles", "planks", "carpet", "concrete"] as const;
export const GROUNDS = ["grass", "sand", "snow", "water", "field", "road", "cobble", "deck"] as const;
export const SCENERY = ["city", "hills", "sea", "mountains", "forest", "desert", "space", "clouds"] as const;
export const TIMES = ["day", "dusk", "night"] as const;
export const LIGHTS = ["room", "dim", "dark", "spot", "flicker", "alarm"] as const;
export const FRAMES = ["wide", "full", "medium", "close"] as const;
export const MOVES = ["drift", "push", "pull", "left", "right", "reveal", "shake", "still"] as const;
export const DEPTHS = ["front", "mid", "back"] as const;
export const FACINGS = ["left", "right", "front"] as const;
export const EMOTIONS = ["neutral", "happy", "laugh", "smug", "proud", "sad", "cry", "worried", "scared", "shocked", "angry", "annoyed", "bored", "asleep", "strain", "sly", "determined"] as const;
export const POSES = ["stand", "talk", "one", "two", "three", "point", "point_up", "wave", "reach", "give", "hold", "hold_up", "carry", "phone", "call", "throw", "kick", "push", "pull", "shrug",
  "arms_crossed", "hands_hips", "think", "listen", "whisper", "pray", "cheer", "hands_up", "bow", "walk", "run", "sneak", "jump", "fall", "lie", "bed", "sit", "desk", "type", "write", "drive", "row", "ride", "crouch",
  "shiver", "dance", "float", "sweep", "hammer"] as const;
export const MARKS = ["exclaim", "question", "sweat", "sleep", "anger", "idea", "hearts", "dizzy"] as const;
export const FX = ["rain", "snow", "smoke", "fire", "sparks", "confetti", "papers", "lightning", "dust"] as const;
export const SPECIES = ["person", "knight", "dog", "cat", "bird"] as const;
export const HAIR = ["none", "short", "parted", "curly", "afro", "long", "bob", "bun", "ponytail", "braids", "spiky", "balding", "wig"] as const;
export const TOPS = ["jacket", "suit", "shirt", "sweater", "hoodie", "coat", "labcoat", "uniform", "dress", "robe", "apron", "vest", "stripes"] as const;
export const HATS = ["cap", "badge_cap", "beanie", "tophat", "chef", "hardhat", "crown", "bowler", "cowboy", "wizard", "nurse", "captain", "straw"] as const;
export const EXTRAS = ["glasses", "sunglasses", "monocle", "beard", "moustache", "goatee", "scarf", "tie", "bowtie", "badge", "necklace", "earrings", "headset", "eyepatch", "freckles", "stethoscope", "medal", "cape", "backpack"] as const;
export const SKINS = ["pale", "fair", "tan", "brown", "dark"] as const;
export const INSERTS = ["note", "plan", "phone", "counter", "clock", "news", "chart", "closeup", "card"] as const;
export const SCORES = ["playful", "warm", "tense", "sad", "mystery", "chase", "triumph", "quiet"] as const;
/** Everything the kit can draw by name. A film may add its own props. */
export const ITEMS = [
  // stands on the floor
  "desk", "table", "roundtable", "counter", "chair", "armchair", "sofa", "stool", "bench", "bed", "shelf", "cabinet", "fridge", "stove", "door", "locker", "crate", "barrel", "safe", "plant", "tree", "pine", "bush",
  "floorlamp", "streetlamp", "sign", "blackboard", "tv", "computer", "copier", "statue", "piano", "car", "taxi", "van", "bike", "plane", "rocket", "boat", "tent", "fence", "ladder", "mailbox", "bin", "cone", "podium", "tombstone", "aquarium", "machine",
  // hangs on a wall
  "clock", "picture", "portrait", "poster", "mirror", "calendar", "flag", "window", "menu", "shelfwall", "trophyhead",
  // carried or lying about
  "box", "suitcase", "briefcase", "bag", "stapler", "smartphone", "telephone", "laptop", "paper", "folder", "book", "pen", "mug", "glass", "bottle", "tray", "burger", "soup", "cake", "pizza", "apple", "fish", "drumstick", "egg", "key", "torch", "hammer", "broom",
  "umbrella", "sword", "shield", "coin", "cash", "diamond", "letter", "gift", "balloon", "ball", "flower", "candle", "lightbulb", "bell", "camera", "microphone", "guitar", "scalpel", "syringe", "gear", "magnet", "bomb", "skull", "bone", "ticket",
  "trophy", "telescope", "globe", "wrench", "map", "scissors", "crownitem", "clipboard",
] as const;
export const WALL_ITEMS = ["clock", "picture", "portrait", "poster", "mirror", "calendar", "flag", "window", "menu", "shelfwall", "trophyhead"];
const OUTSIDE = ["street", "outdoor"];
export const outdoors = (p?: Place) => !!p && OUTSIDE.includes(p.kind);

type Of<T extends readonly string[]> = T[number];
export type Pose = Of<typeof POSES>;
export type Emotion = Of<typeof EMOTIONS>;
export type Look = {
  id: string; name: string; hero?: true; species?: Of<typeof SPECIES>; build?: string; skin?: Of<typeof SKINS>; hair?: Of<typeof HAIR>; hairColor?: string;
  top?: Of<typeof TOPS>; color: string; accent?: string; pants?: string; hat?: Of<typeof HATS>; extra?: Of<typeof EXTRAS>[];
};
/** How far off a landmark stands in open country, a street or an empty stage. */
export const FAR = { near: 620, middle: 1500, far: 3200, horizon: 6400 } as const;
export const ALIVE = ["sway", "float", "spin", "pass", "pass_back", "shake"] as const;
export type Decor = { item: string; x: number; y?: number; size?: number; color?: string; text?: string; far?: keyof typeof FAR; motion?: Of<typeof ALIVE> };
export type Place = {
  kind: Of<typeof KINDS>; tone: Of<typeof TONES>; wall?: Of<typeof WALLS>; floor?: Of<typeof FLOORS>; ground?: Of<typeof GROUNDS>; scenery?: Of<typeof SCENERY>;
  windows?: number; lamps?: number; middle?: "carpet" | "table"; sign?: string; sky?: "empty"; moving?: true; decor?: Decor[];
};
/** A prop drawn for one film. x is centred, y runs from -h at the top to 0 on the ground. */
export type Prop = { w: number; h: number; parts: { d?: string; ellipse?: number[]; box?: number[]; fill?: string; line?: number; glow?: true }[] };
export type Change = { cue: Cue; pose?: Pose; emotion?: Emotion; facing?: Of<typeof FACINGS>; look?: string; hold?: string | null; mark?: Of<typeof MARKS> | null };
export type Actor = {
  who: string; x: number; to?: number; depth?: Of<typeof DEPTHS>; pose?: Pose; emotion?: Emotion; facing?: Of<typeof FACINGS>; look?: string; hold?: string;
  mark?: Of<typeof MARKS>; then?: Change[];
};
export type Thing = { item: string; x: number; y?: number; to?: [number, number]; on?: "desk"; depth?: Of<typeof DEPTHS>; size?: number; color?: string; text?: string; motion?: "shake" | "spin" | "float" | "drop" | "grow" };
export type Insert = { kind: Of<typeof INSERTS>; title?: string; lines?: { text: string; from?: "me" | "them"; mark?: "tick" | "cross" | "strike" }[]; value?: number; start?: number; unit?: string; points?: number[]; item?: string; stamp?: string };
export type Thought = { who: string; text?: string; item?: string; lines?: { text: string; mark?: "tick" | "cross" }[] };
export type View = {
  cue?: Cue; place?: string; time?: Of<typeof TIMES>; frame?: Of<typeof FRAMES>; focus?: string[]; move?: Of<typeof MOVES>;
  light?: Of<typeof LIGHTS>; spot?: string; lights?: { cue: Cue; to: Of<typeof LIGHTS>; spot?: string }[]; past?: true; flood?: { level: number; to?: number };
  cast?: Actor[]; crowd?: { count: number; as?: "back" | "sides"; pose?: Pose; emotion?: Emotion; look?: string }; things?: Thing[]; fx?: { kind: Of<typeof FX>; x?: number }[];
  say?: { who: string; text: string }; think?: Thought; insert?: Insert;
};
export type InkShot = { place: string; views: View[]; score?: Of<typeof SCORES>; cast?: Look[]; places?: Record<string, Place>; props?: Record<string, Prop> };
export type TimedView = View & { frame0: number; frame1: number; passage: number; index: number };
export type Segment = { text: string; start: number; end: number; words?: { w: string; start: number; end: number }[] };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const inOut = (v: number) => { const u = clamp(v); return u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; };
const over = (v: number) => { const k = clamp(v) - 1; return 1 + 2.4 * k ** 3 + 1.4 * k * k; };
const { sin, cos, PI, abs, min, max, hypot } = Math;
export const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);

// ───────────── timing ─────────────
/** The recorded voice sets the cuts. Every worker compiles the same table from the same segments. */
export function compileViews(shots: InkShot[], segments: Segment[], fps: number, seconds: number): TimedView[] {
  const out: TimedView[] = [];
  shots.forEach((shot, i) => {
    const seg = segments[i];
    if (!seg) throw Error("Ink Stage needs one timed segment per passage.");
    shot.views.forEach((view, j) => {
      const at = j ? cueTime(seg, view.cue!) : i ? seg.start : 0, last = out[out.length - 1];
      // A picture needs a moment to read: a cut that follows too closely waits.
      out.push({ ...view, frame0: last ? max(Math.round(at * fps), last.frame0 + Math.round(fps * 0.8)) : 0, frame1: 0, passage: i, index: out.length });
    });
  });
  const total = Math.round(seconds * fps);
  out.forEach((v, i) => { v.frame1 = out[i + 1]?.frame0 ?? max(total, v.frame0 + 1); });
  return out;
}
/** Exact words → a cue, taking the first occurrence that starts after `after` characters. */
export function findCue(text: string, phrase: string, after: number): { cue: Cue; offset: number } {
  for (let occurrence = 1; ; occurrence++) {
    const cue = { phrase, occurrence }, offset = cueOffset(text, cue); // throws once the phrase runs out
    if (offset > after) return { cue, offset };
  }
}

// ───────────── bodies ─────────────
type P2 = [number, number];
/** `to` is where the hand goes, measured from the neck. Everybody faces right in their own space. */
export type Arm = { to: P2; hand: string; b?: number; rot?: number; flip?: boolean };
export type Body = { n: Arm; f: Arm; legs: [number, number, number][]; hy: number; bob: number; lean: number; tilt: number; rot: number; lift: number; dx: number };
export const BUILDS: Record<string, { k: number; leg: number; torso: number; sw: number; belly: number; head?: number }> = {
  average: { k: 1, leg: 232, torso: 186, sw: 56, belly: 0 }, slim: { k: 1, leg: 238, torso: 184, sw: 48, belly: -4 }, stout: { k: 0.98, leg: 214, torso: 188, sw: 62, belly: 26 },
  tall: { k: 1.1, leg: 246, torso: 188, sw: 54, belly: 0 }, short: { k: 0.86, leg: 212, torso: 182, sw: 58, belly: 10 }, big: { k: 1.15, leg: 226, torso: 200, sw: 74, belly: 16 },
  elder: { k: 0.92, leg: 216, torso: 180, sw: 54, belly: 8 }, child: { k: 0.68, leg: 184, torso: 160, sw: 48, belly: 4, head: 1.24 },
};
const N0 = (): Arm => ({ to: [-69, 219], hand: "rest" }), F0 = (): Arm => ({ to: [69, 219], hand: "rest" });
/** Feet for a walk. ph counts whole cycles, S is one step: twelve drawings a cycle at 24 frames a second. */
export function stride(ph: number, S = 135, high = 36) {
  const foot = (q: number): [number, number, number] => {
    const p = ((q % 1) + 1) % 1;
    if (p < 0.5) { const u = p * 2; return [mix(S / 2, -S / 2, u), u > 0.72 ? -(u - 0.72) * 34 : 0, u < 0.16 ? -0.35 * (1 - u / 0.16) : u > 0.66 ? (u - 0.66) * 1.7 : 0]; }
    const u = (p - 0.5) * 2; return [mix(-S / 2, S / 2, u * u * (3 - 2 * u)), -high * sin(PI * min(1, u * 0.94 + 0.06)) - 4, mix(0.75, -0.38, soft(u))];
  };
  return { legs: [foot(ph), foot(ph + 0.5)], sw: cos(ph * 2 * PI), bob: -7 * abs(sin(ph * 2 * PI)) + 5 };
}
const GAIT = { walk: { step: 135, cycle: 0.5 }, run: { step: 215, cycle: 0.42 }, sneak: { step: 92, cycle: 0.9 } } as const;
type Gait = keyof typeof GAIT;
const isGait = (p: string): p is Gait => p in GAIT;
/** t: film time for loops. s: seconds since the pose began. ph: walked cycles. */
export function bodyOf(pose: Pose, t: number, s: number, seed = 0, ph = t / 0.5): Body {
  const w = (f: number, a: number, p = 0) => sin(t * f + seed + p) * a;
  const b: Body = { n: N0(), f: F0(), legs: [[-25, 0, 0], [25, 0, 0]], hy: 0, bob: 0, lean: 0, tilt: w(0.8, 0.012), rot: 0, lift: 0, dx: 0 };
  const F = (to: P2, hand: string, o: Partial<Arm> = {}) => { b.f = { to, hand, ...o }; }, N = (to: P2, hand: string, o: Partial<Arm> = {}) => { b.n = { to, hand, ...o }; };
  const hip = () => N([-46, 168], "fist", { rot: 0.4 });
  switch (pose) {
    case "talk": { const beat = sin(t * 4.6 + seed) + 0.5 * sin(t * 7.3 + seed); F([122 + beat * 7, 66 + beat * 22], "open", { flip: true, rot: beat * 0.12 }); b.tilt = beat * 0.028; b.lean = 0.03; break; }
    case "one": case "two": case "three": F([112, 6 + (s < 0.5 ? 0 : w(5, 3))], pose === "one" ? "point" : pose, { b: 1, flip: true, rot: 0.1 }); hip(); break;
    case "point": F([192, 26], "point", { b: 1 }); hip(); b.lean = 0.05; break;
    case "point_up": F([92, -118], "point", { b: 1 }); hip(); break;
    case "wave": F([116 + w(9, 15), -104], "open", { b: 1, rot: w(9, 0.22) }); break;
    case "reach": case "give": F([184, 82], "flat", { b: pose === "give" ? 1 : undefined }); b.lean = 0.07; break;
    case "hold": F([92, 96], "fist", { b: -1 }); break;
    case "hold_up": F([112, -74], "fist", { b: 1 }); hip(); break;
    case "carry": N([42, 128], "fist", { b: 1 }); F([116, 126], "fist", { b: 1 }); b.lean = -0.05; break;
    case "phone": F([88, 62], "fist", { b: 1 }); b.tilt = 0.12; break;
    case "call": N([-70, -44], "fist", { b: -1 }); b.tilt = -0.07; break;
    case "throw": { const a = soft(s / 0.24), r = soft((s - 0.26) / 0.1); F([mix(mix(69, -20, a), 176, r), mix(mix(219, -96, a), 20, r)], r > 0.4 ? "open" : "fist", { b: 1 }); N([mix(-69, 60, a), 150], "rest"); b.lean = mix(-0.16 * a, 0.2, r); break; }
    case "kick": { const a = soft(s / 0.18), r = soft((s - 0.2) / 0.08), back = soft((s - 0.55) / 0.2); b.legs = [[-25, 0, 0], [mix(mix(25, -60, a), mix(136, 25, back), r), mix(-40 * a, mix(-84, 0, back), r), mix(0.6 * a, mix(-0.5, 0, back), r)]]; b.lean = -0.12 * r * (1 - back); N([-104, 110], "open"); F([90, 120], "open"); break; }
    case "push": N([150, 70], "flat", { b: 1 }); F([182, 74], "flat", { b: 1 }); b.lean = 0.26 + w(9, 0.012); b.legs = [[-96, 0, 0.3], [18, 0, 0]]; b.hy = 16; break;
    case "pull": N([134, 92], "fist", { b: 1 }); F([170, 96], "fist", { b: 1 }); b.lean = -0.24 + w(9, 0.014); b.legs = [[10, 0, 0], [92, 0, -0.25]]; b.hy = 14; break;
    case "shrug": { const k = 18 * Math.exp(-s * 3) - w(2.2, 4); N([-138, 74 - k], "flat", { b: -1 }); F([142, 74 - k], "flat", { b: 1, flip: true }); b.tilt = 0.1; break; }
    case "arms_crossed": N([46, 94], "rest", { b: 1 }); F([-34, 88], "rest", { b: -1 }); break;
    case "hands_hips": N([-48, 166], "fist", { rot: 0.4 }); F([50, 166], "fist", { rot: -0.4 }); break;
    case "think": N([-14, 22], "point", { b: 1 }); F([18, 122], "rest", { b: -1 }); b.tilt = 0.07; break;
    case "listen": N([-78, -40], "flat", { b: -1 }); b.lean = -0.1; b.tilt = -0.1; break;
    case "whisper": F([88, 2], "flat", { b: 1, rot: -0.3 }); b.lean = 0.14; break;
    case "pray": N([40, 74], "flat", { b: 1, rot: -0.9 }); F([56, 76], "flat", { b: 1, rot: -0.9 }); b.tilt = 0.06; break;
    case "cheer": N([-98 + w(9, 8), -142 + w(9, 12)], "fist", { b: -1 }); F([98 + w(9, 8, 1), -142 + w(9, 12, 1)], "fist", { b: 1 }); b.lift = 22 * abs(sin(t * 6.5 + seed)); break;
    case "hands_up": N([-112, -84 + w(13, 3)], "open", { b: -1 }); F([112, -84 + w(13, 3, 1)], "open", { b: 1, flip: true }); break;
    case "bow": b.lean = 0.72 * soft(s / 0.4) * (s > 1.4 ? 1 - soft((s - 1.4) / 0.4) : 1); N([20, 120], "rest"); F([80, 170], "rest"); break;
    case "walk": case "sneak": case "run": {
      const g = GAIT[pose], q = stride(ph, g.step, pose === "run" ? 74 : pose === "sneak" ? 52 : 36); b.legs = q.legs; b.bob = q.bob;
      if (pose === "walk") { N([-52 - q.sw * 62, 178 - abs(q.sw) * 14], "rest"); F([56 + q.sw * 62, 178 - abs(q.sw) * 14], "rest"); b.lean = 0.07; }
      else if (pose === "run") { N([-20 - q.sw * 100, 104 - q.sw * 26], "fist", { b: q.sw > 0 ? 1 : 1 }); F([40 + q.sw * 96, 104 + q.sw * 26], "fist", { b: 1 }); b.lean = 0.2; b.lift = 12 + 14 * abs(q.sw); b.hy = 8; }
      else { N([44, 66 + w(4, 5)], "rest", { b: 1 }); F([96, 74 - w(4, 5)], "rest", { b: 1 }); b.lean = 0.22; b.hy = 34; }
      break;
    }
    case "jump": { const k = clamp(s / 0.7), u = sin(PI * k); b.lift = 150 * u; b.hy = s < 0.7 ? -4 : 0; N([-90 - 20 * u, mix(200, -80, u)], u > 0.3 ? "open" : "rest", { b: -1 }); F([90 + 20 * u, mix(200, -80, u)], u > 0.3 ? "open" : "rest", { b: 1 }); b.legs = [[-25 - 20 * u, -28 * u, 0.5 * u], [25 + 14 * u, -44 * u, 0.3 * u]]; break; }
    case "fall": { const k = inOut(s / 0.42), hit = s > 0.42 ? sin(min(1, (s - 0.42) / 0.22) * PI) * 18 * Math.exp(-(s - 0.42) * 4) : 0; b.rot = -(PI / 2) * k; b.lift = 58 * k + hit; const f = sin(PI * clamp(s / 0.6)); N([mix(-69, -96, k) - 40 * f, mix(219, 120, k) - 150 * f], "open", { b: -1 }); F([mix(69, 118, k) + 30 * f, mix(219, 120, k) - 150 * f], "open", { b: 1 }); b.legs = [[-25, 0, 0], [25 + 46 * k + 40 * f, -16 * k, 0]]; break; }
    case "lie": b.rot = -PI / 2; b.lift = 58; N([-84, 180], "rest"); F([104, 150], "rest", { b: 1 }); b.legs = [[-25, 0, 0], [52, -14, 0]]; break;
    case "bed": b.rot = -PI / 2 + 0.04; b.lift = 196; N([20, 116], "rest", { b: 1 }); F([70, 120], "rest", { b: 1 }); break;
    case "sit": b.hy = 84; b.legs = [[72, 0, 0], [102, 0, 0]]; N([34, 150], "rest", { b: 1 }); F([84, 152], "rest", { b: 1 }); break;
    case "row": { const q = w(3.6, 1), pull = q > 0 ? q : q * 0.6; b.hy = 96; b.legs = [[80, 0, 0], [112, 0, -0.2]]; N([112 - pull * 46, 96 - pull * 8], "fist", { b: 1 }); F([132 - pull * 46, 90 - pull * 8], "fist", { b: 1 }); b.lean = 0.05 - pull * 0.1; b.bob = w(1.8, 4); break; }
    case "ride": b.hy = 84; b.lift = 236 + 7 * sin(t * 9); b.legs = [[52, 10, 0.1], [60, 18, 0.1]]; N([104, 104 + w(9, 5)], "fist", { b: 1 }); F([122, 98 + w(9, 5)], "fist", { b: 1 }); b.lean = 0.03 + w(9, 0.02); break;
    case "drive": b.hy = 84; b.legs = [[78, 0, 0], [108, 0, -0.2]]; N([126, 84 + w(2.2, 5)], "fist", { b: 1 }); F([150, 78 - w(2.2, 5)], "fist", { b: 1 }); break;
    case "desk": b.hy = 62; N([-46, 150], "flat", { b: 1 }); F([82, 150], "flat", { b: 1 }); break;
    case "type": { const q = abs(sin(t * 11 + seed)), r = abs(sin(t * 13 + seed + 1)); b.hy = 62; N([16, 146 - q * 12], "rest", { b: 1 }); F([98, 146 - r * 12], "rest", { b: 1 }); b.lean = 0.05; b.tilt = 0.05; break; }
    case "write": b.hy = 62; N([-30, 152], "flat", { b: 1 }); F([92 + w(8, 13), 140 + w(17, 3)], "fist", { b: 1 }); b.lean = 0.09; b.tilt = 0.12; break;
    case "crouch": b.hy = 104; b.lean = 0.24; b.legs = [[-46, 0, 0], [44, 0, 0]]; N([50, 116], "rest", { b: 1 }); F([92, 110], "rest", { b: 1 }); break;
    case "shiver": N([38, 96], "fist", { b: 1 }); F([-22, 92], "fist", { b: -1 }); b.dx = w(52, 2.4); b.hy = 8; break;
    case "dance": { const q = sin(t * 6.5 + seed); N([-88 - q * 26, 20 - q * 110], "fist", { b: -1 }); F([92 - q * 26, 20 + q * 110], "fist", { b: 1 }); b.lean = q * 0.09; b.bob = -abs(q) * 14; b.legs = [[-34, q > 0 ? -20 * q : 0, 0], [34, q < 0 ? 20 * q : 0, 0]]; b.tilt = -q * 0.08; break; }
    case "float": b.lift = 96 * over(s / 0.9) + w(1.9, 9); N([-128, 90 + w(1.6, 10)], "open", { b: -1 }); F([128, 90 - w(1.6, 10)], "open", { b: 1 }); b.legs = [[-34, -10 + w(1.5, 6), 0.5], [30, -24 - w(1.5, 6), 0.4]]; b.rot = w(1.1, 0.045); break;
    case "sweep": { const q = sin(t * 4.4 + seed); N([20 + q * 26, 92], "fist", { b: 1 }); F([86 + q * 42, 140], "fist", { b: 1 }); b.lean = 0.1 + q * 0.03; break; }
    case "hammer": { const c = (t * 1.7 + seed) % 1, k = c < 0.6 ? soft(c / 0.6) : 1 - soft((c - 0.6) / 0.12); F([mix(142, 74, k), mix(92, -92, k)], "fist", { b: 1 }); N([96, 118], "rest", { b: 1 }); b.lean = 0.12 - 0.08 * k; break; }
  }
  return b;
}
const blendArm = (a: Arm, b: Arm, k: number, u: number): Arm => ({ ...(u < 0.45 ? { ...b, hand: a.hand } : b), to: [mix(a.to[0], b.to[0], k), mix(a.to[1], b.to[1], k)], rot: mix(a.rot ?? 0, b.rot ?? 0, clamp(k)), b: (u < 0.5 ? a : b).b });
/** Poses snap within a few drawings and overshoot a little, then hold. */
function blendBody(a: Body, b: Body, u: number): Body {
  if (u >= 1) return b;
  const k = over(u), e = inOut(u), n = (key: "hy" | "bob" | "lean" | "tilt" | "rot" | "lift" | "dx") => mix(a[key], b[key], e);
  return { n: blendArm(a.n, b.n, k, u), f: blendArm(a.f, b.f, k, u), legs: b.legs.map((l, i) => l.map((v, j) => mix(a.legs[i][j], v, e)) as [number, number, number]), hy: n("hy"), bob: n("bob"), lean: n("lean"), tilt: n("tilt"), rot: n("rot"), lift: n("lift"), dx: n("dx") };
}
/** brow: how high, and how it tilts (up in the middle is worry, down is anger). */
export type Face = { brow: P2; mouth: string; lid: number; wide: number; pupil: number; tilt?: number; tears?: boolean };
export const FACES: Record<Emotion, Face> = {
  neutral: { brow: [0.1, 0], mouth: "flat", lid: 1, wide: 1, pupil: 0.43 }, happy: { brow: [0.5, 0.1], mouth: "smile", lid: 1, wide: 1, pupil: 0.45 }, laugh: { brow: [0.8, 0.1], mouth: "laugh", lid: 0.42, wide: 1, pupil: 0.42 },
  smug: { brow: [0.3, -0.3], mouth: "smirk", lid: 0.6, wide: 1, pupil: 0.43 }, proud: { brow: [0.6, 0], mouth: "smile", lid: 0.68, wide: 1, pupil: 0.43, tilt: -0.07 }, sad: { brow: [0.3, 0.95], mouth: "frown", lid: 0.78, wide: 1, pupil: 0.46, tilt: 0.07 },
  cry: { brow: [0.5, 1.1], mouth: "wavy", lid: 0.7, wide: 1, pupil: 0.5, tilt: 0.05, tears: true }, worried: { brow: [0.8, 0.75], mouth: "wavy", lid: 1, wide: 1.03, pupil: 0.38 }, scared: { brow: [1.35, 0.85], mouth: "wavy", lid: 1, wide: 1.16, pupil: 0.28 },
  shocked: { brow: [1.55, 0.35], mouth: "o", lid: 1, wide: 1.2, pupil: 0.27 }, angry: { brow: [-0.7, -1.15], mouth: "frown", lid: 0.84, wide: 1, pupil: 0.38 }, annoyed: { brow: [-0.2, -0.45], mouth: "flat", lid: 0.58, wide: 1, pupil: 0.43 },
  bored: { brow: [0, 0.1], mouth: "flat", lid: 0.48, wide: 1, pupil: 0.43 }, asleep: { brow: [0, 0.2], mouth: "o", lid: 0, wide: 1, pupil: 0.43, tilt: 0.14 }, strain: { brow: [-0.4, -0.9], mouth: "grit", lid: 0.7, wide: 1, pupil: 0.36 },
  sly: { brow: [0.1, -0.7], mouth: "smirk", lid: 0.55, wide: 1, pupil: 0.4 }, determined: { brow: [-0.3, -0.75], mouth: "flat", lid: 0.9, wide: 1, pupil: 0.4 },
};

// ───────────── staging ─────────────
/** How deep each layer stands, and where the camera is for the widest shot. */
export const GROUND: Record<string, { front: number; mid: number; back: number; wide: number; half: number }> = {
  room: { front: 0, mid: 170, back: 320, wide: -1500, half: 1500 }, stairs: { front: 0, mid: 130, back: 260, wide: -1500, half: 1500 }, cabin: { front: 0, mid: 150, back: 280, wide: -1250, half: 1300 }, void: { front: 0, mid: 190, back: 380, wide: -1450, half: 2000 },
  hall: { front: 0, mid: 800, back: 1900, wide: -1250, half: 560 }, street: { front: -60, mid: 140, back: 300, wide: -1600, half: 1700 }, outdoor: { front: 0, mid: 300, back: 900, wide: -1500, half: 3000 },
};
export type Cam = { x: number; y: number; z: number; jolt: P2 };
export const scaleAt = (c: Cam, z: number) => FOCAL / max(40, z - c.z);
export const project = (c: Cam, x: number, y: number, z: number): P2 => { const s = scaleAt(c, z); return [W / 2 + (x - c.x) * s + c.jolt[0], H / 2 + (y - c.y) * s + c.jolt[1]]; };
/** x is a share of the widest picture, so 50 is the middle at any depth. */
export const worldX = (place: Place | undefined, x: number, z: number) => { const g = GROUND[place?.kind ?? "room"], half = ((z - g.wide) / FOCAL) * W * 0.5; return clamp(((x - 50) / 50) * half, -g.half - 700, g.half + 700); };
/** up: how far hair or a hat reaches above the middle of the face. l and rr: the whole body of somebody lying down. */
export type Head = { x: number; y: number; z: number; r: number; up?: number; l?: number; rr?: number };
const TALL: Record<string, number> = { tophat: 166, chef: 160, wizard: 200, crown: 130, cowboy: 138, captain: 122, badge_cap: 118, hardhat: 114, bowler: 126, beanie: 130, nurse: 108, straw: 124, wig: 170, afro: 132, spiky: 118, bun: 124 };
export type Staged = {
  actor: Actor; who: Look; seed: number; x: number; z: number; k: number; dir: number; turn: number; pose: Pose; since: number; body: Body; face: Face; emotion: Emotion; gaze: P2; hold?: string; mark?: string; markAt: number; head: Head; walking: boolean;
};
const ANIMALS: Record<string, { h: number; x: number; r: number }> = { dog: { h: 236, x: 118, r: 60 }, cat: { h: 176, x: 84, r: 52 }, bird: { h: 128, x: 40, r: 40 } };
export const animal = (l: Look) => ANIMALS[l.species ?? ""];
export const buildOf = (l: Look) => BUILDS[l.build ?? "average"] ?? BUILDS.average;
/** The middle of the face in stage units, wherever the pose puts it. */
export function headOf(l: Look, b: Body, dir: number, x: number, z: number): Head {
  const pet = animal(l), side = dir < 0 ? -1 : 1;
  if (pet) return { up: pet.r * 1.2, x: x + side * pet.x, y: -pet.h - b.lift + (abs(b.rot) > 1 ? pet.h * 0.6 : b.hy * 0.3), z, r: pet.r };
  const m = buildOf(l), hk = m.head ?? 1, k = m.k * (l.species === "knight" ? 1.12 : 1);
  const hipY = -m.leg + b.hy + b.bob, nx = m.torso * sin(b.lean) + 5, ny = hipY - m.torso * cos(b.lean) - 16;
  const tilt = b.tilt + b.lean * 0.35; let px = nx + 66 * hk * sin(tilt), py = ny - 66 * hk * cos(tilt);
  if (b.rot) { const c = cos(b.rot), s = sin(b.rot); [px, py] = [px * c - py * s, px * s + py * c]; px += 270 * abs(sin(b.rot)); }
  const up = max(94, l.species === "knight" ? 140 : 0, TALL[l.hat ?? ""] ?? (l.hat ? 0 : TALL[l.hair ?? ""]) ?? 0) * hk * k, low = abs(b.rot) > 1;
  return { x: x + side * (px + b.dx) * k, y: (py - b.lift) * k, z, r: 84 * hk * k, up: low ? 94 * k : up, ...(low ? { l: x - 330 * k, rr: x + 330 * k } : {}) };
}
/** How deep people stand in open water. */
export const WADE = 215;
/** A flight of eight steps climbs from the left of the picture to the right. How high the ground is under x. */
export const STEPS = { x: -600, run: 150, high: 78, n: 8 };
export const rise = (place: Place | undefined, x: number) => { if (place?.kind !== "stairs") return 0; const q = clamp((x - STEPS.x) / STEPS.run + 0.3, 0, STEPS.n), n = Math.floor(q); return STEPS.high * min(STEPS.n, n + (n < STEPS.n ? soft((q - n - 0.6) / 0.4) : 0)); };
/** Deep water lifts people off their feet; a boat always floats. In the puppet's own units. */
const swim = (level: number, pose: string, who: Look, k: number) => (!level ? 0 : (pose === "row" ? level : max(0, level - (animal(who) ? 158 : atDesk(pose) || pose === "sit" ? 180 : pose === "float" ? 420 : 330) * (animal(who) ? 1 : k))) / k);
/** Water standing or rising in a room, a hall or a street: units above the floor. */
export const floodAt = (view: View & { frame0?: number; frame1?: number }, s: number, length: number) => { const q = view.flood; if (!q) return 0; const u = clamp(s / max(0.5, length - 0.3)); return 5.7 * mix(q.level, q.to ?? q.level, u * u * (3 - 2 * u)); };
const LOW = new Set<Pose>(["fall", "lie", "bed"]), DESK = new Set<Pose>(["desk", "type", "write"]);
export const atDesk = (p?: string) => DESK.has(p as Pose);
const posesOf = (a: Actor) => [a.pose, ...(a.then ?? []).map((c) => c.pose)];
/** Nobody stands on top of anybody: x is spread out while keeping the director's order. */
export function spread(view: View, people: Record<string, Look>, place?: Place): { x: number; to: number; z: number }[] {
  const cast = view.cast ?? [], g = GROUND[place?.kind ?? "room"], z = cast.map((a) => g[a.depth ?? "front"]);
  const half = cast.map((a) => { const p = posesOf(a), wide = p.some((q) => LOW.has(q as Pose)) ? 300 : p.some(atDesk) ? 300 : p.some((q) => q === "row" || q === "ride") ? 420 : p.some((q) => q === "sit" || q === "drive") ? 130 : 104; const pet = animal(people[a.who]); return pet && wide < 300 ? (people[a.who].species === "bird" ? 80 : people[a.who].species === "cat" ? 125 : 175) : wide * (pet ? 0.9 : buildOf(people[a.who]).k); });
  // Measured on the widest picture, so somebody far down a hall is not hidden behind somebody near.
  const far = z.map((v) => (v - g.wide) / (g.front - g.wide)), solve = (xs: number[]) => {
    const order = xs.map((_, i) => i).sort((a, b) => xs[a] / far[a] - xs[b] / far[b] || a - b), out = xs.map((v, i) => v / far[i]), off = (i: number) => abs(xs[i]) > g.half + 200;
    // People at clearly different depths may overlap a little, as they would in a room.
    const gap = (a: number, b: number) => (off(a) || off(b) ? 0 : (half[a] / far[a] + half[b] / far[b]) * (abs(z[a] - z[b]) > 100 ? 0.82 : 0.94)), was = [...out];
    for (let k = 1; k < order.length; k++) out[order[k]] = max(out[order[k]], out[order[k - 1]] + gap(order[k], order[k - 1]));
    const shift = order.length > 1 ? (order.reduce((n, i) => n + was[i], 0) - order.reduce((n, i) => n + out[i], 0)) / order.length : 0;
    return out.map((v, i) => (off(i) ? xs[i] : (v + shift) * far[i]));
  };
  const from = solve(cast.map((a, i) => worldX(place, a.x, z[i]))), to = solve(cast.map((a, i) => worldX(place, a.to ?? a.x, z[i])));
  // Whoever stays keeps their spot; somebody arriving stops short of them.
  const calm = cast.flatMap((a, i) => (a.to === undefined ? [to[i] - from[i]] : [])), drift = calm.reduce((n, v) => n + v, 0) / max(1, calm.length);
  if (abs(drift) > 1) cast.forEach((a, i) => { if (a.to !== undefined && abs(to[i]) <= g.half + 200) to[i] -= drift; });
  return cast.map((a, i) => ({ x: from[i], to: a.to === undefined ? from[i] : to[i], z: z[i] }));
}
/** Every named character of a view at film frame f. */
export function stageAt(view: TimedView, seg: Segment, people: Record<string, Look>, place: Place | undefined, f: number, fps: number): Staged[] {
  const cast = view.cast ?? [], spots = spread(view, people, place), t = f / fps, start = view.frame0 / fps, length = max(0.3, (view.frame1 - view.frame0) / fps);
  const mid = spots.reduce((n, s) => n + s.x, 0) / max(1, spots.length);
  const list = cast.map((actor, i) => {
    const who = people[actor.who], seed = (seedOf(actor.who) % 60) / 10, spot = spots[i];
    // A picture opens on a pose already held, unless the pose is an action worth seeing from its start.
    const acts = ["throw", "kick", "jump", "fall", "bow"].includes(actor.pose ?? "");
    let now = { pose: (actor.pose ?? "stand") as Pose, emotion: (actor.emotion ?? "neutral") as Emotion, facing: actor.facing, look: actor.look, hold: actor.hold as string | null | undefined, mark: actor.mark as string | null | undefined };
    let since = start - (acts ? 0 : 1), turned = start - 1, felt = start - 1, marked = start, was = now, before: { pose: Pose; since: number } | undefined;
    for (const c of actor.then ?? []) {
      const at = max(start, cueTime(seg, c.cue)); if (t < at) break;
      was = now; const { cue: _cue, ...rest } = c;
      if (c.pose && c.pose !== now.pose) { before = { pose: now.pose, since }; since = at; }
      if (c.facing && c.facing !== now.facing) turned = at;
      if (c.emotion && c.emotion !== now.emotion) felt = at;
      if (c.mark) marked = at;
      now = { ...now, ...rest } as typeof now;
    }
    // Someone told to stand somewhere else walks there with feet that grip the floor, and stops on arrival.
    const k0 = animal(who) ? 0.8 : buildOf(who).k, dist = abs(spot.to - spot.x), gait: Gait = isGait(now.pose) ? now.pose : "walk", G = GAIT[gait], v = max((2 * G.step * k0) / G.cycle, dist / max(0.3, length - 0.15));
    const u = dist > 1 ? clamp(((t - start) * v) / dist) : 1, going = dist > 1 && u < 1, x = mix(spot.x, spot.to, u);
    let pose = now.pose; const moved = (dist * u) / (2 * G.step * k0 * max(1, (v * G.cycle) / (2 * G.step * k0) / 1.25));
    if (going && !isGait(pose) && !["float", "push", "pull", "carry", "jump", "fall", "drive", "row", "ride"].includes(pose)) pose = "walk";
    if (!going && isGait(pose) && dist > 1) pose = "stand";
    const toward = going ? (spot.to < spot.x ? "left" : "right") : undefined, natural = cast.length > 1 ? (spot.x <= mid ? "right" : "left") : "right";
    const side = (q?: string) => (q === "left" ? -1 : q === "right" ? 1 : natural === "left" ? -1 : 1), facing = toward ?? now.facing ?? natural;
    const dirTo = side(facing), dirFrom = side(was.facing ?? natural), flipU = soft((t - turned) / 0.12), dir = dirFrom === dirTo || toward ? dirTo : mix(dirFrom, dirTo, flipU);
    let body = bodyOf(pose, t, t - since, seed, going || isGait(pose) ? (dist > 1 ? moved : t / G.cycle) : 0);
    if (going && ["push", "pull", "carry"].includes(pose)) body = { ...body, legs: stride(moved, 110).legs };
    // Arriving: the last step settles into the new pose.
    const landed = dist > 1 && !going ? t - (start + dist / v) : 9;
    if (landed < 0.2) body = blendBody(bodyOf(gait, t, 1, seed, moved), body, landed / 0.2);
    else if (before && t - since < 0.2) body = blendBody(bodyOf(before.pose, t, t - before.since, seed, isGait(before.pose) ? t / 0.5 : 0), body, (t - since) / 0.2);
    const a = FACES[was.emotion], z = FACES[now.emotion], q = clamp((t - felt) / 0.14), face: Face = q >= 1 ? z : { ...(q < 0.4 ? a : z), brow: [mix(a.brow[0], z.brow[0], over(q)), mix(a.brow[1], z.brow[1], over(q))], wide: mix(a.wide, z.wide, over(q)), pupil: mix(a.pupil, z.pupil, q), lid: mix(a.lid, z.lid, q) };
    body = { ...body, tilt: body.tilt + mix(a.tilt ?? 0, z.tilt ?? 0, q), lift: body.lift - (place?.kind === "outdoor" && place.ground === "water" && !["float", "row", "drive"].includes(pose) ? WADE : 0) + rise(place, x) / k0 + swim(max(0, floodAt(view, t - start, length) - rise(place, x)), pose, who, k0) };
    return { actor, who, seed, x, z: spot.z, k: k0, dir, turn: facing === "front" ? 0.22 : 1, pose, since: t - since, body, face, emotion: now.emotion, look: now.look, gaze: [0, 0] as P2, hold: now.hold ?? undefined, mark: now.mark ?? undefined, markAt: t - marked, head: headOf(who, body, dir, x, spot.z), walking: going };
  });
  // The eyes find their target once everybody's head is known.
  for (const p of list) {
    const d = p.dir < 0 ? -1 : 1, look = p.look, other = look ? list.find((o) => o.actor.who === look && o !== p) : undefined;
    const partner = other ?? (!look && list.length > 1 && !p.walking ? [...list].filter((o) => o !== p).sort((a, b) => abs(a.x - p.x) - abs(b.x - p.x)).find((o) => (o.x - p.x) * d > 0) : undefined);
    if (look === "viewer") p.gaze = [0, 0.02]; else if (look === "up") p.gaze = [0.25, -0.95]; else if (look === "down") p.gaze = [0.35, 0.95]; else if (look === "left") p.gaze = [-0.95 * d, 0]; else if (look === "right") p.gaze = [0.95 * d, 0];
    else if (partner) { const dx = (partner.head.x - p.head.x) * d, dy = partner.head.y - p.head.y, n = hypot(dx, dy) || 1; p.gaze = [clamp((dx / n) * 1.1, -1, 1), clamp((dy / n) * 1.3, -1, 1)]; }
    else p.gaze = p.turn < 0.5 ? [0, 0.05] : [0.75 + 0.2 * sin(p.seed + Math.floor((f / fps + p.seed) / 1.9) * 2.4), 0.12 * sin(p.seed * 3 + Math.floor((f / fps + p.seed) / 2.3))];
    if (["phone", "write", "type"].includes(p.pose) && !look) p.gaze = [0.6, 0.85];
  }
  return list;
}

// ───────────── camera ─────────────
export type Framing = { x: number; y: number; w: number; top: number; low: number; z: number; r: number };
/** The camera is chosen from the heads, so a close shot always holds its whole face. */
export function cameraAt(view: TimedView, place: Place | undefined, heads: (Head & { who: string })[], f: number, fps: number, side = -1): Cam {
  const g = GROUND[place?.kind ?? "room"], frame = view.frame ?? "wide", p = clamp((f - view.frame0) / max(1, view.frame1 - 1 - view.frame0)), s = (f - view.frame0) / fps, move = view.move ?? "drift";
  const inside = heads.filter((h) => abs(h.x) < g.half + 120), named = inside.filter((h) => view.focus?.includes(h.who)), talking = view.say?.who ?? view.think?.who;
  const picked = named.length ? named : frame === "close" && talking ? inside.filter((h) => h.who === talking) : inside, focus = picked.length ? picked : inside.length ? inside : heads;
  const wide = (): Cam => { const cx = focus.length ? focus.reduce((n, h) => n + h.x, 0) / focus.length : 0; return { x: place?.kind === "hall" ? 0 : clamp(cx * 0.3, -260, 260), y: place?.kind === "hall" ? -470 : place?.kind === "stairs" && focus.length ? min(-405, 40 + focus.reduce((n, h) => n + h.y, 0) / focus.length) : -405, z: g.wide, jolt: [0, 0] }; };
  const tight = (kind: string): Cam => {
    if (kind === "wide" || !focus.length) return wide();
    const z = min(...focus.map((h) => h.z)), r = max(...focus.map((h) => h.r)), left = min(...focus.map((h) => (kind === "close" ? undefined : h.l) ?? h.x - h.r)), right = max(...focus.map((h) => (kind === "close" ? undefined : h.rr) ?? h.x + h.r)), top = min(...focus.map((h) => h.y - (h.up ?? h.r))), low = max(...focus.map((h) => h.y + h.r));
    const words = view.say || view.think, single = focus.length === 1;
    // A speaker leaves room beside the head for the words.
    let sc = ({ full: 124, medium: 178, close: 272 } as Record<string, number>)[kind] / r;
    sc = clamp(min(sc, (W * (words && single ? 0.56 : 0.8)) / (right - left + 60), (H * 0.7) / (low - top)), FOCAL / (z - g.wide), 5);
    const room = words && single && kind !== "full" ? side * 0.17 : 0;
    const face = { full: 0.27, medium: words ? 0.44 : 0.38, close: words ? 0.54 : 0.47 }[kind as "full"] ?? 0.4, cy = (top + low) / 2;
    return { x: (left + right) / 2 - (room * W) / sc, y: min(-120, cy + ((0.5 - face) * H) / sc, top + (H / 2 - (kind === "close" ? 14 : 44)) / sc), z: z - FOCAL / sc, jolt: [0, 0] };
  };
  let c = tight(frame); const e = soft(p) * 0.5 + p * 0.5, target = focus.length ? min(...focus.map((h) => h.z)) : g.front, dist = target - c.z;
  if (move === "push") c.z += dist * 0.17 * e; else if (move === "pull") c.z += dist * 0.17 * (1 - e); else if (move === "drift") { c.z += dist * 0.035 * e; c.x += (sin(p * 1.4) - 0.35) * dist * 0.012; }
  else if (move === "left" || move === "right") c.x += (move === "left" ? -1 : 1) * (e - 0.5) * dist * 0.2;
  else if (move === "reveal") {
    // Pulls back from the subject until the whole room is there. It starts still, so the joke has time to be innocent.
    const a = tight(frame === "wide" ? "medium" : frame), b = wide(), k = inOut((s - 0.35) / max(0.8, (view.frame1 - view.frame0) / fps - 0.7)); b.z -= place?.kind === "hall" ? 100 : 60;
    c = { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k), jolt: [0, 0] };
  }
  const k = move === "shake" ? 20 * Math.exp(-s * 3.4) : 0; c.jolt = [sin(s * 71) * k, cos(s * 57) * k];
  if (place?.moving) c.jolt = [c.jolt[0] + sin(s * 9) * 1.2, c.jolt[1] + sin(s * 13 + 1) * 1.8];
  // The set has edges.
  const reach = place?.kind === "outdoor" || place?.kind === "void" ? 1500 : max(0, 1880 - ((500 - c.z) / FOCAL) * W * 0.5); c.x = clamp(c.x, -reach, reach);
  if (place?.kind === "hall") c.x = clamp(c.x, -430, 430);
  return c;
}
/** Both the check and the renderer ask here, so the picture always matches what was approved. */
export function sceneAt(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, f: number, fps: number) {
  const place = places[view.place ?? ""], staged = stageAt(view, seg, people, place, f, fps), last = max(view.frame0, view.frame1 - 1);
  // Framing rests on where the heads are as the view opens and where they end up. The camera does not chase each step.
  const a = stageAt(view, seg, people, place, view.frame0, fps), b = stageAt(view, seg, people, place, last, fps), k = soft((f - view.frame0) / max(1, last - view.frame0));
  const leaves = (h: Head) => abs(h.x) > (GROUND[place?.kind ?? "room"].half + 120);
  // On a staircase it climbs along with them, a little smoothed.
  if (place?.kind === "stairs") { const near = [-9, -4, 0, 4, 9].map((d) => stageAt(view, seg, people, place, clamp(f + d, view.frame0, last), fps)); a.forEach((s, i) => { if (s.actor.to === undefined || leaves(b[i].head) || leaves(s.head)) return; const mean = (key: "x" | "y") => near.reduce((n, m) => n + m[i].head[key], 0) / near.length, h = { ...s.head, x: mean("x"), y: mean("y") }; a[i] = { ...s, head: h }; b[i] = { ...b[i], head: h }; }); }
  const heads = a.map((s, i) => { const h = s.head, q = b[i].head, x = leaves(q) ? h.x : leaves(h) ? q.x : mix(h.x, q.x, k); return { ...(k < 0.5 ? h : q), who: s.actor.who, x, y: mix(h.y, q.y, k), z: h.z, r: h.r }; });
  // Which side is left free for words is chosen once, so a head near the middle cannot flip the framing mid-shot.
  const who = view.say?.who ?? view.think?.who, speaker = a.find((s) => s.actor.who === who);
  return { staged, place, camera: cameraAt(view, place, heads, f, fps, speaker && speaker.dir > 0 ? -1 : 1) };
}

// ───────────── things ─────────────
export type Size = (name: string) => { w: number; h: number };
export type Spot = { x: number; y: number; z: number; k: number; rot: number; ground: boolean };
const SURFACES: Record<string, [number, number]> = { desk: [226, 320], table: [206, 250], roundtable: [214, 200], counter: [250, 420], stool: [168, 40], crate: [220, 90], podium: [386, 110], barrel: [260, 60], stove: [326, 140] };
/** The top people put things on: somebody's desk first, then a table standing in the picture. */
export function surfaceOf(view: View, place: Place | undefined, people: { x: number; z: number; k: number; pose: string }[]) {
  const d = people.find((p) => atDesk(p.pose)); if (d) return { x: d.x, y: -226 * d.k, z: d.z - 80, half: 310 * d.k };
  const g = GROUND[place?.kind ?? "room"], t = view.things?.find((q) => SURFACES[q.item] && q.y === undefined && q.on !== "desk"); if (!t) return;
  const [h, half] = SURFACES[t.item], k = t.size ?? 1, z = g[t.depth ?? "front"] - 60; return { x: worldX(place, t.x, z), y: -h * k, z: z - 8, half: half * k };
}
/** Where a loose thing is, s seconds into its view. y counts up from the floor: 100 is a high ceiling. */
export function thingAt(view: View, i: number, place: Place | undefined, staged: Staged[], t: number, s: number, length: number, nudge?: { x: number; y?: number; back: boolean }): Spot {
  const o = view.things![i], g = GROUND[place?.kind ?? "room"], top = o.on === "desk" ? surfaceOf(view, place, staged) : undefined, k0 = o.size ?? 1;
  let z = top ? top.z - 2 - i * 0.1 : g[o.depth ?? "front"] - 60 - i * 0.1, x = top ? top.x + ((clamp(o.x, 4, 96) - 50) / 50) * top.half : worldX(place, o.x, z), y = top ? top.y : -(o.y ?? 0) * 9, k = k0, rot = 0;
  if (!top) y -= rise(place, x);
  if (nudge) { x += nudge.x; y += nudge.y ?? 0; if (nudge.back) z = max(z, ...staged.map((p) => p.z)) + 70 + i * 0.1; }
  if (o.to) { const u = inOut(s / max(0.5, length * 0.75)); x = mix(x, worldX(place, o.to[0], z), u); y = mix(y, -o.to[1] * 9, u); }
  if (o.motion === "drop") { const q = clamp(s / 0.42), b = s > 0.42 ? abs(sin((s - 0.42) * 13)) * 30 * Math.exp(-(s - 0.42) * 7) : 0; y -= (1 - q * q) * 1000 + b; }
  if (o.motion === "float") y += sin(t * 2 + i) * 14 - (o.y === undefined && !top ? 60 : 0);
  if (o.motion === "spin") rot = t * 3.6; if (o.motion === "shake") { rot = sin(t * 36) * 0.045; x += sin(t * 47) * 2.5; } if (o.motion === "grow") k *= max(0.01, over(s / 0.3));
  return { x, y, z, k, rot, ground: !o.y && !top && o.motion !== "float" };
}
const boxOf = (c: Cam, x: number, y: number, z: number, w: number, h: number): Box => { const [px, py] = project(c, x, y, z), s = scaleAt(c, z); return { x: px - (w * s) / 2, y: py - h * s, w: w * s, h: h * s }; };
/** Loose things never hide a face: they slide aside on a table, or go behind everybody. */
export function arrange(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number, size: Size): { x: number; y?: number; back: boolean }[] {
  const list = view.things ?? []; if (!list.length) return []; const last = max(view.frame0, view.frame1 - 1), length = (view.frame1 - view.frame0) / fps, place = places[view.place ?? ""];
  const shots = Array.from({ length: SAMPLES + 1 }, (_, i) => { const f = Math.round(mix(view.frame0, last, i / SAMPLES)); return { f, ...sceneAt(view, seg, people, places, f, fps) }; });
  return list.map((o, i) => {
    const { w, h } = size(o.item), hides = (n: { x: number; y?: number; back: boolean }) => shots.some(({ f, staged, camera }) => { const p = thingAt(view, i, place, staged, f / fps, (f - view.frame0) / fps, length, n), b = boxOf(camera, p.x, p.y, p.z, w * p.k, h * p.k); return staged.some((q) => q.z > p.z && hits(b, headBox(camera, q.head), 4)); });
    const tries = o.on === "desk" ? [0, 70, -70, 140, -140, 210, -210, 280, -280].map((x) => ({ x, back: false })) : [{ x: 0, back: false }]; const spot = tries.find((n) => !hides(n)) ?? { x: 0, back: true };
    if (!o.text || o.on === "desk" || o.to) return spot;
    // Words nobody can read to the end are worse than none: a sign cut by the edge of the picture slides in.
    const e = shots[shots.length - 1], p = thingAt(view, i, place, e.staged, e.f / fps, (e.f - view.frame0) / fps, length, spot), b = boxOf(e.camera, p.x, p.y, p.z, w * p.k, h * p.k), cut = b.x < 24 ? 24 - b.x : b.x + b.w > W - 24 ? W - 24 - b.x - b.w : 0, high = b.y < 24 && b.h < H * 0.8 ? 24 - b.y : 0;
    if ((!cut && !high) || abs(cut) > b.w * 0.8 || high > b.h || b.w > W * 0.5) return spot; const slid = { ...spot, x: spot.x + cut / scaleAt(e.camera, p.z), y: high / scaleAt(e.camera, p.z) }; return slid.back || !hides(slid) ? slid : { ...slid, back: true };
  });
}
/** Big round or square things are held by the near edge, so no hand lands in the middle of them. */
export const grasp = (w: number, h: number) => (w > 130 && w > h * 0.7 ? w * 0.36 : 0);
/** Whose face is hidden, and by whom: a nearer body, or something somebody holds. */
export function hiddenFaces(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number, size: Size): { who: string; by: string; item?: string }[] {
  const out = new Map<string, { who: string; by: string; item?: string; n: number }>();
  for (const { staged, camera } of moments(view, seg, people, places, fps)) for (const p of staged) {
    const face = headBox(camera, p.head), core = { x: face.x + face.w * 0.2, y: face.y + face.h * 0.25, w: face.w * 0.6, h: face.h * 0.65 }; if (!onScreen(core)) continue;
    for (const q of staged) if (q !== p) {
      const pet = animal(q.who), b = buildOf(q.who), hw = (pet ? 105 : b.sw + 26) * q.k, body = boxOf(camera, q.x, -rise(places[view.place ?? ""], q.x), q.z, hw * 2, pet ? pet.h + 50 : (b.leg + b.torso) * q.k), lying = abs(q.body.rot) > 1;
      const add = (item?: string) => { const id = p.actor.who + q.actor.who + (item ?? ""), was = out.get(id); out.set(id, { who: p.actor.who, by: q.actor.who, item, n: (was?.n ?? 0) + 1 }); };
      if (q.z <= p.z && !lying && (hits(body, core, 0) || hits(headBox(camera, q.head), core, 0))) add();
      if ((q.pose === "row" || q.pose === "ride") && q.z - 41 <= p.z) { const d = q.dir < 0 ? -1 : 1, up = q.pose === "row" ? q.body.lift : 0; for (const [x, y, w, h] of q.pose === "row" ? [[13, up, 664, 128], [230, up, 300, 235]] : [[0, 0, 450, 390], [285, 330, 240, 250]]) if (hits(boxOf(camera, q.x + d * x, -y, q.z, w, h), core, 0)) { add(); break; } }
      if (q.hold && !pet && q.z <= p.z + 1) { const d = q.dir < 0 ? -1 : 1, { w, h } = size(q.hold), k = min(1, 330 / max(w, h)), hand = q.pose === "call" ? q.body.n.to : q.body.f.to, hx = q.x + d * (hand[0] + (hand[1] < 30 ? max(0, 72 + (w * k) / 2 - hand[0]) : 0)) * q.k, hy = (-(b.leg + b.torso) + q.body.hy + hand[1]) * q.k - q.body.lift; if (hits(boxOf(camera, hx + d * grasp(w * k, h * k) * q.k, hy + h * k * 0.45, q.z, w * k, h * k), core, 0)) add(q.hold); }
    }
  }
  return [...out.values()].filter((v) => v.n > 2).map(({ n: _n, ...v }) => v);
}

// ───────────── light ─────────────
export type Lighting = { mode: string; from: string; k: number; spot?: string; since: number };
/** Which light is on, and how far the last change has got. Lamps snap; they do not fade like a slide show. */
export function lightAt(view: TimedView, seg: Segment, f: number, fps: number): Lighting {
  const t = f / fps, start = view.frame0 / fps; let now: Lighting = { mode: view.light ?? "room", from: view.light ?? "room", k: 1, spot: view.spot, since: t - start };
  for (const c of view.lights ?? []) { const at = max(start, cueTime(seg, c.cue)); if (t < at) break; const s = t - at; now = { mode: c.to, from: now.mode, k: s < 0.05 ? 0.7 : s < 0.1 ? 0.15 : 1, spot: c.spot ?? now.spot, since: s }; }
  return now;
}

// ───────────── crowd ─────────────
export type Extra = { i: number; x: number; z: number; dir: number; sit?: boolean; up?: number };
const rnd = (i: number, k: number, seed: number) => { const v = sin((i + 1) * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Bystanders. In a hall they line both sides; at a long table they sit along it. */
/** The same people, standing as high as the steps under them. */
export const crowdSpots = (view: View, place: Place | undefined, seed: number): Extra[] => standing(view, place, seed).map((e) => (place?.kind === "stairs" ? { ...e, up: rise(place, e.x) } : e));
function standing(view: View, place: Place | undefined, seed: number): Extra[] {
  const n = view.crowd?.count ?? 0, g = GROUND[place?.kind ?? "room"];
  if (place?.kind === "hall") {
    const table = place.middle === "table", z0 = 250, gap = table ? 420 : 520;
    return Array.from({ length: min(n, 12) }, (_, i) => { const s = i % 2 ? 1 : -1; return { i, x: s * (table ? 520 : 470), z: z0 + (i >> 1) * gap + rnd(i, 1, seed) * 40, dir: -s, sit: table }; });
  }
  const rows = place?.kind === "outdoor" ? [560, 700] : [max(g.back - 10, 250), g.back + 90], cast = view.cast ?? [];
  return Array.from({ length: n }, (_, i) => {
    const row = i % 2, z = rows[row], per = Math.ceil(n / 2), x0 = ((((i >> 1) + 0.5 + (row - 0.5) * 0.5 + (rnd(i, 1, seed) - 0.5) * 0.35) / per) * 108 - 4);
    // Named people keep clear space in front of the row.
    let x = x0; for (const a of cast) if (abs(x - a.x) < 9) x = a.x + (x < a.x ? -10 : 10);
    const X = worldX(place, x, z), target = cast.find((a) => a.who === view.crowd?.look) ?? cast[0]; return { i, x: X, z, dir: target ? (worldX(place, target.x, z) < X ? -1 : 1) : i % 2 ? 1 : -1 };
  });
}
export const extraHead = (e: Extra): Head => ({ x: e.x, y: (e.sit ? -420 : -500) - (e.up ?? 0), z: e.z, r: 92 });

// ───────────── words ─────────────
export type Box = { x: number; y: number; w: number; h: number };
export const hits = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
export function wrap(text: string, limit = 20) {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) { const last = lines[lines.length - 1]; if (last !== undefined && (last + " " + word).length <= limit) lines[lines.length - 1] = last + " " + word; else lines.push(word); }
  return lines;
}
/** The face on screen: hair and hat included, because words across them look like a mistake. */
export function headBox(c: Cam, h: Head): Box { const [x, y] = project(c, h.x, h.y, h.z), k = scaleAt(c, h.z), r = h.r * k, up = max(r * 1.12, (h.up ?? 0) * k); return { x: x - r * 0.86, y: y - up, w: r * 1.72, h: up + r * 0.94 }; }
const onScreen = (b: Box) => b.x + b.w > 0 && b.x < W && b.y + b.h > 0 && b.y < H;
const SAMPLES = 10;
function moments(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number) {
  const last = max(view.frame0, view.frame1 - 1), n = view.move === "shake" ? 20 : SAMPLES;
  return Array.from({ length: n + 1 }, (_, i) => sceneAt(view, seg, people, places, Math.round(mix(view.frame0, last, i / n)), fps));
}
/** Screen boxes of every named face through the view, camera move and acting included. */
export function faceBoxes(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number) {
  return moments(view, seg, people, places, fps).flatMap(({ staged, camera }) => staged.map((s) => ({ who: s.actor.who, ...headBox(camera, s.head) }))).filter(onScreen);
}
export type Bubble = Box & { who: string; kind: "say" | "think"; lines: string[]; size: number; tip: P2; from: P2 };
function sizes(view: View): { w: number; h: number; size: number; lines: string[] }[] {
  if (view.say) return [58, 48, 40].map((size) => { const lines = wrap(view.say!.text, size > 50 ? 18 : 24); return { size, lines, w: max(...lines.map((l) => l.length)) * size * 0.47 + 84, h: lines.length * size * 1.06 + 56 }; });
  const th = view.think; if (!th) return [];
  return [1, 0.8].map((q) => {
    if (th.lines?.length) return { size: 60 * q, lines: [], w: (max(...th.lines.map((l) => l.text.length)) * 29 + 190) * q, h: (th.lines.length * 76 + 110) * q };
    const lines = th.text ? wrap(th.text, 14) : [], tw = lines.length ? max(...lines.map((l) => l.length)) * 34 + 130 : 0, ihe = th.item ? 200 : 0;
    return { size: 68 * q, lines, w: max(tw, th.item ? 380 : 0) * q, h: (lines.length * 72 + ihe + 120) * q };
  });
}
/** Words beside their speaker, clear of every face for the whole view. Undefined when there is no such spot. */
export function placeBubble(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number): Bubble | undefined {
  const who = view.say?.who ?? view.think?.who; if (!who) return;
  const heads = faceBoxes(view, seg, people, places, fps), own = heads.filter((b) => b.who === who), kind = view.say ? "say" : "think"; if (!own.length) return;
  const mean = (k: (b: Box) => number) => own.reduce((n, b) => n + k(b), 0) / own.length, bodies = faceBoxes(view, seg, people, places, fps).filter((_, i) => i % 3 === 0).map((b) => ({ x: b.x - b.w * 0.35, y: b.y + b.h, w: b.w * 1.7, h: H })), sp = { x: mean((b) => b.x + b.w / 2), y: mean((b) => b.y + b.h / 2), rx: own[0].w / 2, ry: own[0].h / 2 }, margin = view.move === "shake" ? 40 : 18;
  // Slightly smaller words in a clean spot beat large ones across somebody's body.
  let best: Bubble | undefined, score = Infinity;
  for (const [n, o] of sizes(view).entries()) {
    for (let y = 40; y + o.h < H * 0.8; y += 28) for (let x = 44; x + o.w < W - 44; x += 32) {
      const box = { x, y, w: o.w, h: o.h }; if (heads.some((b) => hits(box, b, margin))) continue;
      const ex = clamp(sp.x, x, x + o.w), ey = clamp(sp.y, y, y + o.h), gap = max(abs(ex - sp.x) - sp.rx, abs(ey - sp.y) - sp.ry); if (gap < 34) continue;
      const cx = clamp(sp.x, x + 70, x + o.w - 70), cy = clamp(sp.y, y + 34, y + o.h - 34), dx = sp.x - cx, dy = sp.y - cy, d = hypot(dx, dy) || 1;
      const cost = abs(gap - 64) * 2 + max(0, y + o.h / 2 - sp.y + sp.ry * 0.5) * 4 + abs(dx) * 0.12 + (y + o.h / 2 > sp.y ? 300 : 0) + (bodies.some((b) => hits(box, b, 0)) ? 420 : 0) + n * 90; if (cost >= score) continue;
      // The tail leaves the box and stops short of the head it points at.
      const q = min(sp.rx / (abs(dx / d) || 1e-6), sp.ry / (abs(dy / d) || 1e-6)) + 16, tip: P2 = [sp.x - (dx / d) * q, sp.y - (dy / d) * q];
      if (heads.some((b) => b.who !== who && [0.3, 0.6, 1].some((u) => hits({ x: mix(cx, tip[0], u) - 10, y: mix(cy, tip[1], u) - 10, w: 20, h: 20 }, b, 0)))) continue;
      score = cost; best = { ...box, who, kind, lines: o.lines, size: o.size, tip, from: [cx, cy] };
    }
  }
  return best;
}
/** The bystanders of one view. Whoever would stand under the words at any moment is left out. */
export function crowdFor(view: TimedView, seg: Segment, people: Record<string, Look>, places: Record<string, Place>, fps: number, bubble?: Bubble) {
  if (!view.crowd?.count) return [];
  const shown = moments(view, seg, people, places, fps), cams = shown.map((m) => m.camera);
  // Nobody stands with half a face behind a named character for most of the shot.
  const covered = (e: Extra) => shown.filter(({ staged, camera }) => { const f = headBox(camera, extraHead(e)); return staged.some((p) => { if (p.z > e.z) return false; const b = buildOf(p.who), body = boxOf(camera, p.x, 0, p.z, (b.sw + 24) * 2 * p.k, (b.leg + b.torso) * p.k); return hits(f, headBox(camera, p.head), -f.w * 0.12) || hits(f, body, -f.w * 0.12); }); }).length > shown.length * 0.4;
  const spots = crowdSpots(view, places[view.place ?? ""], view.passage + 1).filter((e) => !covered(e)); if (!bubble) return spots;
  const tail = [0.35, 0.7, 1].map((u) => ({ x: mix(bubble.from[0], bubble.tip[0], u) - 12, y: mix(bubble.from[1], bubble.tip[1], u) - 12, w: 24, h: 24 }));
  return spots.filter((e) => !cams.some((c) => [bubble, ...tail].some((b) => hits(b, headBox(c, extraHead(e)), 6))));
}
/** Films may be silent before a big moment, so the score needs its chapters in seconds. */
export const chapters = (shots: { score?: string }[], segments: { start: number }[]) => shots.flatMap((s, i) => (s.score && segments[i] ? [{ at: i ? segments[i].start : 0, mood: s.score }] : []));
