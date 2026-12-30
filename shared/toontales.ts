// Toon Tales: the shot language. A film is data: who, where, what they do, how close we are, and the spoken word each beat
// lands on. src/toontales works out positions, framing, light and sound from it.
import type { Segment } from "../src/types";
import { cueTime, type Cue } from "./whatif.ts";

export function repeatable(spec?: {kit?: string; parts?: unknown}) {
  return !!spec?.kit && !spec.parts && ["soup", "plate", "cup", "bottle", "apple", "bread", "coin"].includes(spec.kit);
}

export const HOLD = 2.6; // seconds the last picture stays after the voice ends
export const MOODS = ["happy", "laugh", "shout", "angry", "sly", "flat", "shock", "scared", "sad", "think", "proud", "soft", "grit", "sleepy"] as const;
export const SPECIES = ["person", "fox", "rabbit", "bear", "mouse", "pig", "frog", "cat", "dog", "robot", "ghost", "alien", "bird"] as const;
export const PETS = ["pet_dog", "pet_cat"] as const;
export const HAIR = ["none", "short", "curly", "long", "bob", "bun", "tail", "braids", "spiky", "fringe", "sides", "mohawk"] as const;
export const HATS = ["none", "cap", "badge_cap", "headband", "beanie", "flatcap", "chef", "straw", "tophat", "hardhat", "crown", "hood", "headscarf", "helmet", "uniform", "party", "wizard"] as const;
export const TOPS = ["shirt", "sweater", "hoodie", "jacket", "coat", "vest", "dress", "overalls", "stripes", "uniform", "robe", "tracksuit"] as const;
export const EXTRAS = ["glasses", "sunglasses", "beard", "mustache", "earrings", "scarf", "apron", "bow", "tie", "backpack", "whistle", "cape", "medal", "badge", "freckles", "blush", "eyepatch", "gloves"] as const;
/** Everything an actor can do. "to" is a person, a place in the set, a door or a prop; "what" is a prop. */
export const ACTIONS = {
  // moving and postures: they stay in force until the next one
  go: "walk to a place or person", run: "run there", sneak: "tiptoe there", enter: "come in through a door", exit: "leave through a door",
  sit: "sit on a seat of the set", stand: "stand up", kneel: "kneel or crouch down", lie: "lie down on a bed or the floor", fall: "fall over, stays down until stand", turn: "turn the whole body to someone or something",
  // props
  pick: "pick a prop up from where it is", put: "put the held prop on a place", give: "hand the held prop to someone", take: "take a prop out of someone's hands", snatch: "grab it fast", drop: "let it fall", throw: "throw it to someone or somewhere",
  show: "hold the prop up for all to see", look_at: "study the prop in the hand", open: "open a door, box or book", close: "close it", use: "work a prop or a piece of the set", push: "push something", pull: "pull something",
  eat: "eat what is held", drink: "drink what is held", write: "write", read: "read what is held", type: "type at a desk", phone: "talk on a phone", cook: "stir or cook", sweep: "sweep the floor", hammer: "hit with a tool", play: "play an instrument", carry: "carry with two hands",
  // between people
  hug: "hug someone", shake: "shake hands", highfive: "high five", pat: "pat a shoulder or head", whisper: "lean to an ear", point: "point at someone or something", wave: "wave", bow: "bow",
  // gestures
  nod: "nod", no: "shake the head", shrug: "shrug", laugh: "laugh with the whole body", cry: "cry into the hands", cheer: "arms up, jumping", clap: "clap", think: "hand on chin", facepalm: "hand to forehead", jump: "jump", gasp: "jerk back in surprise", look_around: "look left and right", lean_in: "lean closer", stretch: "stretch", yawn: "yawn", shiver: "shiver", sigh: "breathe out and sink", stomp: "stamp a foot", hands_hips: "hands on hips", cross_arms: "arms crossed", cover_ears: "hands on ears", hide_face: "hide behind the hands", duck: "duck down fast", stumble: "trip and catch the balance", dance: "dance", knock: "knock on a door", talk: "speak with the hands", offer: "open hand held out", tap: "tap a foot or finger, waiting", salute: "salute", flex: "show the muscles", tiptoe: "reach up on the toes", kick: "kick",
} as const;
export const SIZES = ["face", "close", "medium", "full", "wide", "two", "over", "insert"] as const;
export const ANGLES = ["auto", "front", "left", "right", "side", "low", "high", "top", "behind"] as const;
export const MOVES = ["still", "push", "pull", "orbit", "track", "rise", "sink", "handheld", "snap"] as const;
export const ENTERS = ["cut", "whip", "match"] as const;
export const LIGHTS = ["set", "pool", "window", "morning", "dusk", "night", "alarm"] as const;
export const LOOKS = ["memory", "dream"] as const;
export const SCORES = ["playful", "warm", "tense", "sad", "mystery", "chase", "triumph", "quiet"] as const;
export const TIMES = ["morning", "day", "evening", "night"] as const;
export const WEATHER = ["rain", "snow", "leaves", "fog"] as const;

/** The names of the prop and furniture kits (src/toontales/things.js). */
export const ITEM_NAMES = "coins coin letter paper map sign flag book notebook photo key cup paper_cup glass bottle plate soup bread cake sandwich apple egg ice_cream fish carrot flower bouquet plant leaf stone gem shell feather phone camera radio clock watch lantern flashlight box gift suitcase bag bucket basket trophy medal mask umbrella broom hammer wrench shovel brush toothbrush pencil spoon pan wand sword ball football balloon teddy doll toy_car boat kite guitar drum trumpet money ring hat shoe scarf blanket pillow candle magnifier telescope net rope button paint ticket jar".split(" ");
export const PIECE_NAMES = "table round_table chair stool armchair sofa bed counter kitchen stove fridge shelf wall_shelf wardrobe desk school_desk computer blackboard locker tv lamp desk_lamp plant rug picture poster clock_wall fireplace piano stall crate barrel bench workbench boxes hospital_bed door_frame curtain tree pine bush flowers rock log streetlamp fence mailbox bin car bus bike fountain house building goal finish_line time_bank suspended_rain escalator floating_bed tent campfire pond rowboat snowman signpost swing well bookcase podium microphone rocket".split(" ");
export const GOODS = ["books", "jars", "bottles", "food", "bread", "tools", "toys", "clocks", "clothes", "flowers", "shoes"] as const;

export type ToonCue = Cue & { id: string };
export type LifeGraphic = { kind: "name" | "count" | "quote" | "question"; text: string; sub?: string; who?: string; from?: number; to?: number };
export type ToonView = { graphic?: LifeGraphic; study?: boolean; silhouette?: boolean; on: string; size: (typeof SIZES)[number]; of: string[]; angle?: string; move?: string; enter?: string; light?: string; fix?: number; closer?: number };
export type ToonAct = { on: string; after?: number; who: string; do: string; to?: string; what?: string; mood?: string };
export type ToonShot = {
  poses?: {who: string; on: string; after: number; hold: number; R?: number[]; L?: number[]; look?: number[]; lean?: number; tilt?: number; turn?: number; nod?: number; twist?: number; crouch?: number; curlR?: number; curlL?: number; open?: number}[];
  effects?: {what: string; on: string; duration: number; work?: number; change?: number; rise?: number; angle?: number[]; power?: number; color?: string; burn?: number; flame?: number; slope?: number; spill?: number; surface?: string; roll?: number; sink?: number; slide?: number; lose?: string; recover?: string; foot?: "L" | "R"; touch?: string; to?: "L" | "R" | "chin"}[];
  keepViews?: boolean; reset?: boolean; displayLine?: string; chapter?: string; title: string; story: string; set: string; cues: ToonCue[]; views: ToonView[]; acts: ToonAct[];
  /** Where each character is when this shot begins. Characters already in the scene may be left out. */
  cast?: { who: string; at: string; face?: string; mood?: string; holds?: string; pose?: string }[];
  props?: { what: string; at: string; platform?: number; copies?: number; hang?: string }[];
  /** Who says each quoted passage of the paragraph, in order. */
  says: string[];
  /** Seconds without voice after the paragraph. */
  pause?: number;
  look?: string; score?: string; hush?: string; gag?: boolean; time?: string; weather?: string;
  film?: ToonFilm;
};
export type ToonFilm = { life?: 1; lifeDirection?: string; title: string; cast: Record<string, any>; sets: Record<string, any>; props: Record<string, any>; motif?: string };

/** An illustration reuses geometry, including later resculpts. It never
 * places a second copy of the physical model on set. */
export function illustration(film: ToonFilm, id: string, shots: ToonShot[]): string | undefined {
  const page = film.props[id];
  if (!film.life || !page || page.parts || !["map", "paper"].includes(page.kit)) return;
  if (page.illustration && film.props[page.illustration]?.parts) return page.illustration;
  if (page.kit !== "map") return;
  // Older boards described the drawing in the beat or named the map
  // after the object. Use a single unambiguous landmark in that case.
  const models = Object.keys(film.props).filter((p) => p.length > 2 && film.props[p].parts);
  const name = models.find((p) => id.toLowerCase().includes(p.toLowerCase()));
  if (name) return name;
  const sketch = shots.flatMap((s) => (s.story || "").toLowerCase().split(/[.!?]/))
    .filter((s) => /\bdrawn\b|\bdrawing\b|\billustrated\b|\bon it\b|\bchildish\b/.test(s));
  const found = models.filter((p) => sketch.some((s) => s.split(/[^a-z0-9_]+/).includes(p.toLowerCase())));
  return found.length === 1 ? found[0] : undefined;
}

/** The director and the cache must agree on every actor and object in
 * a continuous performance, including an installation with no lines. */
export function sceneObjects(film: ToonFilm, shots: ToonShot[]) {
  const ids = new Set<string>(), itemIds = new Set<string>();
  for (const shot of shots) {
    for (const c of shot.cast ?? []) ids.add(c.who);
    for (const a of shot.acts) {
      ids.add(a.who);
      if (a.to && film.cast[a.to]) ids.add(a.to);
    }
    for (const p of shot.props ?? []) itemIds.add(p.what);
    for (const c of shot.cast ?? []) if (c.holds) itemIds.add(c.holds);
    for (const a of shot.acts) if (a.what && film.props?.[a.what]) itemIds.add(a.what);
    for (const v of shot.views) for (const id of v.of ?? []) if (film.props?.[id]) itemIds.add(id);
  }
  const installed = film.life ? film.sets[shots[0].set]?.install : undefined;
  for (const p of installed ?? []) itemIds.add(p.what);
  return { ids, itemIds, installed };
}

const QUOTE = /[“„«「『][^”“»」』]*[”“»」』]|"[^"]*"/g;
/** A paragraph as the turns that are spoken: narration, and the quoted passages that belong to characters. */
export function turns(text: string, says: string[] = []) {
  const out: { who: string; text: string }[] = []; let last = 0, n = 0;
  const add = (who: string, s: string) => { const t = s.trim(); if (!/[\p{L}\p{N}]/u.test(t)) { if (t && out.length && !/["“”«»「」『』„]/.test(t)) out[out.length - 1].text += t; return; }
    const prev = out[out.length - 1]; if (prev?.who === who) prev.text += " " + t; else out.push({ who, text: t }); };
  for (const m of text.matchAll(QUOTE)) { add("narrator", text.slice(last, m.index)); add(says[n++] ?? "narrator", m[0].slice(1, -1)); last = m.index! + m[0].length; }
  add("narrator", text.slice(last)); return out;
}
export const quotes = (text: string) => (text.match(QUOTE) ?? []).map((q) => q.slice(1, -1));

/** Shots on the film clock. `at` holds each cue in film seconds; "start" and "end" always exist. */
export function timeToon(shots: ToonShot[], segments: Segment[], duration?: number) {
  return shots.map((shot, i) => {
    const seg = segments[i], start = i ? seg.start : 0, end = segments[i + 1]?.start ?? duration ?? seg.end;
    const at: Record<string, number> = { start, end }; for (const c of shot.cues) at[c.id] = Math.min(end - 0.05, Math.max(start, cueTime(seg, c)));
    return { ...shot, i, start, end, at };
  });
}
/** Consecutive shots in one place at one time are one scene: people and props stay where they are between its shots. */
export function scenesOf(shots: { set: string; look?: string; time?: string; reset?: boolean }[]) {
  const out: number[][] = [];
  shots.forEach((s, i) => { const p = shots[i - 1]; if (p && !s.reset && p.set === s.set && (p.look ?? "") === (s.look ?? "") && (p.time ?? "") === (s.time ?? "")) out[out.length - 1].push(i); else out.push([i]); });
  return out;
}
const plain = (w: string) => w.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
/** When each voice is speaking: [who, from, to] for every spoken turn, from the word times. */
export function speech(shots: ToonShot[], segments: Segment[]) {
  const out: { who: string; a: number; b: number; words: [number, number][] }[] = [];
  segments.forEach((seg, i) => {
    const words = seg.words ?? [], list = turns(seg.text, shots[i]?.says), total = list.reduce((n, t) => n + plain(t.text).length, 0) || 1, spoken = words.reduce((n, w) => n + plain(w.w).length, 0) || 1;
    let k = 0, want = 0, got = 0;
    for (const t of list) { want += plain(t.text).length; const from = k; while (k < words.length && (got < (want / total) * spoken - 1)) got += plain(words[k++].w).length; const part = words.slice(from, k); if (part.length) out.push({ who: t.who, a: part[0].start, b: part[part.length - 1].end, words: part.map((w) => [w.start, w.end]) }); }
  });
  return out;
}
/** The silences the score keeps: from just before a marked word until just after it. */
export const hushes = (shots: ToonShot[], segments: Segment[], duration: number) => timeToon(shots, segments, duration).filter((s) => s.hush && s.at[s.hush] !== undefined).map((s) => [Math.max(0, s.at[s.hush!] - 1.1), s.at[s.hush!] + 0.12] as [number, number]);
