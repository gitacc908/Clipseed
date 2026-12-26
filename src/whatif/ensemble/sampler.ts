import { gestureAt, impacts, tickAt } from "../../../shared/whatif-cinema.ts";
import type { Beat, Score, Side } from "../../../shared/whatif-ensemble.ts";
import {
  elbowBend,
  joint,
  abs,
  cos,
  ease,
  floor,
  handle,
  lerp,
  max,
  min,
  mix,
  other,
  PI,
  play,
  pulse,
  radius,
  ramp,
  setup,
  sin,
  unit,
  wheel,
  type Point,
  type World,
} from "./blocking.ts";

const cache = new WeakMap<Score, World[]>();
// Accumulate the clock of the last light and next light separately per world.
// Repeated flashes leave afterglow. A sustained light with an explicit dim
// remains on until that cue. All optical changes are continuous across cuts.
const envelopeCache = new WeakMap<
  Score,
  Map<Beat, { from: number; to: number; next: Beat }>
>();
function envelope(score: Score, frame: number, e: Beat) {
  let fades = envelopeCache.get(score);
  if (!fades) {
    fades = new Map();
    const lit = new Map<string, Beat>();
    for (const beat of score.events) {
      if (beat.scene.kit !== "lantern") continue;
      const key = [beat.scene.memory, beat.scene.period, beat.scene.age].join(
        "/",
      );
      const prev = lit.get(key);
      if (beat.action === "dim") lit.delete(key);
      if (beat.action === "light") {
        if (prev && (prev.intensity ?? 1) >= (beat.intensity ?? 1)) {
          const gap = beat.start - prev.end;
          fades.set(prev, {
            from: prev.end + min(score.fps * 4, gap * 0.4),
            to: prev.end + min(score.fps * 13, gap * 0.95),
            next: beat,
          });
        }
        lit.set(key, beat);
      }
    }
    envelopeCache.set(score, fades);
  }
  for (const [a, { from, to, next }] of fades) {
    if (
      frame < a.end ||
      a.scene.memory !== e.scene.memory ||
      a.scene.period !== e.scene.period ||
      a.scene.age !== e.scene.age ||
      from >= to
    )
      continue;
    if (frame < next.end) {
      const before = ramp(frame, from, to);
      const ripple = ramp(
        frame,
        next.start + 0.22 * (next.end - next.start),
        next.start + 0.46 * (next.end - next.start),
      );
      return 1 - 0.956 * before * (1 - ripple);
    }
  }
  return 1;
}
// Save a boundary state for each event. Flashbacks run in a separate timeline.
// A return to a set recovers its props. Costumes and weather follow the people.
export function rehearsal(score: Score) {
  if (cache.has(score)) return cache.get(score)!;
  const parts: World[] = [];
  const rooms = new Map<string, World>();
  let present: World | undefined, past: World | undefined;
  const portable = new Map<string, World>();
  // A role may be cast long before it walks in. Inspect the first actual
  // participation in each scene, not a character's name in the cast list.
  const entrances = new Map<string, boolean>();
  const desks = new Map<string, number>();
  for (const e of score.events) {
    const s = e.scene,
      scene = [s.memory, s.period, s.place, s.kit, s.age, s.partner].join("/");
    const room = [s.place, s.age].join("/");
    if (!desks.has(room) && (e.action === "put" || e.action === "leaveNote"))
      desks.set(
        room,
        e.subject === "partner" ? (s.rug ? 460 : 620) : s.rug ? 820 : 660,
      );
    if (
      !entrances.has(scene) &&
      (e.subject === "partner" ||
        e.speaker === "partner" ||
        [
          "hug",
          "greet",
          "collide",
          "reassure",
          "throw",
          "give",
          "pass",
          "steady",
          "relayFall",
          "helpUp",
          "dance",
          "highFive",
          "floorFive",
        ].includes(e.action)) &&
      e.distance !== "far"
    )
      entrances.set(scene, e.action === "enter");
  }
  for (const e of score.events) {
    const s = e.scene;
    const prior = s.memory ? past : present;
    const prev = prior?.scene.period === s.period ? prior : undefined;
    const key = [s.memory, s.period, s.place, s.kit, s.age, s.partner].join(
      "/",
    );
    const initial = setup(s);
    const last = rooms.get(key);
    const same = prev && prev === last;
    let start = last ? { ...last, scene: s } : initial;
    const carried = [
      s.memory,
      ["lantern", "bell", "parcel"].includes(s.kit) ? 0 : s.period,
      s.kit,
      s.age,
    ].join("/");
    if (!same) {
      const room = [s.place, s.age].join("/");
      if (!last && desks.has(room)) {
        start.desk = 1;
        start.tableX = desks.get(room)!;
      }
      if (!last && entrances.get(key)) {
        start.partner.gone = 1;
        start.partner.x = -162;
      }
      if (!last && s.kit === "doors" && e.action !== "arrive") start.door = 1;
      if (prev) {
        start = {
          ...start,
          hero: {
            ...start.hero,
            mood: prev.hero.mood,
            wet: prev.scene.age === s.age ? prev.hero.wet : 0,
          },
          sugar: prev.scene.age === s.age ? prev.sugar : 0,
          blackout: prev.blackout,
          leftNote: prev.leftNote,
          letter: start.paperOnDesk ? 1 : prev.leftNote ? 0 : prev.letter,
          cap: prev.cap,
          partner: {
            ...start.partner,
            mood:
              prev.scene.partner === s.partner
                ? prev.partner.mood
                : start.partner.mood,
          },
        };
      }
    }
    // Following someone who just left is an entrance in the new room.
    // On a return visit their old stopping point is no longer the doorway.
    if (
      prev?.partner.gone &&
      prev.scene.partner === s.partner &&
      prev.scene.place !== s.place &&
      s.kit === "parcel" &&
      !start.partner.gone &&
      e.subject === "hero" &&
      e.action === "walk"
    ) {
      start.hero = { ...start.hero, x: 1090 };
      start.partner = { ...start.partner, x: 522 };
    }
    const prop = portable.get(carried);
    if (
      !same &&
      s.kit === "winch" &&
      e.action === "setDown" &&
      prev?.scene.kit === "case" &&
      prev.hero.grip
    ) {
      start.hero = { ...start.hero, x: 797, dir: 1, grip: 1 };
      start.bag = { ...prev.bag, x: 942 };
    }
    if (!same && prop && s.kit === "case") {
      const carrier = prop.partner.grip ? "partner" : "hero";
      start.hero = { ...start.hero, grip: prop.hero.grip };
      start.partner = { ...start.partner, grip: prop.partner.grip };
      const x =
        prop.scene.place === s.place
          ? prop.bag.x
          : start[carrier].x + prop.bag.x - prop[carrier].x;
      start.bag = { ...prop.bag, x };
    }
    if (!same && prop && ["parcel", "lantern", "bell"].includes(s.kit)) {
      start.receiver = prop.receiver;
      start.glow = prop.glow;
      start.high = prop.high;
      start.onTable = prop.onTable;
      if (prop.onTable) {
        start.tableX = prop.tableX;
        start.desk = 1;
      }
    }
    parts.push(start);
    const next = play(start, e, 1);
    rooms.set(key, next);
    portable.set(carried, next);
    if (s.memory) past = next;
    else present = next;
  }
  cache.set(score, parts);
  return parts;
}
// A catch moves at body speed up to contact and absorbs the shock
// quickly. Give the actors time to decide when they can let go.
export function motionPhase(e: Beat, frame: number) {
  const progress = (a: number, b: number) => unit((frame - a) / max(1, b - a));
  if (!e.support) return progress(e.start, e.end);
  const { yield: yieldAt, recover } = e.support;
  return (
    0.44 * progress(e.start, e.frame) +
    0.17 * progress(e.frame, yieldAt) +
    0.09 * progress(yieldAt, recover) +
    0.3 * progress(recover, e.end)
  );
}
// A line lands in three stages. The speaker moves into the stress,
// the listener takes it in and both have time to settle. Keep the
// contact rig in charge of occupied hands and load-bearing shoulders.
function actLine(w: World, e: Beat, frame: number, fps: number) {
  if (!e.line) return;
  const { gesture, lead, accent, settle, listen, answer } = e.line;
  const speaker = w[e.subject],
    listener = w[other(e.subject)];
  const free = (a: World["hero"]) =>
    !a.gone &&
    !a.embrace &&
    !a.grip &&
    !a.crank &&
    !a.rim &&
    !a.palm &&
    !a.reach &&
    !a.joining;
  const size =
    e.subject === "hero"
      ? 0.9
      : w.scene.partner === "sister"
        ? 1.12
        : w.scene.partner === "friend"
          ? 1.04
          : 0.76;
  const space =
    listener.gone || w.scene.partner === "solo"
      ? 1
      : ramp(abs(listener.x - speaker.x), 257, 346);
  const lean = (delta: number) => (delta < 0 ? delta : delta * space);
  const arrival = pulse(frame, lead, accent, settle);
  const phrasing =
    ramp(frame, lead, min(accent, lead + fps * 0.35)) *
    (1 - ramp(frame, max(accent, settle - fps * 0.38), settle));
  const amount = size * (0.63 * arrival + 0.37 * phrasing);
  if (free(speaker)) {
    speaker.accent = unit(amount);
    const sign =
      gesture === "ask"
        ? -0.137
        : gesture === "withdraw"
          ? 0.19
          : gesture === "insist"
            ? 0.21
            : gesture === "disclose"
              ? -0.099
              : 0.061;
    speaker.tilt += speaker.dir * sign * amount;
    if (!speaker.fall) {
      speaker.lean +=
        speaker.dir *
        amount *
        lean(
          gesture === "ask"
            ? 0.13
            : gesture === "withdraw"
              ? 0.12
              : gesture === "insist"
                ? 0.17
                : gesture === "disclose"
                  ? -0.084
                  : 0.05,
        );
      speaker.bend +=
        amount * (gesture === "withdraw" ? 18 : gesture === "insist" ? 11 : -5);
    }
  }
  if (
    !free(listener) ||
    listener.back ||
    w.scene.partner === "solo" ||
    !e.reaction ||
    answer - listen < 3
  )
    return;
  const startled = ["surprised", "afraid", "angry"].includes(e.reaction);
  const doubt = ["uncertain", "suspicious"].includes(e.reaction);
  const hurt = ["sad", "ashamed"].includes(e.reaction);
  const soft = ["relieved", "tender", "delighted"].includes(e.reaction);
  if (!(startled || doubt || hurt || soft)) return;
  const length = answer - listen;
  const first = min(length * 0.36, (startled ? 0.135 : 0.31) * fps);
  const notice = pulse(frame, listen, listen + first, answer);
  const follow = pulse(
    frame,
    listen + first * 0.58,
    listen + length * 0.61,
    answer,
  );
  listener.notice = notice;
  listener.tilt +=
    listener.dir *
    ((startled ? -0.21 : doubt ? -0.16 : hurt ? 0.19 : 0.067) * notice +
      (startled ? 0.12 : soft ? 0.15 : 0.061) * follow);
  if (!listener.fall) {
    listener.lean +=
      listener.dir *
      lean(
        (startled ? -0.23 : doubt ? -0.12 : hurt ? -0.043 : 0.12) * notice +
          (startled ? 0.093 : hurt ? 0.17 : 0.042) * follow,
      );
    listener.bend +=
      notice * (startled ? 17 : doubt ? 8 : 2) +
      follow * (hurt ? 20 : soft ? 7 : -3);
  }
}
export function performanceAt(score: Score, frame: number) {
  const { events, views, fps } = score;
  const starts = rehearsal(score);
  let cut = 0;
  while (views[cut + 1]?.frame <= frame) cut++;
  const view = views[cut],
    passage = view.passage;
  let index = events.findIndex((e) => e.passage === passage);
  while (
    (events[index + 1]?.passage === passage ||
      (events[index]?.catchPending && events[index + 1]?.support)) &&
    events[index + 1].start <= frame
  )
    index++;
  const e = events[index],
    start = starts[index],
    t = frame / fps;
  const p = motionPhase(e, frame);
  const w = play(start, e, p);
  // Impulses ring across edits but never leak into another room or time.
  let recoil = 0,
    lift = 0;
  if (e.scene.design) {
    for (let i = index; i >= 0 && frame - events[i].frame < 1.45 * fps; i--) {
      const hit = events[i];
      if (
        hit.scene.place !== e.scene.place ||
        hit.scene.period !== e.scene.period ||
        hit.scene.memory !== e.scene.memory
      )
        break;
      if (!impacts.has(hit.action) || frame < hit.frame) continue;
      const age = (frame - hit.frame) / fps;
      const strength = hit.action === "stamp" ? 0.57 : 1;
      recoil += strength * sin(age * 21) * Math.exp(-age * 3.7);
      lift += strength * abs(sin(age * 15)) * Math.exp(-age * 4.4);
    }
  }
  if (w.glow > 0) w.glow *= envelope(score, frame, e);
  if (e.support)
    w[e.subject].feeling = ramp((frame - e.frame) / fps, 0.21, 1.12);
  if (e.support && frame >= e.frame && frame < e.end) {
    const support = w[other(e.subject)],
      caught = w[e.subject];
    const elapsed = (frame - e.frame) / fps;
    const tense =
      ramp(elapsed, 0, 0.25) * (1 - ramp(frame, e.support.recover, e.end));
    // Feel the weight, check the planted shoe and then meet the other
    // person's look before releasing the forearm.
    const exhale = tense * (1 - Math.exp(-elapsed * 1.8));
    const sway =
      tense * (6 * sin(elapsed * 4.1) * Math.exp(-elapsed * 1.6) - 4 * exhale);
    support.effort *= 1 - 0.98 * ramp(elapsed, 0.19, 0.59);
    support.bend += sway - 12 * exhale;
    caught.bend += 9 * tense - 5 * exhale;
    support.lean *= 1 - 0.48 * exhale;
    caught.tilt += caught.dir * 0.17 * tense * pulse(elapsed, 0.05, 0.45, 1.13);
    if (elapsed < 1.18) {
      support.priorAim = "other";
      support.aim = "floor";
      support.look = pulse(elapsed, 0.06, 0.43, 1.14) * tense;
    }
  }
  if (e.balancing) {
    const { who, from, to } = e.balancing;
    const dancer = w[who],
      elapsed = (frame - from) / fps;
    const amount =
      ramp(elapsed, 0.12, 0.65) * (1 - ramp((frame - to) / fps, -0.35, 0));
    const bob = sin(7 * elapsed + 0.55 * sin(elapsed * 4.3));
    dancer.stamp += amount * (0.63 + 0.21 * bob);
    dancer.bend += amount * (17 + 6 * bob);
    dancer.lean -= amount * dancer.dir * (0.17 + 0.09 * bob);
    dancer.tilt +=
      amount * dancer.dir * (0.15 + 0.13 * sin(7 * elapsed - 0.85));
    dancer.flail = max(
      dancer.flail,
      amount * (0.76 + 0.14 * sin(7 * elapsed - 1.6)),
    );
  }
  // The handle has stopped pushing but the unbraked line is still paying
  // out. Apply the same late movement to the rim and the trolley.
  if (w.runback) {
    const coast =
      0.18 * w.runback * (1 - ramp((frame - w.recoilAt) / fps, 0.24, 3.74));
    w.travel += coast;
    w.wheel += coast * PI * 3.5;
  }
  // Actors have a moment to take in a line. A long apology must not get
  // its answer from the listener before the speaker has reached the verb.
  if (e.reaction && e.speaker === e.subject && e.words.length) {
    const first = e.words[0][0],
      last = e.words.at(-1)![1];
    const response = ["ashamed", "tender", "relieved", "sad"].includes(
      e.reaction,
    )
      ? 0.64
      : 0.31;
    const onset = e.line?.listen ?? mix(first, last, response);
    const cutoff = events[index + 1]?.start ?? score.length;
    w[other(e.subject)].feeling = ramp(
      frame,
      min(onset, cutoff - 3),
      min(cutoff, onset + fps * 0.47),
    );
  }
  actLine(w, e, frame, fps);
  let active: Beat | undefined;
  for (let i = events.length - 1; i >= 0; i--) {
    const beat = events[i],
      words = beat.words;
    if (
      words.length &&
      words[0][0] <= frame &&
      words[words.length - 1][1] >= frame
    ) {
      active = beat;
      break;
    }
  }
  // Give stressed words a small physical impulse. Mouth, head and shoulders
  // settle at different times. Replaying a frame in the Lab is deterministic.
  const cadence =
    active?.words.reduce((acc, [a, b], i) => {
      const strength = unit((b - a) / (fps * 0.37)) * (i % 3 === 0 ? 1 : 0.58);
      return max(
        acc,
        pulse(
          frame,
          a - 0.11 * fps,
          a + 0.07 * fps,
          min(a + 0.45 * fps, b + 0.18 * fps),
        ) * strength,
      );
    }, 0) ?? 0;
  const syllable = active?.words.find(([a, b]) => a <= frame && frame <= b);
  const mouth = syllable?.length ? viseme(syllable, frame, fps) : 0;
  const spoken = active?.words;
  const phrase = spoken?.length
    ? unit((frame - spoken[0][0]) / max(1, spoken.at(-1)![1] - spoken[0][0]))
    : 0;
  const energy = spoken?.length
    ? min(
        ramp(frame, spoken[0][0] - 3, spoken[0][0] + 4),
        1 - ramp(frame, spoken.at(-1)![1] - 4, spoken.at(-1)![1] + 3),
      )
    : 0;
  return {
    start,
    recoil,
    lift,
    tick: w.scene.design?.object ? tickAt(score, frame) : undefined,
    w,
    e,
    p,
    t,
    frame,
    fps,
    view,
    cut,
    cadence,
    energy,
    phrase,
    voice: active?.speaker,
    mouth,
    round: syllable?.[2] ?? 0,
  };
}
// Word timings are available in every language. Round or spread the
// lips on vowels and briefly close them on labial stops. A single
// syllable opens once, with short asymmetric pulses for longer words.
function viseme(
  [a, b, shape, closedIn, closedOut]: number[],
  frame: number,
  fps: number,
) {
  const span = max(1, b - a);
  const phase = unit((frame - a) / span);
  const cycles = max(1, roundSyllables(span / fps));
  const attack = closedIn
    ? ramp(phase, 0.07, 0.32)
    : 0.41 + 0.59 * ramp(phase, 0, 0.16);
  const release = closedOut
    ? 1 - ramp(phase, 0.68, 0.93)
    : 1 - 0.61 * ramp(phase, 0.74, 1);
  const peak =
    0.12 + 0.88 * abs(sin(PI * (cycles * phase + 0.075 * sin(phase * PI))));
  return unit(peak * attack * release * (shape === 2 ? 0.82 : 1));
}
const roundSyllables = (span: number) => Math.round(span / 0.204);
export type Sample = ReturnType<typeof performanceAt>;
// A parked parcel is painted with the desk before performers enter
// the room. Share the depth decision with the screen visibility test.
export const behindCast = (w: World) =>
  w.scene.kit === "parcel" && w.onTable === 1;
export function prop(s: Sample): Point {
  const { w } = s;
  switch (w.scene.kit) {
    case "winch":
      return ["setDown", "hook"].includes(s.e.action)
        ? [w.bag.x, w.bag.y]
        : [wheel[0], wheel[1]];
    case "churn":
      return handle(w.churn);
    case "tray":
      return [w.hero.x - 112 + (36 * w.tilt) / 27, 462 + w.hero.bend * 0.54];
    case "case":
      return [w.bag.x, w.bag.y];
    case "lantern":
    case "bell":
    case "parcel": {
      if (w.flight) return w.flight;
      const swap = w.receiver;
      const owner = swap > 0.5 ? w.partner : w.hero;
      const tremor = w.shaking * 4;
      const bob = owner.motion * sin(PI * owner.step) * 8;
      const lamp = w.scene.kit === "lantern";
      const y = lamp ? 414 : 446;
      const seated = mix(w.hero.seated, w.partner.seated, swap);
      const carry: Point = [
        mix(w.hero.x - 99, w.partner.x + 99, swap) +
          tremor * sin(s.t * 37) +
          bob,
        y +
          w.parcelY -
          w.parcelArc -
          20 * sin(swap * PI) -
          w.high * 52 +
          seated * (lamp ? 82 : 72) +
          tremor * cos(s.t * 42) +
          bob * 0.7,
      ];
      if (w.scene.kit === "parcel") {
        const open = ramp(max(w.hero.embrace, w.partner.embrace), 0, 0.68);
        carry[0] += owner.dir * (w.offerOut * 72 - w.press * 26);
        carry[1] += w.offerOut * 31 - w.press * 34;
        const hip: Point = [owner.x - owner.dir * 110, 475];
        const carried = lerp(carry, hip, open);
        carried[1] += sin(PI * open) * 43;
        // A child or crouching performer may bring a device into their
        // chin. Lower the shared carry target before solving either arm.
        if (w.scene.design && !w.parcelArc && !open) {
          for (const side of ["hero", "partner"] as const) {
            if (
              w[side].gone ||
              w[side].fall ||
              (side === "partner" && w.scene.partner === "solo")
            )
              continue;
            const h = skeleton(s, side);
            const dx = carried[0] - h.head[0],
              clearance = 128 * h.scale + 73;
            if (abs(dx) < clearance && carried[1] > h.head[1])
              carried[1] = max(
                carried[1],
                h.head[1] + Math.sqrt(clearance ** 2 - dx ** 2),
              );
          }
        }
        return lerp(carried, [w.tableX, 440], w.onTable);
      }
      return lerp(carry, [w.tableX, 397], w.onTable);
    }
    default:
      return [640, 451];
  }
}
// Store footfalls in the room. During stance each shoe stays at the
// last landing, independent of the speed curve used by the pelvis.
function ankle(a: World["hero"], k: number, rest: number) {
  const n = a.steps,
    d = a.stride,
    forward = Math.sign(d);
  const origin = a.x - a.step * d;
  const landing = (j: number) =>
    origin +
    (j < 0 ? k * rest : j >= n - 2 ? n * d + k * rest : d * (j + 1.45) + k * 3);
  const first = (k === forward ? n - 1 : n - 2) % 2;
  const j = first + Math.floor((a.step - first) / 2) * 2;
  if (j < 0) return { x: landing(-1), rise: 0, roll: 0 };
  const duration = 1 + min(0.21, a.run * 0.21);
  const elapsed = unit((a.step - j) / duration);
  const from = landing(j - 2),
    to = landing(j);
  const amplitude = unit(abs(to - from) / 74);
  const arc = sin(PI * elapsed);
  return {
    x: mix(from, to, ease(elapsed)),
    rise: (42 + 53 * a.run) * amplitude * arc,
    roll: forward * amplitude * arc * (0.48 + 0.43 * a.run - 1.28 * elapsed),
  };
}
// Footfalls are measured in stage distance. One foot stays at the same world
// point while the other arcs forward. Running adds a short unsupported phase.
function skeleton(s: Sample, side: Side) {
  const { w, t, e } = s,
    a = w[side],
    dir = a.dir;
  const role = side === "hero" ? "hero" : w.scene.partner;
  const small =
    role === "hero"
      ? max(0, (18 - w.scene.age!) / 12)
      : w.scene.memory
        ? 0.65
        : 0;
  const scale =
    role === "bram" ? 0.83 : role === "gran" ? 0.68 : 0.768 - small * 0.124;
  const age = 1 - small * 0.37;
  const leg = (role === "gran" ? 115 : 153) * age,
    trunk = 125 * age;
  const f = a.fall,
    phase = PI * a.step;
  const breath = sin(
    t * (role === "bram" ? 2.3 : role === "mom" ? 2.94 : 3.3) + dir,
  );
  const feeling = (name: string) =>
    mix(+(a.from === name), +(a.mood === name), a.feeling);
  const tired = feeling("tired"),
    down = feeling("ashamed") + feeling("sad"),
    alert = feeling("afraid");
  const bounce = a.motion * (9 + 13 * a.run) * sin(phase) ** 2;
  const ground = floor - a.hop;
  const quiet = [
    "look",
    "speak",
    "hesitate",
    "laugh",
    "nod",
    "tremble",
    "light",
    "dim",
    "blackout",
    "restore",
  ].includes(e.action);
  const talk = s.voice === side ? s.energy : 0;
  const reply = s.voice === other(side) ? s.energy : 0;
  const speaking = talk * s.cadence;
  const shift =
    quiet && !a.fall && !a.embrace && !a.grip && !a.rim && !a.crank && !a.gone
      ? sin(t * (role === "sister" ? 2.1 : 1.59) + dir * 1.3) * (1 - a.seated)
      : 0;
  const happy = feeling("delighted"),
    doubt = feeling("suspicious") + feeling("uncertain");
  const chuckle =
    a.gesture === "laugh" ? a.arm * abs(sin(t * 12)) : happy * talk * 0.34;
  // A handle at an adult's knee can already be at a child's chest.
  const highLoad = w.scene.kit === "case" ? small * unit(a.grip * 2.6) : 0;
  const bodyDrop =
    a.bend * (1 - 0.51 * highLoad) +
    tired * 16 +
    down * 6 +
    (leg - 51) * a.seated +
    5 * speaking -
    7 * chuckle +
    shift * 3;
  const hip: Point = [
    a.x + shift * 10 + dir * 29 * f + sin(phase) * a.motion * 5,
    ground - mix(leg - bodyDrop + bounce, 32 - 8 * a.impact, f),
  ];
  const lean =
    a.lean +
    0.042 * shift +
    dir *
      ((quiet ? 0.09 : 0) * (speaking + reply * 0.42) -
        a.seated * 0.035 +
        0.16 * tired +
        0.08 * down -
        0.1 * alert -
        0.11 * a.embrace) +
    a.effort * sin(t * 37) * 0.024;
  const brace =
    w.scene.kit === "case"
      ? a.grip * mix(0.055, 0.17, ramp(w.bag.y, 371, 443))
      : w.scene.kit === "churn"
        ? a.crank * 0.067
        : 0;
  // Let the listener notice the news, lean in and settle. Hands carrying
  // a load, a held embrace and all contact motions keep their own solver.
  const answer =
    w.scene.design &&
    quiet &&
    !a.grip &&
    !a.joining &&
    !a.embrace &&
    !a.fall &&
    !a.seated &&
    !e.handPause &&
    !e.balancing
      ? side === e.subject
        ? (e.delivery === "curious"
            ? 0.075
            : e.delivery === "dry"
              ? -0.041
              : 0) * pulse(s.p, 0.06, 0.46, 1)
        : (e.reaction === "surprised"
            ? -0.095
            : e.reaction === "suspicious"
              ? 0.074
              : e.reaction === "tender"
                ? 0.043
                : 0) * pulse(s.p, 0.19, 0.59, 1)
      : 0;
  const angle = mix(
    (lean + dir * (brace + answer)) * (1 - 0.84 * highLoad) +
      dir * highLoad * 0.008,
    -dir * 1.36,
    f,
  );
  const neck: Point = [
    hip[0] + sin(angle) * trunk,
    hip[1] - cos(angle) * trunk + breath * (2 + tired * 4) + a.shock * 6,
  ];
  const head: Point = [
    neck[0] +
      sin(angle * 0.61) * scale * 59 -
      dir * f * 36 +
      dir * a.embrace * 12,
    mix(
      neck[1] -
        scale * 123 +
        down * 7 +
        alert * 8 +
        sin(phase - 0.5) * a.motion * 4,
      ground - 126 * scale + 6 * a.impact,
      f,
    ),
  ];
  if (a.embrace || w[other(side)].embrace) {
    // Chests meet while the cheeks rest side by side. Leave room for the
    // other performer's face even if just one has returned the embrace.
    const partner = w[other(side)];
    const centre = (a.x + partner.x) * 0.5;
    const limit = scale * 134 + 1.3;
    const gap = dir * (centre - head[0]);
    head[0] -= dir * max(0, limit - gap);
    head[1] += a.embrace * (side === "hero" ? 9 : -5);
  }
  // Lead with the pupils, follow with a chin dip or a lift. Aim is
  // retained by the world, including a response in a different view.
  const pitchFor = (aim: string) =>
    aim === "floor" ? 0.243 : aim === "up" ? -0.188 : aim === "prop" ? 0.08 : 0;
  const pitch = mix(
    pitchFor(a.priorAim),
    pitchFor(a.aim),
    ramp(a.look, 0.27, 1),
  );
  const tilt =
    a.tilt +
    dir * pitch * (1 - f) * (1 - a.embrace) +
    dir * (0.073 * speaking - 0.14 * chuckle - 0.086 * doubt + 0.045 * reply) +
    angle * 0.48 +
    dir *
      (down * 0.22 - 0.105 * alert + 0.06 * breath * tired + 0.18 * a.embrace) +
    sin(t * 5 + dir) * 0.015;
  const feet = [-1, 1].map((k, i) => {
    const moving = a.steps >= 2 && a.step > 0 && a.step < a.steps;
    const stride = moving
      ? ankle(a, k, 36 * age)
      : { x: a.x + k * 36 * age, rise: 0, roll: 0 };
    const up = stride.rise;
    const front = k * dir > 0;
    const flick = front ? max(0, a.kick) : max(0, -a.kick);
    const heel = front ? a.heels : a.trailing;
    const pirouette = a.gesture === "spin";
    const tap = (pirouette ? !front : front) ? a.stamp : 0;
    const pivot = pirouette
      ? front
        ? -26 * dir * a.stamp
        : dir * a.stamp * (14 - 65 * cos(a.turn))
      : 0;
    return {
      point: [
        mix(
          stride.x +
            pivot +
            (flick * (front ? 67 : -48) + tap * 29) * dir +
            dir * a.seated * 103 +
            k * (a.spread + a.bend * 0.29 + a.effort * 13) * (1 - a.motion),
          hip[0] +
            dir *
              ((146 + 32 * k - (front ? 41 : 24) * heel) * age -
                (i ? 0 : 111) * a.tuck),
          f,
        ),
        ground -
          up -
          32 * flick -
          (front ? 101 : 69) * heel * age -
          71 * tap -
          a.hop * (i ? 0.22 : 0.06) -
          f * (i ? 0 : 9 + 18 * a.tuck),
      ] as Point,
      rotation:
        stride.roll +
        dir *
          (f * -0.24 -
            heel * 0.86 +
            (i ? 0 : a.tuck * 0.74) -
            a.hop * 0.003 -
            0.5 * tap +
            flick * (front ? -0.48 : 0.71)),
    };
  });
  return {
    a,
    side,
    role,
    head,
    tilt,
    hip,
    neck,
    feet,
    scale,
    dir,
    breath,
    angle,
    feeling,
    age,
  };
}
export function ringTarget(w: World, dir: number, i: number) {
  // A point gripped on the right travels down when the rim turns
  // clockwise. The partner on the opposite side travels up. During
  // contact, the local angular offset to a spoke is constant.
  const arc = 1.57;
  const u = ((((-w.wheel * dir) / arc + i * 0.5) % 1) + 1) % 1;
  const back = unit((u - 0.63) / 0.37);
  const phi = (u <= 0.63 ? u : 0.63 * (1 - ease(back))) * arc - 0.495;
  const out = sin(back * PI);
  return {
    point: [
      wheel[0] - dir * (radius * cos(phi) + out * 44),
      wheel[1] + radius * sin(phi),
    ] as Point,
    grip: 1 - out,
  };
}
// The badge brushes the outline by the ear. During a peel it follows the
// fingers all the way to the case rather than flying back on a second arc.
export function badgePoint(
  bag: World["bag"],
  head: Point,
  scale: number,
): Point {
  const origin: Point = [bag.x + 56, bag.y + 84];
  const ear: Point = [head[0] + scale * 130, head[1] + scale * 75];
  const [x, y] = lerp(origin, ear, bag.sticker);
  const flight = sin(PI * bag.sticker);
  return [x + flight * (bag.peel ? 0 : 87), y - flight * (bag.peel ? 0 : 126)];
}
export function actor(s: Sample, side: Side) {
  const { w, t, e, p } = s,
    { kit } = w.scene,
    pose = skeleton(s, side);
  const { a, head, role, hip, neck, scale, dir, angle, feeling } = pose;
  const b = skeleton(s, other(side)),
    busy = side === e.subject;
  const objective = prop(s);
  const aim = (mode: string): Point =>
    mode === "up"
      ? [head[0] + dir * 36, 0]
      : mode === "floor"
        ? [head[0] + dir * 60, floor]
        : mode === "away"
          ? [head[0] - dir * 380, head[1] + 63]
          : mode === "camera"
            ? [head[0], head[1]]
            : mode === "prop"
              ? kit === "winch" && e.action === "point"
                ? [992, 391]
                : objective
              : w.scene.partner === "solo" || b.a.gone
                ? [640, head[1] + 30]
                : b.head;
  const target = lerp(aim(a.priorAim), aim(a.aim), a.look);
  if (a.notice && ["ashamed", "sad"].includes(a.mood))
    target[1] = mix(target[1], floor, a.notice * 0.83);
  const forward = cos(a.turn),
    turn = a.turn < 0;
  const travel = turn ? max(a.motion, 1 - forward) : a.motion;
  const yaw = mix(
    min(
      1,
      0.12 + 0.48 * unit(abs(target[0] - head[0]) / 275) + 0.48 * a.motion,
    ),
    abs(forward),
    turn ? unit(travel) : a.stamp * Number(a.gesture === "spin"),
  );
  // The eyes lead a change of direction, then find the partner again
  // as the weight comes to rest. A traveller looks down the path.
  const delta = (target[0] - head[0]) * dir;
  const gaze = [
    mix(min(1, max(-1, delta / 150)), 0.8 * abs(forward), unit(travel)),
    mix(max(-1, min(1, (target[1] - head[1]) / 176)), 0.12, unit(travel)),
  ];
  const talk =
    s.voice === side
      ? s.mouth
      : busy && e.action === "speak" && s.voice === "narrator"
        ? s.mouth * 0.59
        : 0;
  const hands = [-1, 1].map((k, i) => {
    const shoulder: Point = [
      neck[0] +
        k *
          dir *
          (36 - 23 * a.grip - 21 * a.crank) *
          scale *
          cos(angle) *
          cos(a.turn),
      neck[1] + 14 + k * dir * 36 * scale * sin(angle),
    ];
    let point: Point = [
      shoulder[0] + k * dir * (17 + sin(t * 2.3) * 3) * forward,
      hip[1] + 14 - abs(sin(t * 2.1 + i)) * 4,
    ];
    // Oppose the leg swing with a bent elbow and a delayed wrist. A run
    // drives the forearm up to chest height before it travels backwards.
    if (a.motion) {
      const travel = Math.sign(a.stride);
      const swing = -k * cos(PI * (a.step - a.steps) - 0.34);
      const front = 0.5 + swing * 0.5;
      point[0] +=
        travel * (swing * (61 + 42 * a.run) + 12 + 21 * a.run) * a.motion;
      point[1] -= a.motion * (6 + 20 * a.run + front * (14 + 62 * a.run));
      point[1] -= swing * swing * 15 * a.motion;
    }
    let grip = 0,
      spread = 0;
    function to(xy: Point, amount: number, hold = 0) {
      point = lerp(point, xy, amount);
      grip = mix(grip, hold, amount);
    }
    const arm = a.arm;
    if (a.fall) to([hip[0] + dir * (i ? 66 : 13), floor - 24], a.fall);
    if (a.push && e.action === "recover" && !i)
      to([hip[0] - dir * 27, floor - 14], a.push, 0.12);
    if (a.shock && e.action !== "topple") {
      to([neck[0] + dir * k * 133, neck[1] + 19 + k * 31], a.shock);
      spread = a.shock;
    }
    if (a.gesture === "spin") {
      const reach =
        146 * cos(a.turn - 0.28) * (1 - 0.48 * pulse(p, 0.23, 0.48, 0.77));
      to([neck[0] + k * reach, neck[1] + 44 + 27 * k * sin(a.turn)], a.arm);
      spread = 0.76 * a.arm;
    }
    if (a.rub && i === a.sore) {
      const reach = 17 + (a.sore ? 59 : -69) * a.back;
      const wrist = lerp(
        [neck[0] + dir * reach, neck[1] + 63],
        [hip[0] + dir * 17, hip[1] - 55],
        a.fall,
      );
      to(wrist, a.rub, 0.46);
    }
    if (a.gesture === "dance") {
      const flare = abs(a.arm);
      to(
        [neck[0] + k * (115 + 28 * flare), neck[1] + 36 - k * a.arm * 94],
        flare,
      );
      spread = flare;
    }
    if (a.flail) {
      to(
        [
          neck[0] + k * (146 + sin((e.balancing ? t * 9 : p * 23) + k) * 11),
          neck[1] + 11 - k * dir * 65 * sin(e.balancing ? t * 7 : p * 9),
        ],
        a.flail,
      );
      spread = a.flail;
    }
    if (a.save) {
      if (a.fall) {
        to(
          i
            ? [hip[0] + dir * 17, hip[1] - 125]
            : [hip[0] - dir * 32, floor - 15],
          a.save,
        );
      } else {
        to([neck[0] + dir * (i ? 119 : 10), neck[1] + (i ? 64 : 48)], a.save);
      }
      spread = max(spread, a.save);
    }
    if (a.reachUp && i) {
      const high: Point = [
        (a.x + b.a.x) * 0.5 - dir * 7,
        (neck[1] + b.neck[1]) * 0.5 - 86,
      ];
      to(high, a.reachUp);
      spread = a.reachUp;
    }
    if (a.palm && i) {
      const pull = e.handPause ? b.a.curl : 0;
      to([hip[0] + dir * (16 + 18 * pull), hip[1] - 137 - 24 * pull], a.palm);
      spread = a.palm * (1 - 0.51 * pull);
    }
    if (a.joining && i && (e.action === "floorFive" || e.handPause)) {
      to(
        [b.hip[0] + b.dir * (21 + 18 * a.curl), b.hip[1] - 149 - 24 * a.curl],
        a.joining,
        a.curl,
      );
      spread = a.joining * (1 - a.curl);
    } else if (a.joining && i) {
      const up = e.action === "helpUp";
      const patient = busy ? b : pose;
      const fall = up ? patient.a.fall : 0;
      const middle: Point = [
        (neck[0] + b.neck[0]) * 0.5,
        (neck[1] + b.neck[1]) * 0.5 + 19,
      ];
      const meet: Point = lerp(
        middle,
        [patient.hip[0] + patient.dir * 39, 497],
        fall,
      );
      to([meet[0] - dir * 6, meet[1] + dir * 5], a.joining, 0.84);
      spread = pulse(p, 0.13, 0.29, 0.39);
      if (e.action === "steady" && busy) spread = max(spread, 0.62 * a.joining);
    } else if (a.joining && !i && !busy && e.action === "steady") {
      // The second hand braces the falling forearm just above the wrist.
      const palm: Point = [
        (neck[0] + b.neck[0]) * 0.5 + dir * 7,
        (neck[1] + b.neck[1]) * 0.5 + 40,
      ];
      to(palm, ramp(p, 0.31, 0.56) * (1 - ramp(p, 0.65, 0.92)), 0.66);
    }
    if (a.gesture === "tap" && i)
      to([objective[0] - 141, objective[1] - 52 + 39 * a.push], a.arm, 0.78);
    if (a.gesture === "knock" && i) to([248, 391 + 37 * a.push], a.arm, 0.88);
    if (a.gesture === "wave" && i) {
      to([neck[0] + dir * (136 + 21 * sin(p * 19)), neck[1] - 64], arm);
      spread = arm;
    }
    if (a.gesture === "jump") to([neck[0] + k * 154, neck[1] - 53], arm);
    if (
      e.line &&
      !a.palm &&
      busy &&
      ["speak", "look"].includes(a.gesture) &&
      !a.fall
    ) {
      const size = a.accent;
      const style = e.line.gesture;
      if (style === "ask") {
        // The second palm opens later. Keep fingers below the eyes.
        const ask = i ? size : ramp(size, 0.24, 1) * 0.89;
        to(
          [
            neck[0] + dir * k * (116 + size * 23),
            neck[1] + (i ? 36 : 67) - size * 24,
          ],
          ask,
        );
        spread = ask;
      } else if (style === "withdraw") {
        to([hip[0] + dir * (i ? 31 : 11), hip[1] - (i ? 19 : 23)], size, 0.41);
        spread = 0.21 * size;
      } else if (style === "disclose" && i) {
        to([neck[0] + dir * 16, neck[1] + 51], size, 0.26);
        spread = size * 0.5;
      } else if (i) {
        const emphatic = style === "insist";
        to(
          [
            neck[0] + dir * (emphatic ? 161 : 131),
            neck[1] + (emphatic ? 38 : 66) - size * 19,
          ],
          size,
          emphatic ? 0.14 : 0,
        );
        spread = size * (emphatic ? 0.9 : 0.64);
      }
    } else if (
      !busy &&
      a.notice &&
      i &&
      !a.fall &&
      ["afraid", "surprised", "angry"].includes(a.mood)
    ) {
      to([neck[0] + dir * 61, neck[1] + 46], a.notice, 0.25);
      spread = a.notice * 0.71;
    } else if (
      (a.gesture === "speak" || a.gesture === "look") &&
      !a.palm &&
      i
    ) {
      const quiet = feeling("sad") + feeling("ashamed") + feeling("uncertain");
      const speak = s.voice === side ? s.energy : 0;
      const inflection =
        speak * (0.41 + 0.27 * sin(s.phrase * PI * 3) + s.cadence * 0.44);
      const size = unit(max(a.gesture === "speak" ? arm : 0, inflection));
      const out = role === "sister" ? 142 : 123;
      to(
        [
          neck[0] + dir * mix(out, 52, quiet),
          neck[1] + 46 + sin(18 * p) * 13 - s.cadence * 14,
        ],
        size,
      );
      spread = size * (0.77 - quiet * 0.37);
    }
    if (a.gesture === "point" && i)
      to([neck[0] + dir * 158, neck[1] + 17], arm);
    if (kit === "doors" && side === "partner") {
      const wait =
        e.action === "arrive"
          ? 1 - ramp(p, 0.03, 0.32)
          : e.action === "leave"
            ? ramp(p, 0.48, 0.79)
            : 1 - w.door;
      to([a.x + k * 81, 422], wait, 0.82);
    }
    if (a.gesture === "hesitate" && i)
      to([neck[0] + dir * 85, neck[1] + 38], arm);
    if (a.gesture === "laugh")
      to([neck[0] + dir * (k * 22 + 24), hip[1] - 41], arm);
    if (a.reach && i) {
      const touch = e.action === "touch";
      to(
        a.gesture === "waitFive"
          ? [neck[0] + dir * 141, neck[1] + 38]
          : touch
            ? [b.neck[0] - dir * 45, b.neck[1] + 27]
            : [(a.x + b.a.x) / 2, (b.neck[1] + neck[1]) / 2 + 24],
        a.reach,
      );
      spread = a.reach;
    }
    if (a.embrace) {
      const returnArm = side === "partner" && i === 1;
      const squeeze =
        e.action === "hug"
          ? pulse(p, 0.54, side === "hero" ? 0.65 : 0.81, 0.99)
          : 0;
      to(
        [
          b.neck[0] +
            dir *
              ((i ? 25 : 14) +
                squeeze * 11 -
                20 * (1 - ramp(a.embrace, 0.68, 1))),
          b.neck[1] + (side === "hero" ? 38 : 83) + k * 6 - squeeze * 11,
        ],
        a.embrace,
        (returnArm ? 0.48 : 0.26) + squeeze * 0.4,
      );
    }
    if (e.action === "loseGrip" && side === e.subject) {
      const sore = i ? pulse(p, 0.51, 0.65, 0.97) : pulse(p, 0.59, 0.78, 0.99);
      to([neck[0] + dir * (i ? 85 : 65), neck[1] + (i ? 64 : 72)], sore);
      spread = unit(pulse(p, 0.42, 0.54, 0.77) + 0.34 * sore);
    }
    if (w.sharing && kit === "open") {
      const center = (a.x + b.a.x) / 2;
      to(
        [
          center + dir * k * 12,
          (neck[1] + b.neck[1]) / 2 +
            62 +
            14 * k +
            7 * (busy ? 1 : -1) +
            w.shaking * 4 * cos(t * 32),
        ],
        w.sharing,
        0.42,
      );
    }
    if (a.rim) {
      const h = ringTarget(w, dir, i);
      to(h.point, a.rim, h.grip);
      spread = max(spread, 1 - h.grip);
    }
    const handleSpan =
      scale < 0.768 ? 21 - 7 * unit((0.768 - scale) / 0.124) : 21;
    if (a.grip)
      to(
        [
          w.bag.x +
            (k * handleSpan +
              (e.action === "pass" || w.hero.grip * w.partner.grip > 0
                ? -dir * 19
                : 0)) *
              cos((w.bag.angle * PI) / 180),
          w.bag.y + k * handleSpan * sin((w.bag.angle * PI) / 180),
        ],
        a.grip,
        1,
      );
    if (e.action === "peel" && side === "hero" && i) {
      const sticker = badgePoint(w.bag, head, scale);
      to(
        [sticker[0] + 7, sticker[1] + 17],
        min(ramp(p, 0.06, 0.31), 1 - ramp(p, 0.83, 1)),
        0.45,
      );
    }
    if (a.crank) {
      const free = e.action === "taste" && i;
      const crank = handle(w.churn);
      to([crank[0] + k * 14, crank[1]], a.crank, 1);
      if (free)
        to([head[0] + dir * 55, head[1] + 98], pulse(p, 0.26, 0.64, 0.96), 0);
    }
    if (kit === "tray" && side === "hero") {
      const r = (w.tilt * PI) / 180;
      to(
        [objective[0] + k * 39 * cos(r), objective[1] + 11 + k * 39 * sin(r)],
        1,
        0.66,
      );
    }
    if (
      kit === "tray" &&
      side === "partner" &&
      (e.action === "serve" || w.served)
    ) {
      const glass = glassPoint(s);
      to(
        [glass[0] + k * 31, glass[1] - (i ? 28 : 15)],
        max(w.served, ramp(p, 0.13, 0.39)),
        0.78,
      );
      if (i && e.action === "tip") {
        const take = ramp(p, 0, 0.154),
          release = ramp(p, 0.48, 0.82);
        const coin = tipPoint(s);
        to([coin[0] - 8, coin[1] + 15], take * (1 - release), 0.49);
      }
    }
    if (kit === "parcel" || kit === "bell" || kit === "lantern") {
      const owner = side === "hero" ? 1 - w.receiver : w.receiver;
      const toss = e.action === "throw";
      const meet = e.action === "give" || e.action === "offer";
      const transfer = !meet
        ? ramp(owner, 0.17, 0.52)
        : busy
          ? 1 - ramp(p, 0.525, 0.71)
          : ramp(p, 0.29, 0.484);
      const grab =
        e.action === "pick"
          ? ramp(p, 0.05, 0.38)
          : e.action === "put"
            ? 1 - ramp(p, 0.66, 0.91)
            : 1 - w.onTable;
      const actorTalking =
        s.voice === side &&
        e.action === "speak" &&
        i &&
        kit === "lantern" &&
        !w.letter &&
        !w.onTable;
      // Free one hand during a sentence. Both hands close again before a pass.
      if (toss) {
        const ready = busy
          ? pulse(p, 0.21, 0.38, 0.66)
          : pulse(p, 0.32, 0.61, 0.77);
        to([neck[0] + dir * (134 + 16 * k), neck[1] + 29 + 17 * k], ready);
        spread = ready;
      }
      const amount = toss
        ? unit((owner - 0.88) / 0.12)
        : max(
            transfer *
              grab *
              (actorTalking ? 1 - pulse(s.phrase, 0, 0.29, 0.93) : 1),
            w.sharing,
          );
      const tucked =
        kit === "parcel"
          ? ramp(max(w.hero.embrace, w.partner.embrace), 0, 0.64)
          : 0;
      const tap = kit === "bell" && i;
      const offset =
        dir * (w.sharing * 0.5 + (meet ? sin(PI * w.receiver) : 0));
      // Keep the middle of a drawn device readable. Support its two edges
      // and let the giver yield space to the other pair of hands.
      const device = kit === "parcel" && w.scene.design?.object;
      const align = ramp(p, 0.01, 0.25) * (1 - ramp(p, 0.75, 0.99));
      const openGrip = device ? (meet || toss ? 1 - align : 1) : 0;
      const holdWidth = mix(19 - 7 * w.press, 37 - 4 * w.press, openGrip);
      const polish = i ? w.shine : 0;
      to(
        [
          objective[0] +
            (tap ? 0 : k * holdWidth * (1 - tucked)) -
            offset * (19 - 11 * openGrip) +
            polish * 14 * cos(p * 31),
          objective[1] +
            (tap
              ? -74 + w.bell * 13
              : 13 * openGrip * (1 - tucked) + tucked * 32) -
            w.sharing * 13 * (1 - owner) +
            polish * (56 + 20 * sin(p * 31)),
        ],
        amount * (i ? 1 - tucked : 1) * (1 - w.dropped),
        0.66 + 0.24 * w.press,
      );
    }
    if (side === "hero" && !i && w.letter) {
      const paper = letterPoint(s);
      to(
        [paper[0] + 33, paper[1] + 21],
        w.letter * (1 - ramp(w.paperOnDesk, 0.85, 1)),
        0.55,
      );
    }
    if (
      i &&
      busy &&
      e.gesture &&
      !a.fall &&
      !a.embrace &&
      !a.joining &&
      !e.handPause &&
      !e.balancing &&
      !w.letter
    ) {
      const { key, weight } = gestureAt(e.gesture, p);
      to(
        [
          shoulder[0] + dir * key[1] * pose.age,
          shoulder[1] + key[2] * pose.age,
        ],
        weight,
        key[3],
      );
      spread = mix(spread, 1 - key[3], weight);
    }
    // A quick recoil or startle should not carry a loose fist through the chin.
    if (grip < 0.1 || (a.rim > 0 && grip < 0.999)) {
      const limit = 154 * scale;
      const n = Math.hypot(point[0] - head[0], point[1] - head[1]);
      if (n > 0 && n < limit) point = lerp(head, point, limit / n);
    }
    // Translate the shoulder girdle with the reach before solving the elbow.
    const distance = Math.hypot(point[0] - shoulder[0], point[1] - shoulder[1]);
    if (
      a.embrace &&
      distance > 221 * scale + 46 &&
      (kit !== "parcel" ||
        (side === "hero" ? w.receiver === 1 : w.receiver === 0))
    )
      point = lerp(shoulder, point, (221 * scale + 46) / distance);
    const advance = min(48, max(0, distance - 209 * scale));
    const offset = lerp(shoulder, point, advance / max(1, distance));
    return { shoulder: offset, root: shoulder, point, grip, spread };
  });
  if (a.rub) {
    // Follow the elbow of the bent arm, even while the torso is down.
    const hurt = hands[a.sore],
      palm = hands[1 - a.sore];
    const elbow = joint(
      hurt.shoulder,
      hurt.point,
      112 * scale,
      elbowBend(a, a.sore),
    );
    const rub: Point = [
      elbow[0] + dir * (5 + 8 * sin(p * 22)),
      elbow[1] - 8 + 6 * cos(p * 22),
    ];
    palm.point = lerp(palm.point, rub, a.rub);
    const reach = Math.hypot(palm.point[0] - head[0], palm.point[1] - head[1]);
    if (reach > 0 && reach < 155 * scale)
      palm.point = lerp(head, palm.point, (155 * scale) / reach);
    palm.spread = 0.34 * a.rub;
  }
  return { ...pose, hands, yaw, gaze, talk };
}
export type Actor = ReturnType<typeof actor>;
export function letterPoint(s: Sample): Point {
  const { hero, letter, paperOnDesk, tableX } = s.w;
  const position = lerp(
    [hero.x + 23, 439 + hero.seated * 98],
    [hero.x + 103, 399 + hero.seated * 98],
    letter,
  );
  return lerp(position, [tableX + 69, 492], paperOnDesk);
}
export function glassPoint(s: Sample) {
  const tray = prop(s);
  return lerp([tray[0] - 89, tray[1]], [s.w.partner.x + 107, 443], s.w.served);
}

export function tipPoint(s: Sample): Point {
  const { w } = s;
  const tray = prop(s);
  const n = w.coin ?? 0;
  const u = unit((n - 0.51) / 0.49);
  const hand = lerp(
    [w.partner.x + 56, 472],
    [w.partner.x + 150, 410],
    unit(n / 0.51),
  );
  return lerp(
    hand,
    [tray[0] - 76, tray[1] - 11 - 123 * (1 - u) - 23 * pulse(u, 0.66, 0.78, 1)],
    u,
  );
}

// A chassis is supported on the cable. A sudden reverse gives the suspended
// body a damped swing, retained even if the director cuts before it settles.
export function carPosition(s: Sample, large = false) {
  const { w, t } = s;
  const distance = 1 - w.travel;
  const u = 0.113 + distance * 0.618;
  const x = large ? 277 + 920 * u + 205 * u * u : 272 + distance * 694;
  const y = large
    ? 40 + 12 * u + 313 * u * u
    : 12 + 148 * ((x + 40) / 1360) * (1 - (x + 40) / 1360);
  const slope =
    (Math.atan(
      large
        ? (12 + 626 * u) / (920 + 410 * u)
        : (148 / 1360) * (1 - (2 * (x + 40)) / 1360),
    ) *
      180) /
    PI;
  const scale = large ? 1.054 / (1 + distance * 0.56) : 0.369;
  const elapsed = t - w.recoilAt / s.fps;
  const residual =
    elapsed > 0 ? 19 * sin(4 * elapsed) * Math.exp(-0.81 * elapsed) : 0;
  const sway =
    unit(distance * 3) *
    (w.alarm * (7 * sin(t * 3.1) + 2 * sin(t * 4.6)) + residual);
  return { x, y, slope, scale, sway };
}
