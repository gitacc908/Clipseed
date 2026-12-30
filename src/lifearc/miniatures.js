// Large working miniatures have a second life as locations. The plinth
// can sit below ground level, and a close camera can ride the mechanism.
import { B, C, G, V, mat, tau } from "../toontales/engine.js";

export function baseLevel(spec) {
  if (!/\b(?:miniature|diorama|plinth|display base|model village)\b/i.test(spec.model)) return;
  const supports = spec.parts.filter((p) => !p.joint && !p.motion &&
    (p.shape === "cylinder" && p.size[0] > p.size[1] * 1.9 ||
     p.shape === "box" && Math.min(p.size[0], p.size[2]) > p.size[1] * 3));
  const extent = (p) => p.shape === "box" ? Math.min(p.size[0], p.size[2]) : 2 * p.size[0];
  const width = Math.max(...supports.map(extent));
  if (width > 0) return Math.max(...supports.filter((p) => extent(p) >= .86 * width).map((p) => p.at[1] + p.size[1] / 2));
}

// A revolving railway with separate change keys must carry a detached
// axle or carriage around with the others until the moment of a break.
// Infer a shared axle frame only for wheel-bearing parts on the same
// circular route. Other joints (signals, scenery, breaks in the ground)
// keep their independent pivots.
export function railRig(spec) {
  if (!/\b(?:train|locomotive|railway|railroad|railcars?)\b/i.test(spec.model)) return;
  const entries = Object.entries(spec.joints ?? {});
  const wheels = spec.parts.filter((p) => p.shape === "ring" && p.joint && p.motion === "spin");
  const track = entries.find(([id, j]) => j.channel === "work" && Math.abs(j.turn?.[1] ?? 0) > 45 &&
    wheels.filter((p) => p.joint === id).length >= 2);
  if (!track) return;
  const [drive, { origin, turn }] = track;
  const radius = (p) => Math.hypot(p.at[0] - origin[0], p.at[2] - origin[2]);
  const reference = wheels.filter((p) => p.joint === drive);
  const orbit = reference.reduce((n, p) => n + radius(p), 0) / reference.length;
  const coupled = entries.filter(([id, j]) => j.channel === "change" && spec.parts.some((p) =>
    p.joint === id && p.shape === "ring" && Math.abs(orbit - radius(p)) < orbit * .17));
  const distance = Math.abs(turn[1]) * Math.PI / 180 * orbit;
  const axle = reference[0].size[0];
  const cars = spec.parts.filter((p) => p.joint === drive && p.shape === "box" &&
    p.size[1] > axle && p.size[2] > axle && p.size[0] > axle * 1.5 && !p.motion);
  if (!cars.length) return;
  return { drive, wheels: reference, coupled: new Set(coupled.map(([id]) => id)), angle: turn[1], cars,
    axle, orbit, wheelTurns: distance / Math.max(.001, axle * tau) };
}

export function finishCarriage(parent, part) {
  const [width, height, depth] = part.size;
  const trim = mat(0x67402a, { r: .58 });
  const roof = mat(0x39455a, { m: .28 });
  const glass = mat(0x25425b, { r: .25, m: .26 });
  const gold = mat(0xf9c462, { m: .4, r: .42 });
  const g = G(parent);
  g.scale.set(width, height, depth);
  B(g, roof, 0, .51, 0, 1.034, .098, 1.098, .034);
  B(g, trim, 0, -.48, 0, 1.05, .147, .98, .035);
  const count = Math.min(8, Math.max(1, Math.floor(width / height * 2.37)));
  for (const d of [-1, 1]) {
    B(g, gold, 0, -.121, .503 * d, .97, .033, .018, 0);
    for (let i = 0; i < count; i++) {
      const x = ((i + .5) / count - .5) * .91;
      B(g, trim, x, .174, d * .495, .813 / count, .409, .069, .02);
      B(g, glass, x, .177, d * .53, .687 / count, .33, .012, 0);
      B(g, gold, x, .294, d * .54, .657 / count, .036, .01, 0);
    }
  }
  const vent = C(g, roof, .32, .617, 0, .069 * height / width, .16);
  vent.scale.z = .069 * height / depth;
}

// Closest sensible target on a chassis during a change. Use the first
// full-size moving part, so trim and wheels do not drag the camera down.
export function followModel(rail, transforms, world) {
  const carriage = rail.cars[Math.floor(rail.cars.length / 2)];
  const feature = [...transforms].find(([p]) => rail.coupled.has(p.joint) && ["bar", "box", "cylinder"].includes(p.shape));
  const moving = transforms.get(carriage);
  const broken = feature?.[1];
  return (detail) => {
    const p = detail && broken ? broken : moving;
    const center = p.getWorldPosition(V());
    if (detail && broken) {
      const ground = world.getWorldPosition(V());
      center.y = Math.max(center.y, ground.y);
    }
    return center;
  };
}
