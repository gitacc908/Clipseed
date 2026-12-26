import type { Design, Delivery, Move, Gesture } from "./whatif-cinema.ts";
// Ensemble passages stay in the v2 word/cue protocol. No camera owns a pose.
import { cueOffset, cueTime } from "./whatif.ts";
import type { Cue } from "./whatif.ts";
import type { Segment } from "../src/types";

export const sets = [
  "lobby",
  "hall",
  "kitchen",
  "terrace",
  "station",
  "cabin",
  "gym",
  "stage",
  "court",
  "corridor",
];
export const partners = ["sister", "mom", "bram", "friend", "gran", "solo"];
export const moods = [
  "calm",
  "proud",
  "delighted",
  "afraid",
  "tired",
  "ashamed",
  "angry",
  "uncertain",
  "sad",
  "relieved",
  "tender",
  "surprised",
  "focused",
  "suspicious",
];
export const lenses = [
  "wide",
  "low",
  "high",
  "track",
  "two",
  "shoulder",
  "pov",
  "face",
  "listener",
  "hands",
  "feet",
  "prop",
  "cable",
  "gap",
  "letter",
  "vista",
  "coast",
  "house",
  "ceiling",
];
// Seconds of physical play, principal contact as a fraction of the movement.
// A silent beat can outlive the spoken word that starts it.
export const actions = {
  open: {
    stumble: [1.6, 0.46],
    relayFall: [2.18, 0.71],
    steady: [2.35, 0.5],
    helpUp: [2.65, 0.39],
    highFive: [1.45, 0.52],
    floorFive: [2.65, 0.63],
    offerHand: [1.1, 0.68],
    curtain: [2.9, 0.42],
    sideFall: [1.82, 0.68],
    waitFive: [1.85, 0.55],
    together: [2.44, 0.67],
    spin: [1.9, 0.71],
    nurse: [1.91, 0.56],
    limp: [2.3, 0.54],
    flinch: [0.98, 0.42],
    stamp: [1.04, 0.57],
    dance: [2.96, 0.6],
    enter: [2.5, 0.74],
    exit: [2.6, 0.65],
    sit: [2.5, 0.71],
    stand: [1.85, 0.65],
    tremble: [2, 0.45],
    reassure: [2.65, 0.5],
    blackout: [1.6, 0.42],
    restore: [1.55, 0.41],
    read: [1.8, 0.55],
    stow: [1.45, 0.72],
    leaveNote: [1.8, 0.67],
    look: [0.8, 0.4],
    speak: [0.85, 0.1],
    nod: [0.85, 0.45],
    hesitate: [1.7, 0.45],
    laugh: [1.3, 0.3],
    point: [1, 0.43],
    wave: [1.4, 0.37],
    bow: [1.25, 0.55],
    turn: [1.1, 0.5],
    greet: [1.8, 0.54],
    hug: [3.7, 0.51],
    part: [1.8, 0.38],
    touch: [1.9, 0.48],
    walk: [1.65, 0.59],
    run: [1.15, 0.57],
    jump: [1.1, 0.76],
    slip: [1.3, 0.615],
    recover: [1.55, 0.72],
    collide: [1.55, 0.56],
  },
  case: {
    zip: [1.6, 0.52],
    grip: [1.1, 0.68],
    strain: [1.65, 0.64],
    topple: [1.8, 0.615],
    peel: [2.15, 0.68],
    lift: [1.5, 0.6],
    lower: [1.24, 0.72],
    drop: [0.95, 0.45],
    catch: [1.45, 0.51],
    push: [2.15, 0.62],
    pull: [2.15, 0.62],
    carry: [2.45, 0.65],
    pass: [2.1, 0.54],
    unzip: [1.9, 0.61],
    show: [1.75, 0.58],
  },
  churn: {
    stall: [2.65, 0.7],
    crank: [2.5, 0.33],
    jam: [1.65, 0.63],
    sugar: [2.5, 0.45],
    taste: [2.55, 0.67],
  },
  tray: {
    tip: [1.85, 0.73],
    tap: [2.18, 0.44],
    balance: [2.6, 0.54],
    spill: [2.1, 0.49],
    serve: [2.3, 0.6],
  },
  winch: {
    setDown: [3.25, 0.58],
    alarm: [1.65, 0.35],
    loseGrip: [2.35, 0.54],
    kickback: [2.35, 0.56],
    hook: [3.15, 0.74],
    wind: [3.05, 0.52],
    dock: [3.3, 0.8],
  },
  doors: { arrive: [2.45, 0.42], leave: [2.65, 0.54] },
  bell: { ring: [1.85, 0.33], offer: [2.3, 0.56] },
  lantern: {
    polish: [1.95, 0.43],
    raise: [1.5, 0.58],
    rest: [1.55, 0.65],
    put: [2.05, 0.66],
    pick: [1.9, 0.38],
    light: [1.6, 0.37],
    dim: [1.7, 0.56],
    give: [2.2, 0.58],
  },
  parcel: {
    throw: [1.85, 0.67],
    give: [1.9, 0.58],
    fumble: [1.65, 0.5],
    put: [2.05, 0.65],
    pick: [1.85, 0.37],
    present: [1.83, 0.63],
    squeeze: [1.7, 0.48],
    scramble: [3.6, 0.81],
  },
} as const;
export const duets = [
  "relayFall",
  "steady",
  "helpUp",
  "highFive",
  "dance",
  "floorFive",
  "together",
];
export const footwork = [
  ...duets,
  "stumble",
  "stamp",
  "spin",
  "limp",
  "flinch",
  "nurse",
  "offerHand",
  "waitFive",
  "sideFall",
];
export type Kit = keyof typeof actions;
export const performance: Record<string, readonly number[]> = Object.assign(
  {},
  ...Object.values(actions),
);
export type Side = "hero" | "partner";
export type Event = {
  delivery?: Delivery;
  linger?: boolean;
  gesture?: Gesture;
  id: string;
  subject: Side;
  action: string;
  timing?: "late" | "quick";
  response?: "knock" | "nod" | "wave" | "flinch";
  sound?:
    | "hush"
    | "hold"
    | "release"
    | "applause"
    | "click"
    | "laughter"
    | "bell"
    | "hum"
    | "horn";
  path?: "toward" | "away";
  repeats?: number;
  intensity?: number;
  distance?: "close" | "far";
  mood: string;
  reaction?: string;
  cue: Cue;
  speaker?: Side | "narrator";
  aim?: "other" | "prop" | "floor" | "away" | "camera" | "up";
  remember?: string;
  payoff?: string;
};
export type View = {
  move?: Move;
  phase?: number;
  angle: string;
  event: string;
  cue?: Cue;
};
export type Passage = {
  design?: Design;
  production: "ensemble";
  version: 2;
  place: string;
  partner: string;
  kit: Kit;
  weather?: string;
  rug?: boolean;
  later?: boolean;
  passenger?: string;
  note?: boolean;
  memory?: boolean;
  age?: number;
  events: Event[];
  views: View[];
};
export type Scene = Pick<
  Passage,
  | "design"
  | "place"
  | "partner"
  | "kit"
  | "weather"
  | "rug"
  | "memory"
  | "age"
  | "note"
  | "passenger"
> & { period?: number };
export type Beat = Event & {
  continuation?: boolean;
  remainingSteps?: number;
  catchPending?: boolean;
  support?: { yield: number; recover: number };
  question?: true;
  line?: {
    gesture: "ask" | "disclose" | "withdraw" | "insist" | "explain";
    lead: number;
    accent: number;
    settle: number;
    listen: number;
    answer: number;
  };
  approachEdge?: boolean;
  pursued?: boolean;
  crossing?: boolean;
  balancing?: { who: Side; from: number; to: number };
  handPause?: "take" | "feel" | "release";
  start: number;
  end: number;
  frame: number;
  passage: number;
  scene: Scene;
  words: number[][];
};
export type Cut = View & {
  travel?: { move: Move; start: number; end: number; direction: number };
  detail?: Side;
  // Saved shots with no path retain their fixed view.
  crane?: { start: number; end: number; from: number; to: number };
  holdFrom?: number;
  frame: number;
  passage: number;
  place: string;
};
export type Score = {
  fps: number;
  events: Beat[];
  views: Cut[];
  length: number;
};
export type Ensemble = {
  assets: { version: 2; production: "ensemble"; cast: string[] };
  tracks: Score;
};
export const railSets = [
  "station",
  "hall",
  "corridor",
  "terrace",
  "court",
  "gym",
];
export function cameraName(angle: string, set: string, index = 16, side = 1) {
  if (angle === "track" && railSets.includes(set)) return "rail" + index;
  if (angle === "high") return "high";
  if (angle === "shoulder" || angle === "pov")
    return side === 1 ? "left" : "right";
  if (["low", "gap", "feet"].includes(angle)) return "1";
  if (["face", "listener", "hands", "prop", "letter"].includes(angle))
    return "2";
  return "0";
}
// "Hall" on a school-only board means the corridor between classes.
// Resolve the setting once for rendering, asset staging and validation.
function locationOf(board: Passage[]) {
  const school =
    !board.some((s) => s.design?.location) &&
    board.some((s) => ["gym", "court", "corridor"].includes(s.place)) &&
    !board.some((s) =>
      ["lobby", "terrace", "station", "cabin"].includes(s.place),
    );
  return (s: Passage) => (school && s.place === "hall" ? "corridor" : s.place);
}
// A single, continuous camera move can cross an editorial paragraph.
// Only follow changes in level. Reserve static wides for the approach,
// comparisons, a held decision and any contact needing a fixed reference.
const verticalSets = ["gym", "stage", "court", "corridor", "lobby"];
function elevation(action: string) {
  if (["relayFall", "sideFall", "slip", "topple"].includes(action)) return 1;
  if (["recover", "helpUp"].includes(action)) return -1;
  return 0;
}
function followHeight(
  events: Beat[],
  views: Cut[],
  fps: number,
  length: number,
) {
  let previous = -Infinity;
  const starts = views.filter((c) => c.holdFrom == null);
  for (const [i, cut] of starts.entries()) {
    if (
      cut.move ||
      !verticalSets.includes(cut.place) ||
      !["wide", "low"].includes(cut.angle)
    )
      continue;
    const end = starts[i + 1]?.frame ?? length;
    const candidates = events.filter(
      (e) => e.start < end && e.end > cut.frame && elevation(e.action),
    );
    // If a person falls and stands in a single take, keep the horizon
    // locked. The direction change needs a clear view of the floor.
    if (candidates.length !== 1) continue;
    const e = candidates[0],
      up = elevation(e.action) < 0;
    if (
      e.scene.kit === "winch" ||
      e.scene.kit === "doors" ||
      e.scene.kit === "tray"
    )
      continue;
    const d = e.end - e.start;
    const impact = e.frame;
    const begin = up
      ? e.start + Math.round(d * 0.12)
      : impact - Math.round(fps * (e.action === "relayFall" ? 0.79 : 0.62));
    const finish = up
      ? e.start + Math.round(d * 0.94)
      : impact + Math.round(fps * 0.28);
    if (impact < cut.frame || impact >= end || begin - previous < fps * 3.1)
      continue;
    const start = Math.max(cut.frame, begin),
      stop = Math.min(end - 1, finish);
    if (stop - start < fps * 0.66) continue;
    const path = {
      start,
      end: stop,
      from: up ? 32 : 0,
      to: up ? 0 : 32,
    };
    for (const v of views) {
      if (v === cut || v.holdFrom === cut.frame) v.crane = path;
    }
    previous = stop;
  }
}
export function ensembleFiles(board: Passage[]) {
  const place = locationOf(board);
  const files = new Set<string>();
  const rising = new Set(
    board.filter((s) => s.events.some((e) => elevation(e.action))).map(place),
  );
  let weather = "sun",
    lightsOut = false;
  for (const s of board) {
    if (!s.memory) weather = s.weather ?? weather;
    const night =
      (s.weather ?? weather) === "night" ||
      lightsOut ||
      s.events.some((e) => e.action === "blackout");
    if (!s.memory)
      for (const e of s.events) {
        if (e.action === "blackout") lightsOut = true;
        if (e.action === "restore") lightsOut = false;
      }
    if (
      s.views.some((v) => v.angle === "coast") ||
      s.events.some((e) => coastalReveal(s, e))
    ) {
      for (const pass of ["coast0", "coastlit"]) {
        files.add("cliff/" + pass + ".webp");
        if (night || s.memory) files.add("cliff/" + pass + "-night.webp");
      }
    }
    // An unbroken view can begin in the previous paragraph. Include a
    // path only for rooms where a fall or recovery actually occurs.
    const room = place(s);
    if (
      verticalSets.includes(room) &&
      rising.has(room) &&
      s.views.some((v) => ["wide", "low"].includes(v.angle))
    ) {
      for (let i = 0; i <= 32; i++) {
        files.add("cliff/" + room + "crane" + i + ".webp");
        if (night || s.memory)
          files.add("cliff/" + room + "crane" + i + "-night.webp");
      }
    }
    // A detail may cut back to a face once its information is clear.
    const angles = s.views.map((v) => v.angle);
    if (s.views.some((v) => v.move === "slide")) angles.push("track");
    if (s.events.some((e) => e.action === "stumble")) angles.push("feet");
    if (angles.at(-1) === "feet" || s.events.some(checksFooting))
      angles.push("face");
    if (s.events.some((e) => e.action === "stumble" || e.action === "steady"))
      angles.push("wide", "hands");
    if (
      ["parcel", "lantern", "bell"].includes(s.kit) &&
      angles.some((a) => a === "face" || a === "listener")
    )
      angles.push("pov");
    for (const angle of angles) {
      if (angle === "coast") continue;
      const count = angle === "track" && railSets.includes(s.place) ? 33 : 1;
      for (let i = 0; i < count; i++)
        for (const side of [1, -1]) {
          const plate =
            angle === "house" || angle === "ceiling"
              ? angle + "0"
              : angle === "vista"
                ? "vista0"
                : angle === "cable"
                  ? "line0"
                  : place(s) + cameraName(angle, place(s), i, side);
          files.add("cliff/" + plate + ".webp");
          if (night || s.memory) files.add("cliff/" + plate + "-night.webp");
        }
    }
  }
  return [...files];
}

// A strong light outdoors can reveal how far it reached. Only take this
// reverse when the director left space for a sustained single action.
function coastalReveal(s: Passage, e: Event) {
  return (
    s.place === "terrace" &&
    s.kit === "lantern" &&
    e.action === "light" &&
    (e.intensity ?? 1) > 0.81 &&
    s.events.length === 1 &&
    s.views.length === 1 &&
    ["wide", "two", "low"].includes(s.views[0].angle)
  );
}

// A held spin can use all the time the writer gave it. Timing data is
// shared with the voice room and the director's silent rehearsal.
export const playLength = (e: Pick<Event, "action" | "repeats">) =>
  (performance[e.action]?.[0] ?? 0) *
  (e.action === "spin" && e.repeats ? 1 + 0.67 * (e.repeats - 1) : 1);
type RecordedPassage = Segment & {
  voices?: { from: number; to: number; start: number; end: number }[];
};
function eventTime(seg: RecordedPassage, cue: Cue) {
  if (!seg.voices?.length) return cueTime(seg, cue);
  const pos = cueOffset(seg.text, cue);
  const turn = seg.voices.find((t) => pos >= t.from && pos < t.to);
  if (!turn) return cueTime(seg, cue);
  const words = (seg.words ?? []).filter(
    (w) => w.start >= turn.start - 0.001 && w.start < turn.end,
  );
  if (pos === turn.from) return words[0]?.start ?? turn.start;
  // Use the actual turn's word clock. An ASR spelling error on a previous
  // character can no longer steal the first syllable of the reply.
  const span = Math.max(1, turn.to - turn.from);
  const fraction = (pos - turn.from) / span;
  const sizes = words.map(
    (w) =>
      w.w
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, "").length,
  );
  let offset = Math.round(fraction * sizes.reduce((a, b) => a + b, 0));
  for (const [i, word] of words.entries()) {
    if (offset < sizes[i])
      return word.start + (offset / sizes[i]) * (word.end - word.start);
    offset -= sizes[i];
  }
  return turn.start + fraction * (turn.end - turn.start);
}

// A double take can be the only clue that a fall was intentional.
// Make room for both looks, and get back out in time for the fall.
function checksFooting(e: Event, i: number, events: Event[]) {
  const up = events[i + 1],
    fall = events[i + 2];
  return (
    e.action === "look" &&
    e.aim === "floor" &&
    up?.action === "look" &&
    up.aim === "other" &&
    ["sideFall", "slip"].includes(fall?.action) &&
    up.subject === e.subject &&
    fall.subject === e.subject
  );
}
// Cue offsets count letters, including speech in unspaced scripts. Keep
// punctuation with the preceding speaker, even when two share a line.
function questions(text: string) {
  const stops: number[] = [];
  let pos = 0;
  for (const c of text.normalize("NFKC").toLowerCase()) {
    if (/[\p{L}\p{M}\p{N}]/u.test(c)) pos += c.length;
    else if (/[?؟՞]/u.test(c)) stops.push(pos);
  }
  return stops;
}
function timeDialogue(events: Beat[], fps: number, length: number) {
  for (const [i, e] of events.entries()) {
    if (
      e.speaker !== e.subject ||
      !["speak", "look", "hesitate", "nod"].includes(e.action) ||
      e.handPause ||
      e.balancing
    )
      continue;
    const gesture =
      e.mood === "ashamed" || e.mood === "sad" || e.mood === "tired"
        ? "withdraw"
        : e.question
          ? "ask"
          : ["proud", "tender", "relieved"].includes(e.mood)
            ? "disclose"
            : ["angry", "afraid", "focused"].includes(e.mood)
              ? "insist"
              : "explain";
    const first = e.words[0]?.[0] ?? e.start;
    const last = e.words.at(-1)?.[1] ?? e.end;
    const limit = events[i + 1]?.start ?? length;
    const lead = Math.max(e.start, first - Math.round(fps * 0.13));
    const settle = Math.min(limit, last + Math.round(fps * 0.21));
    if (settle - lead < fps * 0.28) continue;
    // Find a stressed vowel near the end of a question, earlier in
    // a protest. A brief answer still needs time to open and settle.
    const target =
      first +
      (last - first) *
        (gesture === "ask" ? 0.72 : gesture === "insist" ? 0.29 : 0.47);
    let peak = target,
      best = -Infinity;
    for (const [a, b] of e.words) {
      const at = a + 0.56 * (b - a);
      const strength =
        Math.min(b - a, 0.42 * fps) - 0.71 * Math.abs(at - target);
      if (strength > best) {
        peak = at;
        best = strength;
      }
    }
    const span = settle - lead;
    const accent = Math.round(
      Math.min(settle - span * 0.24, Math.max(lead + span * 0.27, peak)),
    );
    const quiet = ["ashamed", "tender", "relieved", "sad"].includes(
      e.reaction ?? "",
    );
    const listen = Math.round(
      Math.min(
        limit - 0.16 * fps,
        Math.max(
          first + (last - first) * (quiet ? 0.64 : 0.31),
          accent - (quiet ? 0.01 : 0.14) * fps,
        ),
      ),
    );
    const answer = Math.min(
      limit,
      Math.round(
        Math.max(last + 0.23 * fps, listen + (quiet ? 1.06 : 0.75) * fps),
      ),
    );
    e.line = { gesture, lead, accent, settle, listen, answer };
  }
}
function carryImbalance(events: Beat[], fps: number) {
  // A conversation or reaction between trip and landing is playing
  // inside that movement. Keep the weight off centre across every cut.
  for (let i = 0; i < events.length; i++) {
    const trip = events[i];
    if (
      trip.action !== "stumble" ||
      trip.balancing ||
      !["open", "parcel", "lantern"].includes(trip.scene.kit)
    )
      continue;
    for (let j = i + 1; j < events.length && j <= i + 8; j++) {
      const next = events[j];
      if (
        next.start - trip.end > fps * 11 ||
        next.scene.place !== trip.scene.place ||
        next.scene.period !== trip.scene.period ||
        next.scene.memory !== trip.scene.memory ||
        next.scene.kit !== trip.scene.kit ||
        next.scene.partner !== trip.scene.partner
      )
        break;
      if (["slip", "sideFall"].includes(next.action)) {
        const own = trip.subject === next.subject;
        const end = own
          ? next.start + Math.round(fps * 0.26)
          : next.frame + Math.round(fps * 0.21);
        const pose = { who: trip.subject, from: trip.frame, to: end };
        for (let k = i; k <= j; k++) events[k].balancing = pose;
        break;
      }
      if (next.action === "stumble" && next.subject === trip.subject) continue;
      if (
        next.action === "look" ||
        next.action === "touch" ||
        next.action === "flinch"
      )
        continue;
      if (
        next.subject !== trip.subject &&
        ["nurse", "speak", "turn"].includes(next.action)
      )
        continue;
      break;
    }
  }
}
export function score(
  board: Passage[],
  segments: RecordedPassage[],
  fps: number,
): Score {
  if (board.length !== segments.length)
    throw Error("Ensemble needs a recorded passage for every scene");
  const length = Math.round(segments.at(-1)!.end * fps);
  const events: Beat[] = [],
    views: Cut[] = [];
  const place = locationOf(board);
  // Store drawings once on the board. A return to a room always sees the
  // same object, even in a flashback or a direct seek into a later chapter.
  const holder = board.find((row) => row.design?.holder)?.design?.holder;
  const handheld = board.find((row) => row.design?.object)?.design?.object;
  const rooms = new Map<string, Design>();
  for (const row of board)
    if (row.design) {
      const key = place(row),
        d = row.design;
      const room = rooms.get(key) ?? {};
      room.dressing ??= d.dressing;
      room.air ??= d.air;
      room.edge ??= d.edge;
      room.backdrop ??= d.backdrop;
      room.location ??= d.location;
      rooms.set(key, room);
    }
  const rugs = new Set(board.filter((s) => s.rug).map(place));
  const note = board.some(
    (s) =>
      s.views.some((v) => v.angle === "letter") ||
      s.events.some((e) => e.action === "read"),
  );
  let weather = "sun",
    age = 18,
    period = 0,
    flashback = 0;
  board.forEach((s, passage) => {
    const seg = segments[passage],
      first = Math.round(seg.start * fps),
      limit = Math.round(seg.end * fps);
    const time = (cue: Cue) => Math.round(eventTime(seg, cue) * fps);
    if (!s.memory) {
      if (s.later || (s.age != null && s.age !== age)) period++;
      weather = s.weather ?? weather;
      age = s.age ?? age;
    } else if (s.later) flashback++;
    const passenger =
      s.kit === "winch"
        ? (s.passenger ??
          board
            .slice(passage + 1)
            .find((x) => x.kit === "doors" && !!x.memory === !!s.memory)
            ?.partner ??
          "mom")
        : undefined;
    const room = rooms.get(place(s));
    const scene = {
      ...(room || (s.kit === "parcel" && handheld)
        ? {
            design: {
              ...room,
              air: s.design?.air ?? room?.air,
              holder: s.kit === "parcel" ? holder : undefined,
              object: s.kit === "parcel" ? handheld : undefined,
            },
          }
        : {}),
      period: s.memory ? flashback : period,
      note,
      passenger,
      place: place(s),
      ...(rugs.has(place(s)) ? { rug: true } : {}),
      kit: s.kit,
      partner: s.partner,
      weather: s.weather ?? weather,
      age: s.age ?? age,
      memory: !!s.memory,
    };
    const times = s.events.map((e) => time(e.cue));
    const stops = questions(seg.text);
    const offsets = stops.length
      ? s.events.map((e) => cueOffset(seg.text, e.cue))
      : [];
    // Equal or extremely close translated triggers share the available lead-in and tail.
    const span = limit - first;
    const weights = s.events.map(playLength);
    const total = weights.reduce((a, b) => a + b, 0);
    const boundaries = [first];
    for (let i = 1; i < times.length; i++) {
      const d = weights[i],
        p = performance[s.events[i].action][1];
      const ideal = times[i] - Math.round(fps * d * p);
      const left = weights.slice(0, i).reduce((a, b) => a + b, 0);
      const min = Math.min(span / total, fps * 0.72);
      boundaries.push(
        Math.round(
          Math.min(
            limit - (total - left) * min,
            Math.max(ideal, boundaries[i - 1] + weights[i - 1] * min),
          ),
        ),
      );
    }
    boundaries.push(limit);
    s.events.forEach((e, i) => {
      const d = weights[i],
        p = performance[e.action][1],
        a = boundaries[i],
        b = boundaries[i + 1];
      const duration = Math.min(b - a, Math.round(d * fps));
      const start = Math.min(
        b - duration,
        Math.max(a, times[i] - Math.round(p * duration)),
      );
      const end = start + duration,
        contact = e.timing === "quick" ? 0.55 : e.timing === "late" ? 0.84 : p,
        frame = start + Math.round(contact * duration);
      const words = (seg.words ?? [])
        .filter(
          (w) =>
            w.start * fps >= times[i] - 1 &&
            w.start * fps < (times[i + 1] ?? limit) - 1,
        )
        .map((w) => [
          Math.round(w.start * fps),
          Math.round(w.end * fps),
          /[ouöüоую]/iu.test(w.w) ? 1 : /[ieиеэ]/iu.test(w.w) ? 2 : 0,
          Number(/^[^\p{L}]*[pmbпмб]/iu.test(w.w)),
          Number(/[pmbпмб][^\p{L}]*$/iu.test(w.w)),
        ]);
      const question = stops.some(
        (stop) => stop > offsets[i] && stop <= (offsets[i + 1] ?? Infinity),
      );
      events.push({
        ...e,
        scene,
        passage,
        start,
        end,
        frame,
        words,
        ...(question ? { question: true as const } : {}),
      });
    });
    const local = events.slice(-s.events.length);
    // A palm slap followed by the helper considering a pull keeps
    // both hands on the same mark until the decision is made.
    for (const [i, beat] of local.entries()) {
      const watch = local[i + 1],
        decide = local[i + 2];
      if (
        beat.action === "floorFive" &&
        watch?.action === "look" &&
        watch.subject !== beat.subject &&
        watch.aim === "floor" &&
        decide?.action === "hesitate" &&
        decide.subject === watch.subject &&
        decide.start - beat.end < 2 * fps
      ) {
        beat.handPause = "take";
        beat.frame = beat.start + Math.round(0.44 * (beat.end - beat.start));
        watch.handPause = "feel";
        decide.handPause = "release";
      }
    }
    for (const [i, v] of s.views.entries()) {
      const beat = local.find((e) => e.id === v.event)!;
      const offset =
        v.phase ??
        (v.angle === "gap" ? 0.55 : v.angle === "hands" ? 0.26 : undefined);
      const insert =
        v.phase != null ||
        (offset != null &&
          [
            "hook",
            "loseGrip",
            "kickback",
            "pass",
            "throw",
            "give",
            "offer",
            "serve",
            "topple",
          ].includes(beat.action));
      let frame = !i
        ? first
        : insert && offset != null
          ? Math.round(beat.start + (beat.end - beat.start) * offset)
          : v.cue
            ? time(v.cue)
            : beat.start;
      const prev = views.at(-1);
      let event = v.event;
      const before = local[local.indexOf(beat) - 1];
      // A director may cue the close-up on the very next reaction.
      // Get there just BEFORE the palms meet. Preserve the wide approach
      // and explicit timing. Don't cut into an unrelated earlier gesture.
      if (
        i &&
        v.angle === "hands" &&
        !insert &&
        !v.cue &&
        beat.action === "look" &&
        before &&
        [
          "steady",
          "highFive",
          "floorFive",
          "helpUp",
          "touch",
          "greet",
          "pass",
          "give",
          "offer",
          "serve",
        ].includes(before.action)
      ) {
        frame = before.frame - Math.round(0.19 * fps);
        event = before.id;
      }
      const detail =
        v.angle === "feet" &&
        beat.action === "look" &&
        beat.aim === "floor" &&
        s.partner !== "solo"
          ? beat.subject === "hero"
            ? "partner"
            : "hero"
          : undefined;
      if (
        i &&
        (frame >= limit - 5 ||
          frame - (prev?.frame ?? 0) < Math.round(fps * 0.42))
      )
        continue;
      views.push({ ...v, event, detail, place: place(s), passage, frame });
    }
    // Leave an insert once the hands separate or a glance lands. Only
    // use spare time on a final reaction. An explicit phase or story
    // detail (e.g. the brake) retains its full directed length.
    const last = local.at(-1)!,
      detail = views.at(-1)!;
    if (
      last.action === "look" &&
      detail.passage === passage &&
      !detail.cue &&
      detail.phase == null &&
      ((detail.angle === "feet" && detail.detail) ||
        (detail.angle === "hands" && detail.event !== last.id))
    ) {
      const back = Math.max(last.start, detail.frame + Math.round(1.24 * fps));
      if (limit - back >= fps * 1.05)
        views.push({
          angle: "face",
          event: last.id,
          passage,
          place: place(s),
          frame: back,
        });
    }
    const glance = local.findIndex(checksFooting);
    if (glance > 0) {
      const foot = local[glance],
        fall = local[glance + 2];
      const from = foot.start,
        to = fall.start - Math.round(0.1 * fps);
      if (
        to - from >= fps * 1.32 &&
        detail.frame < from - fps * 0.75 &&
        ["wide", "low", "high"].includes(detail.angle)
      ) {
        views.push(
          {
            frame: from,
            event: foot.id,
            angle: "face",
            passage,
            place: place(s),
          },
          {
            frame: to,
            event: fall.id,
            angle: detail.angle,
            passage,
            place: place(s),
          },
        );
      }
    }
    const firstAct = local[0];
    if (coastalReveal(s, firstAct) && limit - firstAct.frame > fps * 1.6) {
      views.push({
        event: firstAct.id,
        angle: "coast",
        place: place(s),
        passage,
        frame: firstAct.frame + Math.round(0.37 * fps),
      });
    }
  });
  // A performer approaching a mark in several moves needs space left
  // for each one. Camera boundaries never consume a step.
  for (let i = events.length - 2; i >= 0; i--) {
    const a = events[i],
      b = events[i + 1];
    if (
      a.scene.place !== b.scene.place ||
      a.scene.memory !== b.scene.memory ||
      a.scene.period !== b.scene.period ||
      a.scene.kit !== b.scene.kit ||
      a.scene.partner !== b.scene.partner
    )
      continue;
    if (a.subject !== b.subject) {
      if (
        a.action === "scramble" &&
        b.action === "run" &&
        b.path === "toward"
      ) {
        // Keep the follower behind the dropped parcel. Their run finishes
        // the same chase instead of sending both performers back again.
        a.pursued = true;
        b.crossing = !!b.scene.rug;
      }
      continue;
    }
    if (
      a.scene.rug &&
      ["walk", "run"].includes(a.action) &&
      ["stumble", "slip", "steady", "sideFall"].includes(b.action)
    ) {
      a.approachEdge = true;
      // Give a catch on a visible obstruction one short insert. Return to
      // the directed wide shot while the body is still pitching forward.
      const index = views.findIndex(
        (v) =>
          v.event === b.id &&
          ["low", "wide"].includes(v.angle) &&
          Math.abs(v.frame - b.start) <= 1,
      );
      const prev = views[index - 1],
        cut = views[index];
      if (
        b.action === "stumble" &&
        a.passage === b.passage &&
        prev &&
        cut &&
        !cut.cue &&
        cut.phase == null
      ) {
        const at = Math.max(
          prev.frame + Math.round(0.55 * fps),
          b.start - Math.round(0.175 * fps),
        );
        const back = b.frame - 1;
        if (
          back - at >= fps * 0.54 &&
          (views[index + 1]?.frame ?? length) - back >= fps * 0.55
        ) {
          views.splice(
            index,
            1,
            { ...cut, angle: "feet", frame: at },
            { ...cut, frame: back },
          );
        }
      }
    }
    if (a.action === "walk" && b.action === "walk" && a.path === b.path) {
      a.remainingSteps = (b.remainingSteps ?? 1) + 1;
      b.continuation = true;
    }
    if (
      a.action === "stumble" &&
      b.action === "steady" &&
      b.start - a.end <= fps * 4 &&
      a.scene.age === b.scene.age
    ) {
      // Protect the fall from the speech clock. Reach while the other
      // actor is still pitching forward, and give any extra time to the
      // supporting grip. Keep the words and the director’s cuts in place.
      const reach = Math.min(
        a.end,
        a.frame + Math.max(1, Math.round(fps * 0.105)),
      );
      if (b.end - reach < fps * 1.2) continue;
      a.catchPending = true;
      b.continuation = true;
      a.end = b.start = reach;
      b.frame = reach + Math.round(fps * 0.39);
      const yieldAt = b.frame + Math.round(fps * 0.25);
      b.support = {
        yield: yieldAt,
        recover: Math.max(yieldAt + 1, b.end - Math.round(fps * 0.96)),
      };
      // Move an unanchored wrist detail with the contact. A later
      // passage boundary still exists for seeking and word alignment.
      const detailIndex = views.findIndex(
        (v, j) =>
          v.event === b.id &&
          v.angle === "hands" &&
          !v.cue &&
          v.phase == null &&
          views[j - 1]?.passage === v.passage,
      );
      if (detailIndex >= 0) {
        const [detail] = views.splice(detailIndex, 1);
        const at = b.frame - Math.round(0.15 * fps);
        const insertion = views.findIndex((v) => v.frame > at);
        const index = insertion < 0 ? views.length : insertion;
        const prev = views[index - 1];
        if (
          prev &&
          at - prev.frame >= fps * 0.42 &&
          (views[index]?.frame ?? length) - at >= fps * 0.42
        ) {
          views.splice(index, 0, {
            ...detail,
            passage: prev.passage,
            frame: at,
          });
        } else {
          // A cut on the passage boundary can itself show the grip.
          const contact = views
            .slice()
            .reverse()
            .find((v) => v.frame <= b.frame);
          if (
            contact &&
            contact.frame > b.start &&
            contact.event === b.id &&
            !contact.cue
          )
            contact.angle = "hands";
        }
      }
      const contactView = views
        .slice()
        .reverse()
        .find((v) => v.frame <= b.frame);
      if (
        contactView &&
        ["feet", "face", "listener", "pov", "shoulder"].includes(
          contactView.angle,
        )
      )
        contactView.angle = "wide";

      // If we are still holding when the next line begins, let the
      // audience see how they are supporting each other. Come back out
      // before they let go. No extra cut if the reply follows quickly.
      const viewIndex = views.findIndex(
        (v) => v.event === b.id && v.passage === b.passage,
      );
      const reply = views[viewIndex];
      if (
        detailIndex < 0 &&
        reply &&
        !reply.cue &&
        reply.phase == null &&
        (reply.angle === "wide" || reply.angle === "two") &&
        reply.frame - b.frame > fps * 1.4 &&
        b.support.recover - reply.frame > fps * 1 &&
        (views[viewIndex + 1]?.frame ?? length) - b.support.recover >=
          fps * 0.84
      ) {
        const back = Math.min(
          reply.frame + Math.round(1.27 * fps),
          b.support.recover,
        );
        views.splice(
          viewIndex,
          1,
          { ...reply, angle: "hands" },
          { ...reply, frame: back },
        );
      }
    }
  }
  carryImbalance(events, fps);
  timeDialogue(events, fps, length);
  // Consecutive written passages may stay in a single continuous shot.
  // Keep every passage in the timeline for scrubbing and speech lookup.
  for (let i = 1; i < views.length; i++) {
    const a = views[i - 1],
      b = views[i];
    if (
      b.move ||
      a.angle !== b.angle ||
      a.place !== b.place ||
      a.passage === b.passage
    )
      continue;
    const prior = events.find((e) => e.id === a.event)!,
      next = events.find((e) => e.id === b.event)!;
    if (
      prior.scene.kit !== next.scene.kit ||
      prior.scene.partner !== next.scene.partner ||
      prior.scene.period !== next.scene.period ||
      prior.scene.memory !== next.scene.memory ||
      prior.scene.age !== next.scene.age
    )
      continue;
    if (
      prior.subject === next.subject ||
      ["wide", "low", "high", "two", "track", "cable", "vista"].includes(
        a.angle,
      )
    )
      b.holdFrom = a.holdFrom ?? a.frame;
  }
  followHeight(events, views, fps, length);
  // One clock per uninterrupted move, including holds across paragraphs.
  for (let i = 0; i < views.length; i++) {
    const cut = views[i];
    if (cut.holdFrom != null) {
      if (views[i - 1].travel) cut.travel = views[i - 1].travel;
      continue;
    }
    if (!cut.move || cut.move === "still" || cut.crane) continue;
    const end =
      views.find((v) => v.frame > cut.frame && v.holdFrom == null)?.frame ??
      length;
    if (end - cut.frame < fps * 0.75) continue;
    const direction =
      events.find((e) => e.id === cut.event)?.subject === "partner" ? -1 : 1;
    cut.travel = {
      move: cut.move,
      start: cut.frame,
      end: Math.min(end - 1, cut.frame + fps * 4),
      direction,
    };
  }
  return { fps, events, views, length };
}
