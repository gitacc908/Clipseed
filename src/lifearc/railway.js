// Movement specific to a revolving miniature. The commissioned model
// supplies the wheel centres, crack branches, surface and stroke colours.
import { G, O, V, cl, mat, sin, cos, S, mix, C, span } from "../toontales/engine.js";

export function brakeTimes(shots) {
  const times = new Map();
  for (const s of shots) {
    if (!/\b(brak(?:e|es|ing)|screech(?:es|ing)?|wheels lock|shudders? to a halt|skids?|emergency stop)\b/i.test(s.story)) continue;
    const stops = new Map();
    for (const key of s.effects ?? []) {
      if (key.work === undefined || key.duration <= 0) continue;
      const t = s.at[key.on] + .61 * key.duration;
      if (Number.isFinite(t)) stops.set(key.what, Math.max(t, stops.get(key.what) ?? 0));
    }
    for (const [id, t] of stops) {
      if (!times.has(id)) times.set(id, []);
      times.get(id).push(t);
    }
  }
  return (id, t) => {
    const at = times.get(id)?.findLast((q) => q <= t);
    if (at !== undefined && t - at < 1.2) return t - at;
  };
}

export function brakeRig(train, wheels, bodies) {
  const spray = [];
  for (const [i, wheel] of wheels.entries()) {
    const [x, y, z] = wheel.at, axle = wheel.size[0], normal = Math.atan2(x, z);
    const pivot = G(train, x + .16 * axle * sin(normal), y - axle, z + .16 * axle * cos(normal));
    pivot.rotation.y = normal;
    for (let j = 0; j < 9; ++j) {
      const heat = mat(j % 3 ? 0xff7e16 : 0xffdd69, { glow: 2.7, smooth: true });
      const spark = O(pivot, heat, 0, 0, 0, .001);
      spark.userData.effectRadius = 1;
      const angle = i * 3.2 + j * 7.92;
      const launch = .41 * j / 9 + .021 * i;
      const vx = -(3.3 + 1.31 * cos(2 * angle)), vy = 3.95 + 1.42 * cos(angle);
      const vz = 1.27 + .86 * sin(angle);
      const g = 8.8;
      spray.push((stop) => {
        const dt = stop - launch;
        const h = dt * (vy - g * dt);
        const live = dt > 0 && h > -.054;
        spark.userData.off = !live;
        spark.visible = live;
        if (!live) return;
        spark.position.set(vx * dt * axle * 2.1, h * axle * 2.1, vz * dt * axle * 2.1);
        spark.rotation.z = Math.atan2(vy - g * dt * 2, vx);
        const r = axle * (.032 + .022 * S(0, .04, dt)) * S(.57, .26, dt);
        spark.scale.set(6.2 * r, r, r);
      });
    }
  }
  return (stop) => {
    for (const pose of spray) pose(stop);
    // The front carriage pitches first. Each body settles over its own
    // axles, so the wheel contact remains on the track throughout.
    for (const [i, car] of bodies.entries()) {
      const dt = stop - (bodies.length - i - 1) * .078;
      car.rotation.z = dt > 0 ? -.126 * sin(14.5 * dt) * Math.exp(-4 * dt) * S(1.2, .94, stop) : 0;
    }
  };
}

export function faultPath(p, ground, seed) {
  const a = V(...p.at), b = V(...p.end);
  const step = V(a.z - b.z, 0, b.x - a.x).multiplyScalar(.073);
  const nodes = [];
  for (let i = 0; i <= 11; ++i) {
    const u = i / 11;
    const pt = a.clone().lerp(b, u);
    pt.y = ground + .003;
    pt.addScaledVector(step, sin(seed + 2.3 * i) * sin(Math.PI * u));
    nodes.push(pt);
  }
  return nodes;
}

// A crack belongs to the ground, even when the perspective follows
// the train. Grow the artist's branch lines from the impact outwards.
export function fractureRig(deck, spec, ground, transforms) {
  const cracks = spec.parts.filter((p) => p.shape === "bar" && p.joint &&
    /crack|fracture|branch|fissure|split/i.test(p.joint) && spec.joints[p.joint].channel === "change" &&
    Math.abs(p.at[1] - ground) < .086 && Math.abs(p.end[1] - ground) < .086);
  if (!cracks.length) return;
  const segments = [], center = V();
  let limit = 0;
  for (const [n, part] of cracks.entries()) {
    const [from, to] = spec.joints[part.joint].window ?? [0, 1];
    limit = Math.max(limit, to);
    transforms.get(part).visible = false;
    const nodes = faultPath(part, ground, 3 * n);
    center.add(nodes[0]);
    const stone = mat(part.color, { r: .97, smooth: true });
    for (let j = 1; j < nodes.length; j++) {
      const cut = C(deck, stone, 0, 0, 0, .001, .001);
      const a = nodes[j - 1], b = nodes[j];
      const shard = j % 3 === 2 ? C(deck, stone, 0, 0, 0, .001, .001) : null;
      const edge = V(.031 * cos(n + j), .001, -.063 * sin(j)).add(a);
      const radius = cl(part.size[0] * .53, .004, .022);
      segments.push((change) => {
        const progress = cl((change - from) / Math.max(.001, to - from)) * (nodes.length - 1) - j + 1;
        cut.visible = progress > 0;
        if (shard) shard.visible = progress > .19;
        if (cut.visible) span(cut, a, a.clone().lerp(b, cl(progress)), radius * mix(.22, 1, cl(progress / 2)));
        if (shard?.visible) span(shard, a, a.clone().lerp(edge, cl((progress - .19) / 3)), .36 * radius);
      });
    }
  }
  center.multiplyScalar(1 / cracks.length);
  return { until: limit, center: () => deck.localToWorld(center.clone()),
    pose(change) { for (const segment of segments) segment(change); } };
}
