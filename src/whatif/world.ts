import { ease, type Sample, type Tracks } from "../../shared/whatif.ts";
export type Point = number[];
type Marks = {
  ring: Point;
  raised: Point;
  hinge: Point;
  feet: Point[];
  case: {
    id: string;
    contours: Point[][];
    handle: Point[];
    grips: Point[];
    wheels: Point[];
    tag: Point;
    sticker: Point[];
  };
};
type Camera = { floor?: number; frames?: Point[][]; projection: Point[]; room: string; light: string };
export type Production = {
  tracks: Tracks;
  assets: { version: number; marks: Marks; cast: string[]; cameras: Record<string, Camera> };
};
export const mix = (a: Point, b: Point, p: number) => a.map((v, i) => v + (b[i] - v) * p);
export const add = (a: Point, b: Point) => a.map((v, i) => v + b[i]);
export function projector(matrix: Point[]) {
  return ([x, y, z]: Point) => {
    const [u, v, d] = matrix.map((row) => row[0] * x + row[1] * y + row[2] * z + row[3]);
    return [u / d, v / d, 1280 / d];
  };
}
export function layout({ marks, cameras }: Production["assets"], state: Sample, sister = false) {
  const { view, lift, frame } = state;
  const hall = view.place === "hall";
  const sign = sister ? -1 : 1;
  const acting = sister ? state.sister : state.acting;
  const t = state.t + (sister ? 0.36 : 0);
  const grab = sister ? state.sisterGrip : state.heroGrip;
  const camera = cameras[view.floorDetail ? "landing" : view.angle];
  const step = Math.max(0, Math.min(frame - view.frame, (camera.frames?.length ?? 1) - 1));
  const project = projector(camera.frames?.[step] ?? camera.projection);
  // Leave room for a moving panel. A cut to the closed door alone can
  // exclude a sliver of the crouching actor at the right edge.
  const framing = view.angle === "door" ? (view.doorDetail ? 1.28 : 1.12) : 1;
  const at = (point: Point) => {
    const [x, y] = project(add(point, [0, 0, camera.floor ?? 0]));
    return [x * framing, 720 + (y - 720) * framing];
  };
  const scale = (point: Point) =>
    Math.hypot(...at(add(point, [0, 0, 0.1])).map((x, i) => x - at(point)[i])) * 10;
  const origin = mix(
    marks.ring,
    hall ? [0.256 * state.side * (1 - state.together), -0.16, 0.274] : marks.raised,
    lift,
  );
  origin[2] += state.hover;
  const prop = (p: Point) => at(add(origin, p));
  const action = acting?.action;
  const age = frame - (acting?.frame ?? 0) - (sister ? 3 : 0);
  const relax = action === "relax" ? ease((age - 7) / 17) : 0;
  const surprise = action === "startle" ? Math.sin(Math.PI * ease(age / 16)) : 0;
  const effort = action === "strain" ? Math.sin(Math.PI * ease(age / 32)) : 0;
  const breath = Math.sin(t * 3.6) * 0.009 + effort * Math.sin(t * 39) * 0.013;
  const sink = state.impact * grab;
  const bend = (1 - lift) * grab;
  const hips = [0.774 - 0.097 * bend, 0.043, 0.535 - 0.109 * bend + breath * 0.35];
  const shoulders = [
    0.762 - 0.364 * bend + 0.124 * lift,
    0.048,
    0.902 - 0.113 * bend + 0.135 * lift + breath + 0.04 * surprise - 0.036 * relax,
  ];
  if (hall) {
    hips[0] = sign * (0.625 - 0.06 * bend);
    shoulders[0] = sign * (0.617 - 0.233 * bend - 0.113 * grab * (1 - sign * state.side) * lift);
    shoulders[2] -= sister ? 0.054 : 0;
  }
  hips[2] -= sink * 0.22;
  hips[0] += sign * (effort * 0.047 + surprise * 0.048 + Math.sin(Math.PI * grab) * 0.042);
  shoulders[2] -= sink * 0.132;
  shoulders[0] += sign * effort * 0.069;
  const head = add(shoulders, [-0.032 - 0.05 * bend, 0.01, 0.317 + 0.025 * surprise]);
  if (hall) head[0] = sign * (0.608 - 0.198 * bend - 0.052 * grab * (1 - sign * state.side) * lift);
  const plants = hall
    ? [
        [sign * 0.455, 0.062, 0],
        [sign * 0.827, 0.03, 0],
      ]
    : marks.feet;
  const feet = plants.map(at);
  const grips = marks.case.grips.map(prop);
  const wrists = grips.map((g, i) => {
    const pointing = action === "point" && !i;
    const rest = at([
      shoulders[0] + sign * (i ? 1 : -1) * (pointing ? 0.485 : 0.264 + 0.122 * surprise),
      0,
      pointing ? 0.835 : 0.525 + 0.243 * surprise + breath,
    ]);
    return mix(rest, hall ? grips[sister ? 0 : 1] : g, hall && i ? 0 : grab);
  });
  const hands = wrists.map((w, i) => ({
    amount: hall && i ? 0 : grab,
    wrist: w,
    grip: hall ? grips[sister ? 0 : 1] : grips[i],
    s: scale(mix(shoulders, origin, grab)),
    shoulder: at(add(shoulders, [sign * (i ? 0.103 : -0.135), i ? -0.08 : 0.04, 0])),
  }));
  const face = at(head),
    unit = scale(head);
  // The eyes find their target before the head turns. The other actor listens
  // for three frames before reacting, even when a worker seeks into a close-up.
  const aim = (e: typeof acting) => {
    switch (e?.target) {
      case "hero":
      case "sister":
        return [0.94, -0.1];
      case "fridge":
        return [1, -0.25];
      case "floor":
        return [0.59, 0.85];
      case "case":
        return [0.55 + 0.18 * bend, hall ? 1 : 0.62 + grab * 0.21];
      case "viewer":
        return [-0.22, 0];
      default:
        return [0.46, 0];
    }
  };
  const [fromTurn, fromGaze] = aim(sister ? state.previousSister : state.previousHero);
  const [toTurn, toGaze] = aim(acting);
  const easeUp = action === "relax" && !hall;
  const turn = fromTurn + (toTurn - fromTurn) * ease((age - 3) / (easeUp ? 16 : 8));
  const gaze = fromGaze + (toGaze - fromGaze) * ease(age / (easeUp ? 10 : 4));
  const roll = [surprise * 10, -effort * 8 - sink * 7];
  return {
    framing,
    effort,
    sister,
    plants,
    acting,
    t,
    step,
    origin,
    at,
    prop,
    scale,
    unit,
    face,
    feet,
    hands,
    hips: at(hips),
    shoulders: at(shoulders),
    relax,
    bend,
    turn,
    gaze,
    roll,
  };
}
export type Layout = ReturnType<typeof layout>;
