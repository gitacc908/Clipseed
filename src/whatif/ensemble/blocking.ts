// Positions are in the vertical action plane, 320 units per metre. The director
// owns time and intent. Only the choreography changes these coordinates.
import type { Beat, Scene, Side } from "../../../shared/whatif-ensemble.ts";
export type Point = [number, number];
export const rugEdge = 615;
export const floor = 620,
  wheel: Point = [432, 430],
  radius = 139,
  caseHeight = 172;
export const { sin, cos, PI, abs, min, max, round } = Math;
export const unit = (x: number) => max(0, min(1, x));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const lerp = (a: Point, b: Point, p: number): Point => [
  mix(a[0], b[0], p),
  mix(a[1], b[1], p),
];
export const ease = (p: number) => 0.5 - 0.5 * cos(PI * unit(p));
export const ramp = (p: number, a: number, b: number) =>
  ease((p - a) / (b - a));
export const pulse = (p: number, a: number, b: number, c: number) =>
  ramp(p, a, b) - ramp(p, b, c);
export const other = (side: Side): Side =>
  side === "hero" ? "partner" : "hero";
export const sides: Side[] = ["partner", "hero"];
export const handle = (a: number): Point => [
  669 + 36 * cos(a),
  470 + 36 * sin(a),
];
export const hookHeight = (engaged: number) => 361 + 43 * engaged;
export const knockBeats = [0.24, 0.44, 0.73];
export function dancer(x: number, dir: number) {
  return {
    x,
    dir,
    turn: 0,
    palm: 0,
    sore: 0,
    stretch: false,
    rub: 0,
    tuck: 0,
    flail: 0,
    heels: 0,
    trailing: 0,
    impact: 0,
    save: 0,
    accent: 0,
    notice: 0,
    kick: 0,
    stamp: 0,
    reachUp: 0,
    joining: 0,
    curl: 0,
    step: 0,
    stride: 0,
    steps: 0,
    run: 0,
    hop: 0,
    bend: 0,
    lean: 0,
    tilt: 0,
    spread: 0,
    fall: 0,
    back: 0,
    grip: 0,
    rim: 0,
    crank: 0,
    embrace: 0,
    seated: 0,
    gone: 0,
    open: 0,
    reach: 0,
    push: 0,
    shock: 0,
    effort: 0,
    motion: 0,
    gesture: "",
    arm: 0,
    wet: 0,
    mood: "calm",
    from: "calm",
    feeling: 1,
    aim: "other",
    gaze: 0,
    priorAim: "other",
    look: 1,
  };
}
export type Dancer = ReturnType<typeof dancer>;
export function setup(s: Scene) {
  const machine = s.kit === "winch",
    kitchen = s.kit === "churn",
    tray = s.kit === "tray";
  return {
    scene: s,
    hero: dancer(
      machine ? 688 : kitchen ? 780 : tray ? 856 : s.kit === "case" ? 785 : 824,
      -1,
    ),
    partner: dancer(
      machine
        ? 228
        : kitchen
          ? 291
          : tray
            ? 459
            : s.kit === "doors"
              ? 332
              : s.kit === "case"
                ? 495
                : 456,
      1,
    ),
    bag: {
      x: machine ? 1097 : 640,
      y: floor - caseHeight,
      angle: 0,
      opened: 0,
      sticker: 0,
      peel: 0,
    },
    curtain: 0,
    wheel: 0,
    travel: 0,
    recoilAt: -999,
    runback: 0,
    brake: 0,
    alarm: 0,
    cap: 1,
    door: 0,
    churn: 0,
    sugar: 0,
    spill: 0,
    tilt: 0,
    wind: 0,
    served: 0,
    glass: 0,
    motor: s.kit === "churn" ? 0 : undefined,
    coin: tray ? 0 : undefined,
    blackout: 0,
    letter: 0,
    leftNote: false,
    paperOnDesk: 0,
    desk: 0,
    tableX: 640,
    onTable: 0,
    high: 0,
    shaking: 0,
    sharing: 0,
    shine: 0,
    glow: 0,
    receiver:
      (s.kit === "bell" ||
        (s.kit === "parcel" && s.design?.holder === "partner")) &&
      s.partner !== "solo"
        ? 1
        : 0,
    bell: 0,
    parcelY: 0,
    parcelArc: 0,
    parcelRoll: 0,
    press: 0,
    offerOut: 0,
    dropped: 0,
    flight: null as Point | null,
  };
}
export type World = ReturnType<typeof setup>;
function step(a: Dancer, b: Dancer, x: number, p: number, running = false) {
  const dx = x - b.x;
  if (abs(dx) < 2) return;
  // Accelerate for the first sixth and decelerate into a planted finish.
  const phase = unit(p),
    k = 1 / 6;
  const m =
    (phase < k
      ? phase ** 2 / (2 * k)
      : phase > 1 - k
        ? 1 - k - (1 - phase) ** 2 / (2 * k)
        : phase - k / 2) /
    (1 - k);
  a.x = mix(b.x, x, m);
  const steps = max(2, Math.ceil(abs(dx) / (running ? 104 : 82)));
  a.steps = steps;
  a.stride = dx / steps;
  a.step = m * steps;
  a.motion = unit(min(m, 1 - m) * steps * 2.5);
  a.run = running ? a.motion : 0;
  a.lean +=
    Math.sign(dx) *
    a.motion *
    ((running ? 0.26 : 0.105) + 0.09 * (1 - 2 * phase));
}
function pair(a: Dancer, b: Dancer, distance: number, p: number, center = 640) {
  const mid = (a.x + b.x) / 2;
  const side = Math.sign(a.x - b.x);
  const left = { ...a },
    right = { ...b };
  step(a, left, center + (side * distance) / 2, p);
  step(b, right, center - (side * distance) / 2, p);
  if (abs(mid - center) > 200) b.lean *= 0.8;
}
function reset(a: Dancer) {
  return {
    ...a,
    turn: 0,
    rub: 0,
    flail: 0,
    heels: 0,
    trailing: 0,
    impact: 0,
    save: 0,
    accent: 0,
    notice: 0,
    kick: 0,
    stamp: 0,
    reachUp: 0,
    joining: 0,
    curl: 0,
    lean: 0,
    bend: 0,
    tilt: 0,
    hop: 0,
    step: 0,
    stride: 0,
    steps: 0,
    run: 0,
    spread: 0,
    open: 0,
    effort: 0,
    shock: 0,
    gesture: "",
    arm: 0,
    motion: 0,
    reach: 0,
    push: 0,
  };
}
export function play(w: World, e: Beat, p: number): World {
  const m = e.action,
    side = e.subject,
    peer = other(side),
    d = {
      ...w,
      bag: { ...w.bag },
      hero: reset(w.hero),
      partner: reset(w.partner),
    };
  const a = d[side],
    b = d[peer],
    u = w[side],
    v = w[peer],
    dir = u.dir;
  const r = (x: number, y: number) => ramp(p, x, y),
    hit = (x: number, y: number, z: number) => pulse(p, x, y, z);
  // Accelerate into the hip contact. The torso loses momentum before
  // the shoes do, with the two heels landing separately. Don't bounce
  // the entire body back up, or the floor reads like a trampoline.
  function land(body: Dancer, start: number, contact: number, tuck = 0) {
    const phase = unit((p - start) / (contact - start));
    const follow = min(0.257, 1 - contact);
    const t = (p - contact) / follow;
    body.fall = phase * (0.13 + 0.87 * phase);
    body.impact = pulse(t, -0.2, 0.052, 0.55);
    body.heels = (1 - 0.52 * tuck) * pulse(t, -0.48, 0.19, 0.84);
    body.trailing = (1 - 0.69 * tuck) * pulse(t, -0.19, 0.38, 1);
    body.tilt -=
      body.dir * (0.18 * body.impact - 0.093 * pulse(t, 0.08, 0.41, 0.92));
    // Try to break the fall. The outside palm takes weight before
    // the torso settles. The other arm follows the momentum.
    body.save = pulse(t, -0.61, -0.06, 0.83);
    const witness = body === a ? b : a;
    if (
      !witness.fall &&
      !witness.gone &&
      !witness.seated &&
      !witness.embrace &&
      (w.scene.kit === "open" || w.scene.kit === "parcel")
    ) {
      const recoil = pulse(t, -0.16, 0.27, 0.76);
      witness.bend += 21 * recoil;
      witness.lean +=
        witness.dir * (0.14 * pulse(t, -0.58, -0.03, 0.46) - 0.13 * recoil);
      witness.tilt += witness.dir * 0.14 * recoil;
      witness.save = 0.81 * pulse(t, -0.36, 0.16, 1);
      if (p >= start) {
        witness.priorAim = witness.aim;
        witness.aim = "other";
        witness.look = r(start, contact);
      }
    }
  }
  const bag = d.bag,
    winch = w.scene.kit === "winch";
  if (m === "point" && winch && side === "hero")
    a.dir = dir + 2 * hit(0.01, 0.25, 0.88);
  for (const who of sides) {
    const f = d[who],
      prev = w[who],
      lead = who === side;
    f.from = prev.mood;
    const reaction =
      m === "hug"
        ? "tender"
        : m === "collide" || m === "relayFall"
          ? "surprised"
          : m === "greet" || m === "highFive"
            ? "delighted"
            : prev.mood;
    f.mood = lead ? e.mood : (e.reaction ?? reaction);
    const response = lead
      ? 0
      : [
            "topple",
            "spill",
            "sugar",
            "kickback",
            "loseGrip",
            "drop",
            "unzip",
            "throw",
            "collide",
            "relayFall",
          ].includes(m)
        ? 0.51
        : 0.24;
    f.feeling = r(response, response + (lead ? 0.35 : 0.37));
    f.priorAim = prev.aim;
    f.aim = lead
      ? (e.aim ??
        ([
          "setDown",
          "tip",
          "tap",
          "stall",
          "zip",
          "grip",
          "strain",
          "peel",
          "lift",
          "drop",
          "lower",
          "topple",
          "push",
          "pull",
          "hook",
          "loseGrip",
          "wind",
          "dock",
          "crank",
          "jam",
          "sugar",
          "taste",
          "balance",
          "spill",
          "serve",
          "catch",
          "unzip",
          "show",
          "ring",
          "fumble",
          "scramble",
          "squeeze",
          "present",
          "pick",
          "put",
        ].includes(m)
          ? "prop"
          : "other"))
      : "other";
    f.look = r(response, response + 0.18);
  }
  if (m === "curtain") d.curtain = r(0.04, 0.82);
  if (m === "point" && winch && side === "hero") a.aim = "prop";
  for (const who of sides)
    if (
      d[who].palm &&
      (![
        "speak",
        "look",
        "nod",
        "laugh",
        "hesitate",
        "offerHand",
        "floorFive",
      ].includes(m) ||
        m === "helpUp")
    )
      d[who].palm *= 1 - r(0, 0.22);
  a.gesture = m;
  a.arm = hit(0.02, 0.4, 1);
  if (m === "turn") {
    a.back = mix(u.back, 1 - u.back, r(0.14, 0.82));
    a.stretch = false;
  } else if (
    u.back &&
    m !== "nurse" &&
    (e.aim === "prop" ||
      e.aim === "other" ||
      !["look", "hesitate", "speak", "nod"].includes(m))
  )
    a.back = u.back * (1 - r(0.04, 0.41));
  if (e.distance === "far" && e.speaker !== e.subject && a.back)
    a.back *= 1 - r(0.11, 0.97);
  if (m === "nod") a.tilt = hit(0.15, 0.49, 0.88) * 0.26 * dir;
  if (m === "bow") {
    a.lean = dir * 0.81 * hit(0.07, 0.51, 0.95);
    a.tilt = dir * 0.28 * hit(0.1, 0.58, 1);
    a.bend = 22 * hit(0.12, 0.51, 0.9);
  }
  if (m === "hesitate") {
    a.lean = dir * (0.17 * hit(0, 0.32, 0.74) - 0.12 * hit(0.41, 0.76, 1));
    a.arm = hit(0.14, 0.42, 0.9);
  }
  if (m === "laugh") a.lean = -dir * 0.18 * sin(PI * p);
  if (m === "enter" || m === "exit") {
    const incoming = m === "enter";
    const anchor = min(893, max(636, v.x));
    const mark = anchor - 358;
    if (incoming) step(b, v, anchor, r(0.015, 0.79));
    const from = incoming ? { ...u, x: -162 } : u;
    a.gone = 0;
    step(a, from, incoming ? mark : -162, r(w.sharing ? 0.17 : 0.01, 0.99));
    a.back = incoming ? 0 : hit(0, 0.14, 0.28);
    if (p === 1 && !incoming) a.gone = 1;
  }
  if (m === "sit" || m === "stand") {
    const sit = m === "sit";
    const move = r(0.02, 0.46),
      bend = hit(0.23, 0.49, 0.96);
    if (sit && w.scene.partner !== "solo" && !v.gone)
      pair(a, b, 293, move, (a.x + b.x) / 2);
    for (const who of sides) {
      const dancer = d[who],
        delay = who === side ? 0 : 0.06;
      dancer.seated = sit
        ? r(0.42 + delay, 0.78 + delay)
        : 1 - r(0.13 + delay, 0.77 + delay);
      dancer.lean += dancer.dir * (0.22 * bend - 0.095 * hit(0.69, 0.82, 1));
      dancer.bend = 12 * bend;
    }
  }
  if (m === "tremble") d.shaking = hit(0.04, 0.33, 0.97);
  if (
    w.sharing &&
    !["reassure", "look", "tremble", "hesitate", "nod"].includes(m)
  )
    d.sharing = w.sharing * (1 - r(0, 0.19));
  if (m === "reassure") {
    if (abs(u.x - v.x) > 282) pair(a, b, 270, r(0.01, 0.42), (a.x + b.x) * 0.5);
    d.sharing = r(0.19, 0.47);
  }
  if (d.sharing) {
    const giver = d.receiver === 1 ? d.hero : d.partner;
    giver.lean += giver.dir * 0.13 * d.sharing;
    const owner = d.receiver === 1 ? d.partner : d.hero;
    owner.bend += 7 * d.sharing;
  }
  if (m === "blackout" || m === "restore") {
    const value = unit(r(0.38, 0.43) - 0.36 * hit(0.44, 0.48, 0.55));
    d.blackout = m === "blackout" ? value : 1 - value;
    a.shock = hit(0.42, 0.56, 0.94);
    b.shock = hit(0.46, 0.65, 0.99);
  }
  if (m === "read") d.letter = r(0.17, 0.62);
  if (m === "stow") d.letter = 1 - r(0.14, 0.74);
  if (m === "leaveNote") {
    d.desk = 1;
    d.paperOnDesk = r(0.21, 0.67);
    d.leftNote = p >= 0.67;
    a.lean = dir * 0.26 * hit(0.07, 0.52, 1);
  }
  if (m === "together") {
    const mid = (u.x + v.x) / 2;
    const dest =
      mid > 622
        ? -min(255, min(u.x, v.x) - 211)
        : min(255, 1069 - max(u.x, v.x));
    step(a, u, u.x + dest, r(0.012, 0.94));
    step(b, v, v.x + dest, r(0.07, 0.998));
  }
  if (m === "walk" || m === "run") {
    const distance = m === "run" ? 361 : 217;
    if (e.approachEdge) {
      const mark = rugEdge - dir * 119;
      step(a, u, mark, p, m === "run");
      if (!v.gone && w.scene.partner !== "solo" && dir * (v.x - mark) < 250)
        step(b, v, mark + dir * 299, r(0.14, 0.98));
    } else if (
      !w.onTable &&
      w.scene.kit === "parcel" &&
      e.path &&
      !v.gone &&
      w.scene.partner !== "solo"
    ) {
      // A directed approach belongs to one performer. The receiver
      // stays planted. Leave enough room for the held parcel and faces.
      const gap = abs(v.x - u.x);
      const travel =
        e.path === "toward"
          ? min(distance, max(0, gap - 289))
          : -min(distance, dir > 0 ? u.x - 167 : 1113 - u.x);
      step(a, u, u.x + dir * travel, p, m === "run");
      if (abs(travel) < 39) {
        const size = (1 - abs(travel) / 39) * hit(0.01, 0.43, 0.98);
        a.stamp += size;
        a.bend += 24 * size;
        a.lean += dir * 0.12 * size;
      }
      if (e.crossing) {
        // Show the grounded leg push off before the other shoe clears the fold.
        const q = unit(0.5 + (dir * (a.x - rugEdge)) / 214);
        a.hop += 29 * 4 * q * (1 - q);
        a.bend += 13 * (pulse(q, 0, 0.07, 0.29) + pulse(q, 0.74, 0.96, 1));
      }
    } else if (w.onTable) {
      // The desk is upstage. Walk on the floor beside it and leave the other actor room.
      const at = w.tableX - dir * 144;
      step(
        a,
        u,
        abs(at - u.x) < 60
          ? u.x - dir * min(183, dir > 0 ? u.x - 183 : 1097 - u.x)
          : at,
        p,
        m === "run",
      );
    } else if (
      w.scene.kit === "parcel" &&
      !v.gone &&
      w.scene.partner !== "solo"
    ) {
      // Keep the follower behind the leader. A new approach will close
      // the remaining distance, rather than moving a whole pair in lockstep.
      const traveling = abs(u.x - v.x);
      if (traveling > 462) {
        step(a, u, u.x + dir * min(distance, traveling - 381), p, m === "run");
        step(
          b,
          v,
          v.x + dir * min(120, dir > 0 ? 1113 - v.x : v.x - 167),
          r(0, 0.65),
        );
      } else {
        const offset =
          dir > 0 ? min(distance, u.x - 167) : min(distance, 1113 - u.x);
        step(a, u, u.x - dir * offset, p, m === "run");
      }
    } else if (
      w.scene.kit !== "open" &&
      w.scene.partner !== "solo" &&
      !v.gone
    ) {
      const offset =
        unit((u.x + v.x) / 2 / 640) >= 0.98
          ? -min(distance, min(u.x, v.x) - 168)
          : min(distance, 1110 - max(u.x, v.x));
      step(a, u, u.x + offset, r(0, 0.92), m === "run");
      step(b, v, v.x + offset, r(0.09, 1), m === "run");
    } else {
      const alone = w.scene.partner === "solo" || v.gone;
      const toward = e.path
        ? e.path === "toward"
        : abs(u.x - v.x) > distance + 246 || alone;
      let delta = toward ? dir : -dir;
      if (
        !e.path &&
        alone &&
        (u.x + delta * distance < 175 || u.x + delta * distance > 1105)
      )
        delta = -delta;
      const left = alone ? 180 : 244,
        right = 1280 - left;
      const room =
        toward && !alone
          ? max(0, abs(v.x - u.x) - 245)
          : max(0, delta > 0 ? right - u.x : u.x - left);
      const amount = min(distance, room / (e.remainingSteps ?? 1));
      step(a, u, u.x + delta * amount, p, m === "run");
      // When already shoulder to shoulder the approaching foot stops
      // short, lands under the pelvis and the other performer yields.
      if (amount < 65) {
        const check = 1 - amount / 65,
          weight = hit(0.05, 0.53, 0.98) * check;
        a.x += delta * 14 * weight;
        a.bend += 19 * weight;
        a.lean += delta * 0.11 * weight;
        a.stamp = hit(0.08, 0.41, 0.64) * check;
        if (!alone && toward)
          b.lean += delta * 0.086 * hit(0.27, 0.64, 0.97) * check;
      }
    }
  }
  if (m === "jump") {
    a.bend = 40 * hit(0, 0.19, 0.36) + 52 * hit(0.72, 0.82, 1);
    const t = unit((p - 0.22) / 0.54);
    a.hop = 4 * t * (1 - t) * 121;
    a.arm = hit(0.15, 0.42, 0.83);
  }
  // A foot catches before the shoulders pitch forward. In the paired
  // version the second person absorbs that momentum a beat later.
  if (["stumble", "relayFall", "steady"].includes(m)) {
    const linked = m === "relayFall",
      caught = m === "steady";
    // A trip and its rescue sometimes straddle a line break. Carry
    // forward the unfinished pitch instead of recovering, then tripping again.
    const q = linked
      ? p * 1.35
      : e.catchPending
        ? 0.41 * r(0, 0.93)
        : caught && e.continuation
          ? 0.41 + 0.59 * r(0, 0.91)
          : p;
    const trip = pulse(q, 0.1, 0.37, 0.69),
      rock = pulse(q, 0.44, 0.63, 0.96);
    const spacing = abs(u.x - v.x);
    const room =
      w.scene.partner === "solo" || v.gone ? 1 : unit((spacing - 221) / 144);
    a.kick = pulse(q, 0.04, 0.24, 0.42) - pulse(q, 0.3, 0.49, 0.69) * 0.72;
    a.lean = dir * ((0.16 + 0.32 * room) * trip - 0.25 * rock);
    a.bend = trip * 45 + 17 * rock;
    a.x += dir * (31 * room * trip - 25 * rock);
    a.spread = 27 * trip + 18 * rock;
    a.shock = pulse(q, 0.19, 0.3, 0.59);
    a.flail = pulse(q, 0.16, 0.41, 0.86);
    a.tilt = -dir * 0.19 * trip;
    if (linked) {
      const delay = e.timing === "late",
        fast = e.timing === "quick";
      const absorb = delay ? 0.59 : fast ? 0.29 : 0.445,
        impact = delay ? 0.84 : fast ? 0.55 : 0.71;
      const loss = hit(absorb - 0.125, absorb + 0.045, impact - 0.05);
      b.shock = hit(absorb - 0.085, absorb + 0.035, impact - 0.08);
      b.kick = hit(absorb - 0.1, absorb + 0.06, impact + 0.02);
      b.flail = hit(absorb - 0.11, absorb + 0.04, impact - 0.01);
      b.lean = dir * 0.32 * loss;
      b.bend = 20 * loss;
      land(b, absorb, impact);
      b.x +=
        dir *
        (min(53, max(0, dir > 0 ? 1046 - v.x : v.x - 234)) *
          r(absorb - 0.03, impact - 0.03) -
          9 * hit(impact - 0.02, impact + 0.06, impact + 0.16));
      if (delay) {
        b.aim = "other";
        b.priorAim = "floor";
        b.look = r(0.24, 0.32);
        b.tilt = -dir * 0.23 * hit(0.18, 0.34, 0.52);
        b.feeling = r(0.47, 0.68);
      }
      a.tilt += dir * 0.21 * hit(0.62, 0.8, 0.98);
    }
    if (e.catchPending) {
      // Lead with the near wrist and check the fall on the other shoe.
      a.flail *= 0.72;
      a.tilt -= dir * 0.15 * r(0.49, 0.97);
    }
    if (caught) {
      // Intercept at the wrist, then let both elbows and knees yield.
      const take = hit(0.31, 0.54, 0.89);
      const near = mix(spacing, 311, r(0.01, 0.39));
      const mid = min(1028, max(233, (u.x + v.x) * 0.5));
      step(b, v, mid + dir * near * 0.5, r(0.01, 0.39));
      a.x = mix(a.x, mid - dir * near * 0.5, r(0.01, 0.39));
      const yieldStep = dir * 36 * hit(0.4, 0.61, 1);
      a.x += yieldStep;
      b.x += yieldStep;
      b.bend = 33 * take;
      b.lean = dir * 0.27 * take;
      a.lean = dir * ((0.27 + 0.17 * room) * trip - 0.05 * rock);
      a.flail *= 1 - r(0.21, 0.49);
      if (e.continuation) {
        const settle = r(0, 0.37);
        a.x = mix(u.x, a.x, settle);
        a.lean = mix(u.lean, a.lean, settle);
        a.spread = mix(u.spread, a.spread, settle);
        a.tilt = mix(u.tilt, a.tilt, settle);
        a.flail = mix(u.flail, a.flail, settle);
      }
      a.joining = b.joining = r(0.2, 0.44) * (1 - r(0.72, 0.98));
      b.spread = 25 * take;
      b.effort = take;
    }
  }
  if (m === "flinch") {
    const startle = hit(0.05, 0.33, 0.92);
    a.bend = 43 * startle;
    a.lean = -dir * 0.17 * startle;
    a.spread = 17 * startle;
    a.shock = hit(0.16, 0.38, 0.83);
    a.flail = 0.59 * startle;
  }
  if (m === "nurse") {
    // After pausing between stretches, change arms. Keep the same sore
    // elbow if the gesture continues on the next spoken line.
    if (u.back > 0.5) {
      if (u.stretch && u.gesture !== "nurse") a.sore = 1 - u.sore;
      a.stretch = true;
    }
    a.rub = r(0.03, 0.31) * (1 - r(0.79, 0.99));
    a.bend = 12 * a.rub;
    a.tilt = dir * 0.17 * a.rub;
    a.lean = dir * 0.12 * a.rub;
  }
  if (m === "limp") {
    const toward = e.path
      ? e.path === "toward"
      : abs(u.x - v.x) > 436 || v.gone || w.scene.partner === "solo";
    const dest = min(
      1090,
      max(
        190,
        u.x + dir * (toward ? min(179, max(0, abs(u.x - v.x) - 241)) : -176),
      ),
    );
    const limp = hit(0.17, 0.33, 0.59) + hit(0.63, 0.74, 0.96);
    step(a, u, dest, unit(p - 0.052 * limp));
    a.bend = 31 * limp;
    a.lean += dir * (0.27 * limp - 0.06 * hit(0.31, 0.45, 0.61));
    a.tilt = -dir * 0.16 * limp;
    a.rub = 0.83 * hit(0.01, 0.54, 0.99);
  }
  if (m === "spin") {
    // Pivot on the planted toe. Turn the shoulders and free leg through
    // depth. Open the arms to brake before dropping the raised foot.
    const coil = hit(0.02, 0.175, 0.32),
      settle = hit(0.72, 0.855, 0.99);
    const turns = e.repeats ?? 1;
    const drift =
      e.path === "toward"
        ? min(161, max(0, abs(u.x - v.x) - 280))
        : e.path === "away"
          ? -min(143, dir > 0 ? u.x - 267 : 1013 - u.x)
          : 0;
    a.turn = 2 * PI * (turns * r(0.16, 0.807) + 0.029 * hit(0.805, 0.878, 1));
    a.x += dir * drift * r(0.14, 0.82);
    a.bend = 28 * coil + 31 * settle;
    a.lean = dir * (0.16 * coil - 0.145 * settle + 0.11 * sin(a.turn));
    a.tilt =
      dir * (0.15 * hit(0.02, 0.21, 0.37) - 0.29 * hit(0.65, 0.81, 0.97));
    a.stamp = r(0.18, 0.36) * (1 - r(0.72, 0.84));
    a.arm = hit(0.05, 0.35, 0.977);
    a.x += dir * 26 * a.stamp;
  }
  if (m === "waitFive") {
    const beat = hit(0.09, 0.48, 0.94);
    a.bend = 43 * beat;
    a.lean = dir * 0.31 * beat;
    a.tilt = -dir * 0.2 * beat;
    a.reach = 0.96 * beat;
  }
  if (m === "offerHand") a.palm = r(0.05, 0.55);
  if (m === "floorFive") {
    // The player on the floor is the initiator. Meeting their palm
    // doesn't lift them, and the helper steps clear of their feet.
    const bend = hit(0.38, 0.65, 0.87);
    const mark = u.x + dir * 219;
    if (e.handPause === "take") {
      // Meet before the hand insert ends. Give the receiver's wrist
      // and knees the weight of the impact before the tentative grasp.
      const slap = hit(0.41, 0.49, 0.65);
      step(b, v, mark, r(0.01, 0.34));
      a.palm = u.palm || r(0.01, 0.22);
      b.bend += 59 * r(0.18, 0.44) + 15 * slap;
      b.lean += -dir * (0.35 * r(0.18, 0.44) + 0.06 * slap);
      b.joining = r(0.2, 0.43);
      b.curl = 0.23 * r(0.72, 1);
      b.spread = 19 * r(0.18, 0.47);
      a.tilt = dir * 0.14 * slap;
    } else {
      step(b, v, mark, r(0.015, 0.51));
      if (p > 0.69) step(b, { ...v, x: mark }, mark + dir * 112, r(0.69, 0.99));
      a.palm = (u.palm || r(0.03, 0.34)) * (1 - r(0.71, 0.946));
      b.bend += 62 * bend;
      b.lean += -dir * 0.36 * bend;
      b.joining = r(0.29, 0.61) * (1 - r(0.655, 0.885));
      b.spread = 19 * bend;
      a.tilt = dir * 0.12 * hit(0.54, 0.66, 0.93);
    }
  }
  if (e.handPause === "feel" || e.handPause === "release") {
    const release = e.handPause === "release";
    const hold = release ? 1 - r(0.43, 0.8) : 1;
    const almost = release ? 1 - r(0.36, 0.55) : r(0, 0.46);
    if (release) step(a, u, u.x - dir * 112, r(0.54, 0.96));
    a.gesture = "";
    a.arm = 0;
    a.joining = release ? 1 - r(0.51, 0.73) : 1;
    a.curl = release ? 0.84 * almost : mix(u.curl, 0.84, almost);
    a.bend = 59 * hold - 9 * almost;
    a.spread = 19 * hold;
    a.lean = dir * (0.35 * hold - 0.041 * almost);
    a.tilt = dir * (release ? 0.12 * (1 - r(0.47, 0.94)) : 0.12 * r(0, 0.84));
    b.palm = release ? 1 - r(0.58, 0.86) : 1;
  }
  if (m === "helpUp") {
    // The standing player moves to the other's feet. The grip leads the
    // rise. A backward step and bent knees give room for the load.
    const move = r(0.01, 0.335),
      brace = hit(0.09, 0.35, 0.79);
    const dest = v.x - dir * 221;
    step(a, u, dest, move);
    a.bend += 79 * brace + 24 * hit(0.58, 0.76, 1);
    a.lean += dir * (0.52 * brace - 0.34 * hit(0.43, 0.62, 0.9));
    a.spread = 26 * brace;
    a.joining = b.joining = r(0.17, 0.38) * (1 - r(0.82, 0.98));
    a.effort = hit(0.36, 0.57, 0.88);
    if (p > 0.4) step(a, { ...u, x: dest }, dest - dir * 118, r(0.4, 0.84));
    b.fall = v.fall * (1 - r(0.425, 0.808));
    b.tuck = v.tuck * (1 - r(0.19, 0.58));
    b.bend = 56 * hit(0.43, 0.73, 0.97);
    b.lean = -dir * 0.28 * hit(0.44, 0.73, 0.89);
    b.x = v.x - dir * 38 * r(0.48, 0.84);
    b.tilt = dir * 0.19 * hit(0.1, 0.35, 0.6);
  }
  if (m === "highFive") {
    const contact = r(0.23, 0.51) * (1 - r(0.57, 0.86));
    pair(a, b, 311, r(0.01, 0.37), (a.x + b.x) * 0.5);
    for (const who of sides) {
      const f = d[who],
        lag = who === side ? 0 : 0.064;
      f.reachUp = contact;
      f.bend +=
        24 * hit(0.02 + lag, 0.22 + lag, 0.46) +
        21 * hit(0.56, 0.71 + lag, 0.96);
      f.lean += f.dir * (0.052 * contact - 0.195 * hit(0.5, 0.67 + lag, 0.97));
      f.hop = hit(0.25 + lag, 0.485, 0.69) * (who === side ? 33 : 22);
    }
  }
  if (m === "stamp") {
    a.stamp = r(0.085, 0.345) * (1 - r(0.41, 0.57));
    a.bend = 21 * hit(0, 0.14, 0.31) + 37 * hit(0.48, 0.605, 0.94);
    a.lean =
      dir * (-0.148 * hit(0.01, 0.34, 0.58) + 0.19 * hit(0.45, 0.61, 0.86));
    a.shock = hit(0.54, 0.59, 0.74);
    b.shock = 0.44 * hit(0.6, 0.65, 0.81);
    a.flail = 0.46 * hit(0.08, 0.29, 0.74);
  }
  if (m === "dance") {
    pair(a, b, 396, r(0.01, 0.16), (a.x + b.x) * 0.5);
    for (const who of sides) {
      const f = d[who],
        q = unit((p - 0.145 - (who === side ? 0 : 0.038)) / 0.813);
      const wave = sin(q * PI * 4),
        swing = sin(q * PI * 2);
      const lift = unit((q - 0.68) / 0.207);
      f.hop = 4 * lift * (1 - lift) * 71;
      f.bend =
        16 * wave ** 2 +
        34 * pulse(q, 0.53, 0.65, 0.74) +
        44 * pulse(q, 0.855, 0.912, 0.993);
      f.flail = 0.74 * pulse(q, 0.595, 0.77, 0.97);
      f.x += f.dir * 35 * swing;
      f.lean += f.dir * 0.21 * wave;
      f.tilt -= f.dir * 0.196 * swing;
      f.stamp = pulse(q, 0, 0.14, 0.242) + pulse(q, 0.27, 0.41, 0.5);
      f.kick = 0.51 * f.stamp;
      f.gesture = m;
      f.arm = swing;
    }
  }
  if (m === "sideFall") {
    const sink = hit(0.08, 0.44, 0.61);
    a.bend = 49 * sink;
    a.lean = dir * (0.16 * hit(0.02, 0.31, 0.49) - 0.47 * hit(0.3, 0.48, 0.64));
    a.shock = hit(0.29, 0.49, 0.63);
    a.flail = hit(0.28, 0.44, 0.68);
    a.tuck = r(0.27, 0.61);
    land(a, 0.31, 0.68, 1);
    a.x -= dir * 42 * r(0.32, 0.62);
  }
  if (m === "slip" || m === "topple") {
    const load = hit(0, 0.23, 0.56);
    a.grip =
      m === "slip" ? u.grip : (1 - r(0.35, 0.46)) * (u.grip || r(0.02, 0.22));
    a.effort = load;
    land(a, 0.32, 0.615);
    // Lead with a toe under the loose edge before the heel goes up.
    if (m === "slip" && w.scene.rug) {
      const mark = rugEdge - dir * 119;
      if (
        abs(u.x - mark) > 30 &&
        abs(u.x - mark) < 110 &&
        abs(v.x - mark) > 235
      )
        step(a, u, mark, r(0.005, 0.255));
    }
    a.x -= dir * (49 * r(0.27, 0.59) - 8 * hit(0.61, 0.7, 0.84));
    a.lean = dir * 0.136 * load;
    a.bend = 27 * load;
    a.shock = hit(0.28, 0.33, 0.39);
    if (m === "slip") {
      a.kick = hit(0.03, 0.28, 0.52);
      a.flail = hit(0.2, 0.38, 0.59);
      a.tilt = -dir * 0.22 * hit(0.27, 0.43, 0.56);
    }
    if (m === "topple") {
      bag.y =
        floor -
        caseHeight -
        18 * hit(0.17, 0.32, 0.43) +
        4 * hit(0.43, 0.45, 0.49);
      bag.sticker = r(0.44, 0.7);
    }
  }
  if (m === "recover") {
    a.fall = u.fall * (1 - r(0.12, 0.81));
    a.push = hit(0.014, 0.27, 0.59);
    a.kick = 0.54 * hit(0.18, 0.43, 0.7);
    a.tuck = u.tuck * (1 - r(0.06, 0.47));
    a.bend = 62 * hit(0.3, 0.64, 1);
    a.lean = dir * 0.48 * hit(0.25, 0.65, 0.99);
    a.x = u.x + dir * min(48, max(0, abs(u.x - v.x) - 276)) * r(0.23, 0.8);
    if (
      w.scene.kit === "open" &&
      w.scene.partner !== "solo" &&
      !v.gone &&
      !v.fall
    ) {
      const yieldSpace = max(0, 296 - abs(u.x - v.x));
      step(b, v, v.x + dir * yieldSpace, r(0.02, 0.48));
    }
  }
  if (m === "peel") {
    bag.peel = r(0.13, 0.83);
    bag.sticker = 1 - r(0.32, 0.78);
    a.lean = dir * 0.29 * hit(0.17, 0.71, 0.99);
  }
  if (
    m === "collide" ||
    m === "greet" ||
    m === "hug" ||
    m === "touch" ||
    m === "part"
  ) {
    const hug = m === "hug",
      part = m === "part",
      crash = m === "collide";
    const approach = r(0.03, 0.5),
      bounce = r(0.55, 0.9);
    const distance = part
      ? 395
      : hug
        ? 211 - 91 * r(0.4, 0.69)
        : crash
          ? 216 + 124 * bounce
          : m === "greet"
            ? 272
            : 251;
    pair(a, b, distance, part ? r(0.25, 1) : approach);
    if (crash) {
      a.shock = hit(0.39, 0.55, 1);
      b.shock = hit(0.48, 0.63, 1);
      a.lean = -dir * 0.24 * a.shock;
      b.lean = dir * 0.36 * b.shock;
      a.bend = 41 * a.shock;
      b.bend = 54 * b.shock;
      a.x -= dir * 55 * hit(0.52, 0.69, 1);
      b.x -= dir * 84 * hit(0.52, 0.74, 1);
    } else if (hug || part) {
      a.embrace = part ? u.embrace * (1 - r(0.05, 0.56)) : r(0.23, 0.56);
      b.embrace = part ? v.embrace * (1 - r(0.08, 0.68)) : r(0.45, 0.75);
      a.bend = 17 * hit(0.45, 0.56, 0.88);
      b.bend = 11 * hit(0.49, 0.63, 0.91);
      if (!part) {
        a.step += 0.7 * r(0.43, 0.66);
        b.step += 0.58 * r(0.48, 0.72);
        // Let the first impact settle into a second, smaller squeeze.
        const weight = hit(0.51, 0.7, 0.92);
        a.bend += weight * 15;
        b.bend += weight * 9;
        a.lean += 0.09 * weight;
        b.lean += 0.07 * weight;
        b.tilt += dir * 0.12 * hit(0.54, 0.74, 1);
      }
    } else {
      a.reach = hit(0.1, 0.48, 0.94);
      b.reach = m === "touch" ? 0 : hit(0.21, 0.48, 0.89);
      b.bend = 11 * hit(0.46, 0.56, 0.98);
    }
  }
  if (
    m === "grip" ||
    m === "lift" ||
    m === "strain" ||
    m === "push" ||
    m === "pull" ||
    m === "carry" ||
    m === "unzip"
  ) {
    a.grip = u.grip || r(0.04, m === "grip" ? 0.68 : 0.28);
    const force = hit(0.18, 0.59, 0.95);
    a.lean =
      dir *
      (0.17 * hit(0.03, 0.29, 0.63) +
        (m === "push" ? 0.32 : m === "strain" ? -0.085 : 0.04) * force);
    a.bend =
      m === "carry" ? 5 * force : hit(0.02, 0.29, 0.69) * 39 + force * 14;
    a.effort = force * (m === "carry" ? 0.44 : 1);
    if (m === "lift") {
      bag.y -= 77 * r(0.34, 0.85) + 7 * hit(0.74, 0.87, 1);
    }
    if (m === "strain") a.x -= dir * 6 * force;
    if (["push", "pull", "carry"].includes(m)) {
      const dx = dir * (m === "push" ? 131 : m === "pull" ? -128 : -205);
      const move = r(0.12, 0.96);
      step(a, u, u.x + dx, move);
      bag.x += a.x - u.x;
      bag.angle = sin(a.step * PI) * 4 * a.motion;
      if (m === "carry") bag.y += 8 * a.motion * sin(a.step * PI);
    }
    if (m === "unzip") {
      bag.opened = r(0.23, 0.78);
      a.grip *= 1 - r(0.57, 0.81);
      a.shock = hit(0.56, 0.71, 1);
    }
  }
  if (m === "catch" || m === "lower" || m === "drop") {
    const stop = m === "lower" ? 0.72 : m === "drop" ? 0.45 : 0.51;
    const t = unit((p - 0.08) / (stop - 0.08));
    const caught = m === "catch";
    bag.y =
      mix(
        w.bag.y,
        floor - caseHeight - (caught ? 9 : 0),
        m === "lower" ? ease(t) : t * t,
      ) -
      (caught ? 50 * r(0.61, 0.96) : 6 * hit(stop, stop + 0.07, stop + 0.16));
    a.grip = caught
      ? u.grip * (1 - hit(0.12, 0.29, stop))
      : u.grip * (1 - r(stop + 0.04, 0.99));
    a.bend = hit(0.14, stop + 0.05, 0.97) * (caught ? 58 : 39);
    a.lean = dir * hit(0.14, stop + 0.08, 0.98) * 0.31;
  }
  if (m === "zip") {
    a.grip = hit(0.02, 0.31, 0.96);
    a.lean = dir * 0.23 * hit(0.08, 0.5, 0.96);
    a.bend = 27 * hit(0.14, 0.46, 0.96);
    bag.opened = 1 - r(0.25, 0.72);
  }
  if (m === "setDown") {
    // Same held load entering the machine bay. Stop at the brake, bend
    // with it, then walk back to the wheel with both hands free.
    const x = 952;
    step(a, u, x, r(0.01, 0.36));
    bag.x = a.x + 145;
    bag.y =
      mix(w.bag.y, floor - caseHeight, r(0.31, 0.58)) +
      5 * hit(0.09, 0.22, 0.31);
    a.bend = 41 * hit(0.29, 0.55, 0.72);
    a.lean = 0.25 * hit(0.29, 0.53, 0.75);
    a.grip = 1 - r(0.58, 0.72);
    a.dir = 1 - 2 * r(0.61, 0.77);
    if (p > 0.69) step(a, { ...u, x }, 688, r(0.69, 0.99));
  }
  if (m === "light") {
    const level = e.intensity ?? 1;
    d.glow =
      mix(w.glow, level, r(0.22, 0.46)) - 0.13 * level * hit(0.46, 0.53, 0.65);
    a.shock = 0.41 * hit(0.35, 0.49, 0.95);
  }
  if (m === "raise") d.high = r(0.15, 0.63) + 0.08 * hit(0.61, 0.7, 0.92);
  if (m === "rest") d.high = w.high * (1 - r(0.17, 0.81));
  if (m === "put" || m === "pick") {
    const put = m === "put";
    d.desk = 1;
    if (put && !w.desk) d.tableX = u.x + dir * 164;
    d.receiver = side === "hero" ? 0 : 1;
    const approach = d.tableX - dir * 152;
    if (abs(u.x - approach) > 32) {
      step(a, u, approach, r(0, put ? 0.36 : 0.29));
      if (!v.gone && w.scene.partner !== "solo" && abs(v.x - approach) < 304)
        step(b, v, approach + dir * 320, r(0, 0.26));
    }
    d.onTable = put ? r(0.24, 0.66) : 1 - r(0.38, 0.78);
    d.high = w.high * (1 - r(0.09, 0.4));
    a.lean = dir * 0.27 * hit(0.09, put ? 0.61 : 0.38, 0.96);
    a.bend = 26 * hit(0.1, put ? 0.56 : 0.4, 0.91);
  }
  if (m === "polish") d.shine = hit(0.01, 0.32, 0.94);

  if (m === "dim")
    d.glow = w.glow * (1 - r(0.28, 0.66) + 0.23 * hit(0.51, 0.61, 0.7));
  if (m === "pass" || m === "give" || m === "offer" || m === "throw") {
    const toss = m === "throw";
    const give = r(0.25, 0.75);
    if (m === "give") d.high = w.high * (1 - r(0.15, 0.53));
    if (m === "pass") {
      a.grip = 1 - r(0.6, 0.85);
      b.grip = r(0.17, 0.44);
      a.bend = 12 * hit(0.2, 0.57, 0.94);
      b.bend = 24 * hit(0.31, 0.66, 1);
      bag.y += 11 * hit(0.3, 0.67, 1);
    } else {
      if (!toss && abs(a.x - b.x) > 371)
        pair(a, b, 344, r(0, 0.36), (a.x + b.x) * 0.5);
      const fly = unit((p - 0.3) / 0.37);
      d.receiver = mix(w.receiver, side === "hero" ? 1 : 0, toss ? fly : give);
      d.parcelArc = toss
        ? 4 * fly * (1 - fly) * min(89, max(36, (abs(u.x - v.x) - 201) * 0.49))
        : 0;
      d.parcelRoll = toss ? dir * 360 * fly : dir * 8 * sin(PI * give);
      if (toss) {
        // Load the back leg, then take a short catching step under the arc.
        step(a, u, u.x - dir * 39, r(0.06, 0.27));
        step(b, v, v.x + dir * 57, r(0.47, 0.77));
        a.bend = 19 * hit(0, 0.22, 0.4);
      }
      a.lean =
        dir *
        (toss
          ? 0.28 * hit(0.18, 0.36, 0.73) - 0.19 * hit(0, 0.17, 0.33)
          : 0.18 * hit(0.09, 0.49, 0.92));
      b.lean =
        -dir *
        (toss ? -0.24 * hit(0.58, 0.72, 1) : 0.19 * hit(0.16, 0.52, 0.88));
      b.bend = 22 * hit(0.64, 0.75, 1);
    }
  }
  if (m === "squeeze") {
    d.press = hit(0.12, 0.46, 0.99) + 0.18 * hit(0.53, 0.67, 0.87);
    a.lean += dir * 0.14 * d.press;
    a.tilt = dir * 0.18 * d.press;
    a.bend += 11 * d.press;
  }
  if (m === "present") {
    // Extend without transferring. A held offer can end an exchange.
    if (w.scene.partner !== "solo" && !v.gone && v.fall && abs(u.x - v.x) > 366)
      step(a, u, v.x - dir * 357, r(0.01, 0.59));
    d.offerOut = r(0.06, 0.63);
    a.bend = 29 * d.offerOut;
    a.lean = dir * 0.23 * d.offerOut;
  } else if (w.offerOut) {
    const holding = ["speak", "look", "nod", "hesitate"].includes(m);
    d.offerOut = w.offerOut * (holding ? 1 : 1 - r(0.02, 0.32));
    const giver = w.receiver === 1 ? d.partner : d.hero;
    giver.bend += 29 * d.offerOut;
    giver.lean += giver.dir * 0.23 * d.offerOut;
  }
  if (m === "scramble") {
    // Loose package: tumble, two floor contacts, a slide, then
    // a scoop. The actor who lost it gets to it just ahead of the other.
    const landing = dir < 0 ? 1086 : 194,
      goal = landing + dir * 95;
    const chase = r(0.25, 0.76);
    step(a, u, goal, chase, true);
    if (w.scene.partner !== "solo" && !v.gone && !v.fall) {
      const mark = e.pursued ? goal + dir * 554 : goal + dir * 341;
      step(b, v, mark, r(0.315, 0.94), true);
    }
    const crouch = hit(0.62, 0.804, 1);
    a.bend += 102 * crouch;
    a.lean -= dir * 0.63 * crouch;
    a.tilt -= dir * 0.16 * crouch;
    a.shock = hit(0.045, 0.143, 0.289);
    b.shock = hit(0.105, 0.211, 0.36);
    const free = unit((p - 0.11) / 0.58),
      down = unit((p - 0.11) / 0.258);
    const bounce = (t: number) => 4 * t * (1 - t);
    const high =
      42 * bounce(unit((p - 0.368) / 0.15)) +
      12 * bounce(unit((p - 0.518) / 0.093));
    const rise = r(0.818, 0.99);
    const x = mix(u.x + dir * 99, landing, free * (2 - free));
    const y = mix(446, 574, down * down) - 57 * bounce(down) - high;
    d.dropped = r(0.08, 0.133) * (1 - r(0.748, 0.81));
    d.parcelRoll = -dir * 360 * r(0.11, 0.61);
    d.flight = [
      mix(x, a.x + dir * 99, rise),
      mix(y, 446, rise) - 37 * sin(rise * PI),
    ];
  } else {
    d.flight = null;
    d.dropped = 0;
    if (m !== "give" && m !== "throw") d.parcelRoll = 0;
  }
  if (m === "fumble") {
    d.parcelY = 91 * hit(0.14, 0.54, 0.94);
    a.bend = 45 * hit(0.16, 0.57, 0.95);
    a.lean = dir * 0.24 * hit(0.09, 0.54, 0.94);
  }
  if (m === "ring")
    d.bell =
      hit(0.27, 0.33, 0.43) + hit(0.48, 0.54, 0.64) + hit(0.69, 0.75, 0.86);
  if (m === "stall") {
    d.motor = 1 - r(0.36, 0.69) + 0.19 * hit(0.69, 0.73, 0.79);
    a.shock = hit(0.6, 0.71, 0.99);
    b.tilt = b.dir * 0.18 * hit(0.43, 0.67, 0.98);
  }
  if (m === "crank" || m === "jam" || m === "sugar" || m === "taste") {
    const dir = m === "sugar" ? -1 : 1;
    a.crank = u.crank || r(0, 0.21);
    d.churn +=
      m === "jam"
        ? 0.21 * sin(p * PI)
        : dir * PI * 2 * (m === "taste" ? 2 : 1) * r(0.21, 0.94);
    a.lean = -0.14 * hit(0, 0.22, 0.66) - 0.18 * hit(0.29, 0.63, 0.94);
    a.bend = 19 * hit(0.34, 0.6, 0.93);
    a.effort = m === "taste" ? 0 : hit(0.14, 0.51, 0.85);
    if (m === "sugar") {
      d.sugar = r(0.45, 0.8);
      a.crank *= 1 - r(0.37, 0.48);
      a.lean = 0.24 * hit(0.32, 0.52, 0.98);
      a.shock = hit(0.42, 0.6, 1);
    }
  }
  if (m === "spill" || m === "balance") {
    d.wind = hit(0, 0.34, 0.97);
    const tip = hit(0.19, 0.48, 0.84);
    const correct = m === "balance";
    const stepIn = hit(0.13, 0.4, 0.74),
      brace = hit(0.36, 0.61, 0.94);
    d.tilt = correct
      ? 13 * hit(0.14, 0.37, 0.65) -
        8 * hit(0.42, 0.59, 0.83) +
        2 * hit(0.7, 0.83, 0.98)
      : tip * 27 - 6 * hit(0.56, 0.78, 0.99);
    a.lean = correct
      ? 0.29 * stepIn - 0.32 * brace
      : 0.22 * tip - 0.23 * hit(0.51, 0.76, 1);
    a.spread = correct ? 53 * brace : 49 * tip;
    a.bend = correct ? 22 * stepIn + 40 * brace : 45 * tip;
    if (correct) {
      a.x += 27 * stepIn - 36 * brace;
      a.kick = 0.67 * hit(0.17, 0.34, 0.53);
      b.tilt = -0.15 * hit(0.25, 0.42, 0.87);
      b.bend = 14 * hit(0.32, 0.55, 0.85);
    }
    if (m === "spill") {
      d.spill = unit((p - 0.46) / 0.44);
      a.wet = r(0.77, 0.87);
      a.shock = hit(0.54, 0.84, 1);
    }
  }
  if (m === "tip") {
    d.coin = r(0.15, 0.73);
    a.lean = dir * 0.23 * hit(0.06, 0.42, 0.88);
    a.bend = 17 * hit(0.08, 0.52, 0.91);
    b.tilt = -dir * 0.22 * hit(0.62, 0.74, 0.99);
  }
  if (m === "serve") {
    d.served = r(0.37, 0.75);
    b.reach = hit(0.12, 0.43, 0.85);
    a.lean = -0.21 * hit(0.12, 0.5, 0.99);
  }
  if (m === "alarm") {
    d.alarm = r(0.14, 0.33);
    d.cap = 1 - r(0.15, 0.76);
    a.shock = hit(0.19, 0.37, 0.88);
  }
  if (m === "loseGrip" || m === "kickback" || m === "wind" || m === "dock") {
    const slip = m === "loseGrip",
      fail = slip || m === "kickback";
    a.rim = u.rim || r(0.025, 0.2);
    const push = hit(0.12, 0.46, 0.76);
    const recoil = hit(0.48, 0.62, 0.91);
    const cycle = (x: number) =>
      0.09 * r(x, x + 0.05) + 0.91 * r(x + 0.05, x + 0.19);
    const effort = (cycle(0.19) + cycle(0.42) + cycle(0.65)) / 3;
    d.travel += fail
      ? 0.16 * r(0.23, 0.48) - 0.215 * r(0.5, 0.96)
      : (m === "dock" ? 1 - w.travel : min(0.39, 0.88 - w.travel)) * effort;
    d.wheel = (d.travel - w.travel) * PI * 3.5 + w.wheel;
    a.bend =
      15 * push +
      (fail ? 47 * recoil : 12 * sin(effort * PI * 6) * hit(0.16, 0.37, 0.96));
    a.lean =
      dir *
      (0.07 * push -
        (fail
          ? 0.48 * recoil
          : 0.14 * sin(effort * PI * 6) * hit(0.2, 0.5, 0.9)));
    a.lean += dir * 0.035 * a.rim;
    a.spread = 22 * a.rim;
    a.effort =
      hit(0.12, 0.47, 0.75) + (fail ? 0 : 0.82 * hit(0.65, 0.76, 0.96));
    if (fail) {
      if (p >= 0.5) {
        d.recoilAt = (e.start + e.end) / 2;
        d.runback = slip ? 0 : r(0.5, 0.96);
      }
      a.rim *= 1 - r(0.49, 0.6);
      a.shock = recoil;
      a.x -= dir * (slip ? 35 : 95) * r(0.5, 0.69);
    }
    if (m === "dock") {
      a.rim *= 1 - r(0.83, 0.99);
      d.alarm *= 1 - r(0.8, 0.95);
    }
  }
  if (m === "hook" && winch) {
    const load = r(0.63, 0.77);
    a.rim *= 1 - r(0, 0.11);
    a.grip = r(0.12, 0.28) * (1 - r(0.77, 0.87));
    a.grip = unit(a.grip);
    a.bend = 46 * hit(0.03, 0.22, 0.44) + 29 * hit(0.56, 0.8, 0.98);
    a.lean = 0.21 * hit(0.08, 0.25, 0.5) - 0.23 * hit(0.47, 0.66, 0.91);
    a.effort = hit(0.18, 0.44, 0.85);
    const approach = r(0.015, 0.27),
      retreat = r(0.78, 1);
    step(a, u, 935, approach);
    if (retreat) step(a, { ...u, x: 935 }, 688, retreat);
    a.dir = mix(dir, 1, r(0, 0.14)) - 2 * r(0.87, 0.99);
    bag.x = mix(w.bag.x, 1038, r(0.35, 0.61));
    d.brake = load + 0.044 * hit(0.75, 0.79, 0.86);
    bag.y =
      mix(floor - caseHeight, 330, r(0.23, 0.47)) +
      31 * r(0.52, 0.63) +
      43 * d.brake;
    bag.angle =
      5 * hit(0.28, 0.49, 0.63) -
      4 * hit(0.65, 0.76, 0.86) +
      2 * hit(0.8, 0.9, 1);
  }
  // Synchronous reactions have their own arc while the lead keeps a
  // separate grip. These never teleport either body or change ownership.
  if (m === "tap") {
    a.gesture = "tap";
    a.arm = r(0.04, 0.18) * (1 - r(0.81, 0.96));
    a.push = knockBeats.reduce(
      (v, beat) => v + hit(beat - 0.073, beat, beat + 0.087),
      0,
    );
    a.lean += a.dir * 0.16 * a.arm;
    a.bend += 6 * a.push;
  }
  if (e.response === "knock") {
    b.gesture = "knock";
    b.arm = r(0.04, 0.18) * (1 - r(0.81, 0.96));
    b.push = knockBeats.reduce(
      (v, beat) => v + hit(beat - 0.073, beat, beat + 0.087),
      0,
    );
    b.lean += b.dir * 0.112 * b.arm;
    b.bend += 6 * b.push;
  } else if (e.response === "flinch") {
    b.shock += hit(0.31, 0.47, 0.79);
    b.lean -= b.dir * b.shock * 0.16;
    b.bend += b.shock * 24;
  } else if (e.response === "wave") {
    b.gesture = "wave";
    b.arm = hit(0.24, 0.52, 0.97);
  } else if (e.response === "nod") {
    b.tilt += b.dir * 0.28 * hit(0.39, 0.61, 0.88);
  }
  if (m === "arrive" || m === "leave") {
    const exit = m === "leave";
    d.door = exit ? 1 - r(0.52, 0.95) : r(0.13, 0.49);
    b.bend = 15 * (exit ? hit(0.26, 0.41, 0.56) : hit(0.43, 0.54, 0.74));
    step(b, v, exit ? 316 : 449, exit ? r(0.03, 0.48) : r(0.49, 0.96));
    b.back = exit ? hit(0.04, 0.37, 0.95) : 0;
  }
  // The fallen head extends past the hips by almost a torso. When
  // there's no room behind, the feet skid forward under the fall.
  const landed =
    m === "relayFall" ? b : ["slip", "sideFall"].includes(m) ? a : undefined;
  if (landed) {
    const root = landed.dir > 0 ? max(309, landed.x) : min(971, landed.x);
    landed.x = mix(landed.x, root, ramp(landed.fall, 0.14, 0.94));
  }
  // Turn toward a long stride before weight crosses the planted shoe.
  // A short retreat and a two-handed load keep the original orientation.
  if (
    ["walk", "run", "limp", "together", "exit", "enter", "scramble"].includes(m)
  ) {
    for (const person of sides) {
      const f = d[person];
      if (!f.steps || f.dir * f.stride >= 0 || abs(f.stride * f.steps) < 84)
        continue;
      const carrying =
        ["lantern", "bell", "parcel"].includes(w.scene.kit) &&
        !w.onTable &&
        (person === "hero" ? w.receiver < 0.5 : w.receiver > 0.5);
      if (f.grip || f.rim || f.crank || (carrying && m !== "scramble"))
        continue;
      const onward = person === side && e.continuation && w[person].turn < 0;
      const pivot = onward ? 1 : ramp(f.step / f.steps, 0.001, 0.138);
      const settle =
        person === side && (m === "exit" || (e.remainingSteps ?? 1) > 1)
          ? 0
          : ramp(f.step / f.steps, 0.862, 0.999);
      f.turn = -PI * (pivot - settle);
    }
  }
  return d;
}

export function joint(
  root: Point,
  tip: Point,
  length: number,
  bend: number,
): Point {
  const dx = tip[0] - root[0],
    dy = tip[1] - root[1],
    dist = max(1, Math.hypot(dx, dy));
  const off = bend * Math.sqrt(max(0, length * length - (dist * dist) / 4));
  return [
    (root[0] + tip[0]) / 2 - (dy / dist) * off,
    (root[1] + tip[1]) / 2 + (dx / dist) * off,
  ];
}
export function elbowBend(a: Dancer, i: number) {
  const fold = i === a.sore ? a.rub * (1 - a.fall) : 0;
  // Relax the elbows when at rest. A bent arm needs more clearance
  // for a deliberate gesture, a moving load or a raised hand.
  const load = unit(
    max(
      a.rim,
      a.grip,
      a.crank,
      a.joining,
      a.arm,
      a.motion,
      a.flail,
      a.embrace,
      a.reach,
      a.reachUp,
      a.palm,
      a.save,
      a.shock,
      a.accent,
      a.notice,
    ),
  );
  return (
    a.dir *
    cos(a.turn) *
    (mix(i ? 0.37 : 0.29, i ? 0.86 : 0.56, load) - 1.34 * fold)
  );
}
