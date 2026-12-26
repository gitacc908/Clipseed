import {
  cameraName,
  type Score,
  type Cut,
} from "../../../shared/whatif-ensemble.ts";
import { floor, max, min, ramp, type Point } from "./blocking.ts";
import { performanceAt, actor, prop, letterPoint } from "./sampler.ts";

// Match the Blender camera basis, using horizontal sensor fit (36 mm).
// A point at depth zero lies on the action plane. Positive depth goes upstage.
export function projector(name: string) {
  const rail = (Number(name.slice(4)) - 16) * 0.058;
  const drop = Number(name.slice(5)) / 32;
  const [x, y, z, tx, tz, lens] = name.startsWith("crane")
    ? [
        -0.81 + 1.68 * drop,
        -4.95 + 1.11 * drop,
        1.67 - 1.47 * drop,
        0,
        0.81 + 0.014 * drop,
        39,
      ]
    : name.startsWith("rail")
      ? [rail, -4.29, 0.84, rail * 0.46, 0.808, 40]
      : name === "1"
        ? [1.85, -4.59, 0.493, 0, 0.836, 45]
        : name === "2"
          ? [-1.54, -4.67, 1.734, 0, 0.836, 45]
          : name === "left" || name === "right"
            ? [name === "left" ? -2.98 : 2.98, -3.56, 1.46, 0, 0.95, 42]
            : name === "high"
              ? [0, -3.4, 4.54, 0, 0.58, 44]
              : [0, -5.28, 1.278, 0, 0.836, 48];
  const d = Math.hypot(tx - x, y),
    len = Math.hypot(d, tz - z);
  const fx = (tx - x) / d,
    fy = -y / d,
    up = (tz - z) / len,
    focal = (1280 * lens) / 36;
  return (point: Point, depth = 0): Point => {
    const dx = (point[0] - 640) / 320 - x,
      dy = depth - y,
      dz = (floor - point[1]) / 320 - z;
    const ahead = dx * fx + dy * fy;
    const scale = focal / ((ahead * d) / len + dz * up);
    return [
      640 + scale * (dx * fy - dy * fx),
      360 - scale * ((dz * d) / len - ahead * up),
    ];
  };
}
// Plan the end stop before playing the move. A performer who lands near
// a wall needs a wider landing shot. Recomputing a clamp on every frame
// could reverse the camera halfway through a fall.
const endStop = new WeakMap<Cut, number>();
function travelLimit(score: Score, view: Cut) {
  const cached = endStop.get(view);
  if (cached != null) return cached;
  const { start, end } = view.crane!;
  let extent = 0;
  for (const frame of [start, Math.round((start + end) / 2), end]) {
    const s = performanceAt(score, frame);
    for (const side of ["hero", "partner"] as const) {
      if (
        s.w[side].gone ||
        (side === "partner" && s.w.scene.partner === "solo")
      )
        continue;
      const h = actor(s, side);
      extent = max(extent, Math.abs(h.head[0] - 640) + 147 * h.scale);
    }
  }
  let limit = 32;
  while (limit > 0) {
    const project = projector("crane" + limit);
    const width = project([641, floor])[0] - project([640, floor])[0];
    if (extent * width <= 621) break;
    limit--;
  }
  endStop.set(view, limit);
  return limit;
}
const anchorCache = new WeakMap<Cut, { hero: Point; partner: Point }>();
function marks(score: Score, view: Cut) {
  let saved = anchorCache.get(view);
  if (!saved) {
    const pose = performanceAt(score, view.holdFrom ?? view.frame);
    saved = {
      hero: actor(pose, "hero").head,
      partner: actor(pose, "partner").head,
    };
    anchorCache.set(view, saved);
  }
  return saved;
}
// Let a head shift inside a held frame. A camera that follows every blink
// or breath makes the whole room wobble around a stationary face.
function stay(target: Point, mark: Point, limit: number): Point {
  const hold = (a: number, b: number) => max(a - limit, min(a + limit, b));
  return [hold(target[0], mark[0]), hold(target[1], mark[1])];
}
// Decide once per continuous view. Switching a single to a two-shot
// halfway through a gesture would make another actor pop into frame.
const singleCache = new WeakMap<Cut, boolean>();
function closeSingle(score: Score, cut: Cut, kit: string) {
  if (
    !["face", "listener"].includes(cut.angle) ||
    !["parcel", "lantern", "bell"].includes(kit)
  )
    return false;
  const cached = singleCache.get(cut);
  if (cached != null) return cached;
  const begin = cut.holdFrom ?? cut.frame;
  const end =
    score.views.find((v) => v.frame > begin && v.holdFrom == null)?.frame ??
    score.length;
  const single = score.events.every(
    (e) =>
      e.end <= begin ||
      e.start >= end ||
      [
        "speak",
        "look",
        "nod",
        "hesitate",
        "laugh",
        "tremble",
        "squeeze",
        "wave",
        "flinch",
        "point",
      ].includes(e.action),
  );
  singleCache.set(cut, single);
  return single;
}
export function framing(score: Score, frame: number) {
  const s = performanceAt(score, frame),
    { w, view } = s,
    angle = view.angle;
  const info = score.events.find((x) => x.id === view.event)!;
  const lead = actor(s, info.subject);
  const listener = actor(s, info.subject === "hero" ? "partner" : "hero");
  // Tie the rail to actual translation, including pauses and consecutive
  // tracking shots. The stage moves continuously between baked viewpoints.
  const location =
    w.scene.partner === "solo" || w.partner.gone
      ? w.hero.x
      : (w.hero.x + w.partner.x) / 2;
  const design = w.scene.design;
  const travel = view.travel;
  const progress = travel ? ramp(frame, travel.start, travel.end) : 0;
  const slide = travel?.move === "slide" && !design?.backdrop;
  const rail = max(
    0,
    min(
      32,
      16 +
        (location - 640) / 18 +
        (slide ? (progress - 0.5) * 22 * travel.direction : 0),
    ),
  );
  const index = Math.floor(rail);
  const clean = closeSingle(score, view, w.scene.kit);
  const focus = angle === "listener" && !listener.a.gone ? listener : lead;
  const { crane } = view;
  const height = crane
    ? (travelLimit(score, view) *
        (crane.from +
          (crane.to - crane.from) * ramp(frame, crane.start, crane.end))) /
      32
    : 0;
  // Sample whole exposures during a fast move. Blending far-apart
  // views gives vertical edges two outlines for several frames.
  const name = design?.backdrop
    ? "0"
    : slide
      ? "rail" + index
      : crane
        ? "crane" + Math.round(height)
        : cameraName(
            clean ? "pov" : angle,
            view.place,
            index,
            (clean ? focus.side : info.subject) === "hero" ? 1 : -1,
          );
  const track = name.startsWith("rail");
  const project = projector(track ? "rail" + rail : name);
  const cast = (w.scene.partner === "solo" ? [lead] : [listener, lead]).filter(
    (a) => a.role !== "solo",
  );
  let point: Point = [640, 365],
    zoom = 1;
  const load = prop(s);
  const resting = marks(score, view);
  const eyeline = stay(focus.head, resting[focus.side], 39);
  const machine = w.scene.kit === "winch";
  // For a clean single in an open set, the reverse angle looks past
  // the interlocutor. Keep both when they share anything physical.
  const solo =
    ["face", "listener"].includes(angle) &&
    (w.scene.kit === "open" || clean) &&
    !cast.some((a) => a.a.embrace || a.a.joining || a.a.reach || a.a.reachUp) &&
    !w.sharing;
  const actors = cast.filter(
    (h) =>
      !h.a.gone &&
      (solo
        ? h.side === focus.side
        : !((angle === "pov" || angle === "shoulder") && h.side !== lead.side)),
  );
  // On a reverse single the speaker's parcel or lantern is on the
  // camera side of the lens. Keep its light, with the object off camera.
  const loadInFrame =
    !["parcel", "lantern", "bell"].includes(w.scene.kit) ||
    w.onTable > 0 ||
    !!w.flight ||
    w.receiver % 1 !== 0 ||
    actors.some((h) => h.side === (w.receiver === 1 ? "partner" : "hero"));
  switch (angle) {
    case "two": {
      const x2 = listener.a.gone ? lead.head[0] : listener.head[0];
      const y2 = listener.a.gone ? lead.head[1] : listener.head[1];
      const center: Point = [
        (lead.head[0] + x2) / 2,
        (lead.head[1] + y2) / 2 + 77,
      ];
      const opening: Point = [
        (resting.hero[0] + resting.partner[0]) / 2,
        (resting.hero[1] + resting.partner[1]) / 2 + 77,
      ];
      point = listener.a.gone ? center : stay(center, opening, 64);
      zoom = min(1.49, 1080 / (Math.abs(lead.head[0] - x2) + 249));
      break;
    }
    case "low":
      point = [640, 407];
      zoom = crane ? 1 : 1.07;
      break;
    case "shoulder":
    case "pov":
      point = [
        eyeline[0] + lead.dir * (angle === "pov" ? 18 : 109),
        eyeline[1] + 34,
      ];
      zoom = angle === "pov" ? 2.13 : 1.93;
      break;
    case "face":
    case "listener":
      point = [eyeline[0] + focus.dir * 48, eyeline[1] + 9];
      zoom = 2.25;
      break;
    case "letter":
      point = letterPoint(s);
      zoom = 2.47;
      break;
    case "feet": {
      const shoe =
        view.detail === listener.side && !listener.a.gone ? listener : lead;
      const [a, b] = shoe.feet;
      point = [(a.point[0] + b.point[0]) * 0.5, floor - 67];
      zoom = 2.68;
      break;
    }
    case "hands": {
      const [x, y] = ["offer", "pass", "give"].includes(info.action)
        ? load
        : lead.hands[1].point;
      if (
        [
          "steady",
          "floorFive",
          "highFive",
          "helpUp",
          "touch",
          "greet",
        ].includes(info.action)
      ) {
        const held = performanceAt(score, info.frame);
        point = actor(held, info.subject).hands[1].point;
      } else point = [x, y];
      zoom = 2.46;
      break;
    }
    case "gap":
      point = [w.bag.x, 467];
      zoom = 1.96;
      break;
    case "prop":
      point = machine
        ? [902, 421]
        : w.scene.kit === "case"
          ? [load[0], load[1] + 74]
          : load;
      zoom = design?.object ? 3.55 : 2.05;
      break;
    case "cable":
    case "coast":
      break;
  }
  // Zoom about the subject only in dialogue. Leave the entire approach
  // and landing in wide shots. Final headroom is still enforced below.
  if (
    travel &&
    ["push", "pull"].includes(travel.move) &&
    [
      "face",
      "listener",
      "pov",
      "shoulder",
      "two",
      "hands",
      "prop",
      "letter",
    ].includes(angle)
  ) {
    const amount = travel.move === "push" ? progress : 1 - progress;
    zoom *= 0.91 + 0.17 * amount;
  }
  if (
    travel &&
    ["push", "pull"].includes(travel.move) &&
    angle === "wide" &&
    ["look", "nod", "speak", "hesitate"].includes(info.action)
  ) {
    zoom = 1 + 0.068 * (travel.move === "push" ? progress : 1 - progress);
  }
  // Compose against the same coordinates the actors and props use.
  const [baseX, baseY] = project([640, floor]),
    [nextX] = project([641, floor]),
    [, topY] = project([640, 215]);
  const sx = nextX - baseX,
    sy = (baseY - topY) / 405;
  const flip = (x: number) => (angle === "house" ? 1280 - x : x);
  const stage = ([x, y]: Point): Point => [
    flip(baseX + (x - 640) * sx),
    baseY + (y - floor) * sy,
  ];
  const [x, y] = stage(point);
  const headScale = Math.sqrt(sy / sx);
  const heads = actors.map((h) => {
    const [x, y] = stage(h.head),
      k = h.scale * sx * headScale;
    const hair =
      h.role === "bram" && s.w.cap > 0.98
        ? 193
        : h.role === "friend"
          ? 172
          : ["mom", "sister", "gran"].includes(h.role)
            ? 161
            : 147;
    return {
      side: h.side,
      left: x - 138 * k,
      right: x + 138 * k,
      top: y - hair * k,
      bottom: y + 135 * k,
    };
  });
  // Both faces must fit even if one actor is on the floor. Move the
  // frame only when needed. The original marks otherwise stay locked.
  if (angle === "two" && heads.length) {
    zoom = max(
      1,
      min(
        zoom,
        678 /
          (max(...heads.map((h) => h.bottom)) -
            min(...heads.map((h) => h.top))),
        1238 /
          (max(...heads.map((h) => h.right)) -
            min(...heads.map((h) => h.left))),
      ),
    );
  }
  let dx = max(1280 * (1 - zoom), min(0, 640 - x * zoom)),
    dy = max(720 * (1 - zoom), min(0, 360 - y * zoom));
  const protect =
    angle === "two"
      ? heads
      : angle === "low" || angle === "track" || angle === "wide"
        ? heads
        : ["face", "listener", "pov", "shoulder"].includes(angle)
          ? heads.filter((h) => h.side === focus.side)
          : [];
  for (const h of protect) {
    dx = min(1260 - h.right * zoom, max(20 - h.left * zoom, dx));
    dy = min(701 - h.bottom * zoom, max(19 - h.top * zoom, dy));
  }
  dx = max(1280 * (1 - zoom), min(0, dx));
  dy = max(720 * (1 - zoom), min(0, dy));
  const screen = (p: Point, depth = 0): Point => {
    const [x, y] = depth ? project(p, depth) : stage(p);
    return [x * zoom + dx, y * zoom + dy];
  };
  // Tangent plane at each root keeps faces round even on oblique lenses.
  const plane = (cx: number, depth = 0) => {
    const [x, y] = project([cx, floor], depth),
      [x2] = project([cx + 1, floor], depth),
      [, top] = project([cx, 215], depth);
    const sy = (y - top) / 405,
      sx = x2 - x;
    return (
      (angle === "house" ? "translate(1280 0) scale(-1 1) " : "") +
      "matrix(" +
      [sx, 0, 0, sy, x - cx * sx, y - floor * sy].join(" ") +
      ")"
    );
  };
  // The foreground actor is one body length nearer to an over-the-shoulder
  // camera. Frame the reverse of the listener independently of both eye lines.
  const over = angle === "shoulder" && !listener.a.gone;
  const near = over
    ? {
        x: lead.dir > 0 ? 1212 : 68,
        y: 318 + (listener.head[1] - lead.head[1]) * 0.91,
        scale: 2.67,
      }
    : undefined;
  const blend =
    track && index < 32
      ? {
          weight: rail - index,
          root: "v2/cliff/" + view.place + "rail" + (index + 1),
        }
      : undefined;
  const root =
    "v2/cliff/" +
    (angle === "ceiling" || angle === "house"
      ? angle + "0"
      : angle === "vista"
        ? "vista0"
        : angle === "cable"
          ? "line0"
          : angle === "coast"
            ? "coast0"
            : view.place + name);
  const dark = max(w.blackout, w.scene.weather === "night" ? 0.97 : 0);
  const cabinDepth =
    w.scene.kit !== "doors"
      ? 0
      : s.e.action === "arrive"
        ? 1 - ramp(s.p, 0.48, 0.95)
        : s.e.action === "leave"
          ? ramp(s.p, 0.04, 0.47)
          : 1 - w.door;
  return {
    s,
    actors,
    heads,
    cast,
    lead,
    listener,
    name,
    cabinDepth,
    loadInFrame,
    near,
    blend,
    headScale,
    zoom,
    dx,
    dy,
    project,
    screen,
    plane,
    angle,
    dark,
    plate: design?.backdrop ? design.backdrop + ".webp" : root + ".webp",
    moon: design?.backdrop ? design.backdrop + ".webp" : root + "-night.webp",
  };
}
export type Frame = ReturnType<typeof framing>;

// A rehearsal may use only one room in a long board. Stage just the
// exposures it can show, including crossfades and emergency lighting.
export function rehearsalPlates(
  score: Score,
  spans: { start: number; end: number }[],
) {
  const names = new Set<string>();
  for (const { start, end } of spans) {
    for (let frame = start; frame < end; frame++) {
      const v = framing(score, frame);
      names.add(v.plate);
      if (v.dark > 0) names.add(v.moon);
      if (v.blend) {
        names.add(v.blend.root + ".webp");
        if (v.dark > 0) names.add(v.blend.root + "-night.webp");
      }
      if (v.angle === "coast") {
        names.add("v2/cliff/coastlit.webp");
        if (v.dark > 0) names.add("v2/cliff/coastlit-night.webp");
      }
    }
  }
  return names;
}
