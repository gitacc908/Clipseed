// Small practical fluids. Use the actual intersection between a plane
// and the ceramic interior. A tilted cylinder would poke through the side.
import { THREE, G, M, O, T, mat, lathe, tau, sin, cos, mix, S, cl } from "../toontales/engine.js";

export function liquidCues(film, shots) {
  const events = [];
  for (const [what, spec] of Object.entries(film.props ?? {})) {
    if (spec.kit !== "soup" || spec.parts) continue;
    const explicit = (field) => shots.some((s) => s.effects?.some((e) => e.what === what && e[field] != null));
    const slope = explicit("slope"), spill = explicit("spill");
    for (const s of shots) {
      const beat = (s.story ?? "").toLowerCase();
      if (!/\b(?:soup|broth|liquid|porridge)\b/.test(beat)) continue;
      // Support boards made before these channels existed, but never
      // infer a spill from a reaction to a spill or an ordinary meal.
      const lean = /\b(?:lean(?:s|ing)? (?:screen[- ](?:left|right)|up|to|against)|(?:higher|high) on (?:the )?(?:screen[- ](?:left|right)|one side)|(?:soup|broth) tilts)\b/.test(beat);
      const settle = /\b(?:perfectly flat|still level|last ripple|returns? to level)\b/.test(beat);
      if (!slope && (lean || settle)) {
        if (settle) events.push({ time: s.start, what, slope: -.34, duration: 0 });
        const levelAt = s.at?.level ?? Math.min(s.end, s.start + 1.1);
        events.push({ time: s.start, what, slope: settle ? 0 : /screen[- ]right/.test(beat) ? .91 : -.91,
          duration: settle ? Math.max(.15, levelAt - s.start) : 0 });
      }
      if (!spill && /\b(?:slips over|spills? over|sloshes over|pours over)\b/.test(beat) &&
          !/\b(?:without|never|does not|nearly|stops? short of) (?:a )?(?:slip|spill|slosh|pour)/.test(beat)) {
        const at = s.at?.slips ?? s.at?.spills ?? s.at?.over ?? s.start + .42;
        events.push({ time: at - .24, what, spill: 1, duration: 1.42 });
      }
    }
  }
  return events;
}

// X and Z are fractions of the radius. The straight section of the bowl
// has radius .13 + .5 y. Intersect each radial line with that section.
export function broth(t, state) {
  const spill = state?.spill ?? 0, lean = state?.slope ?? 0;
  const pour = S(.035, .18, spill) * S(.76, .4, spill);
  const drop = S(.28, .93, spill);
  const mid = .033 - .014 * drop;
  const slope = mix(lean * .217, (lean > 0 ? 1 : -1) * .26, pour);
  const wave = .0023 * Math.abs(lean) + .002 * pour;
  return (x, z) => {
    const r = Math.hypot(x, z);
    const rise = mid + wave * (sin(6 * x + 2 * z + 4 * t) + .4 * cos(4 * z - 5 * t));
    const k = Math.min(.1656, (.1304 + rise * .5) / (1 - slope * x * .5));
    const y = rise + slope * x * k + .0018 * S(.92, 1, r);
    return [x * k, Math.min(.071, y), z * k];
  };
}

export function soupBowl(parent, spec, shots) {
  const glaze = mat(0xfff4dd, { r: .37, smooth: true, both: true });
  const blue = mat(0x286584, { r: .29, smooth: true });
  const gold = mat(0xd69540, { r: .34, m: .31 });
  lathe(parent, glaze, [[0, -.048], [.077, -.048], [.081, -.035], [.112, -.027],
    [.139, .002], [.165, .052], [.171, .067], [.168, .074], [.164, .071],
    [.116, -.028], [.092, -.034], [0, -.034]]);
  const ring = (m, y, r, w) => T(parent, m, 0, y, 0, r, w).rotateX(tau / 4);
  ring(blue, -.042, .08, .004);
  ring(blue, .045, .162, .006);
  ring(gold, .063, .169, .003);
  ring(blue, .071, .167, .004);
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24;
    const motif = G(parent, .147 * sin(a), .018, .147 * cos(a));
    motif.rotation.set(.49, a, 0, "YXZ");
    O(motif, i % 3 ? blue : gold, 0, 0, 0, .0053, .013, .002).rotation.z = i % 2 ? .49 : -.49;
  }
  const liquid = G(parent);
  const amber = mat(spec.color || 0xe48321, { r: .26, smooth: true, both: true, glow: .088 });
  const geo = new THREE.BufferGeometry();
  // Concentric rings allow a small travelling wave to die away entirely.
  const grid = [[0, 0]], indices = [];
  for (let j = 1; j <= 8; j++) for (let i = 0; i < 64; i++) {
    const a = i * tau / 64;
    const q = grid.length, p = i === 63 ? q - 63 : q + 1;
    grid.push([j / 8 * sin(a), j / 8 * cos(a)]);
    if (j === 1) indices.push(0, q, p);
    else indices.push(q - 64, q, p, q - 64, p, p - 64);
  }
  geo.setIndex(indices);
  const pos = new THREE.Float32BufferAttribute(new Float32Array(grid.length * 3), 3);
  geo.setAttribute("position", pos);
  const surface = M(liquid, geo, amber);
  surface.userData.noInk = true;
  surface.castShadow = false;
  const leaves = [];
  const herb = mat(0x62842b, { r: .45, smooth: true });
  const oil = mat(0xffcc58, { r: .22, smooth: true, glow: .13 });
  for (let j = 0; j < 21; j++) {
    const r = .7 * Math.sqrt((j + 1) / 21), a = 2.41 * j;
    const g = G(liquid);
    if (j % 5 === 1) T(g, herb, 0, 0, 0, .008, .0028).rotation.x = tau / 4;
    else if (j % 4 === 0) O(g, herb, 0, 0, 0, .006, .0028, .013).rotation.y = a;
    else O(g, oil, 0, .001, 0, .0035 + .002 * sin(j), .0013, .005);
    leaves.push({ g, x: r * sin(a), z: r * cos(a) });
  }
  // Keep spill geometry out of the resting footprint even when hidden.
  const drops = [];
  for (let i = 0; i < 9; i++) {
    const g = G(liquid);
    O(g, amber, 0, 0, 0, .015, .021, .012);
    g.userData.effectRadius = .022;
    g.scale.setScalar(0);
    drops.push(g);
  }
  // Reflections stay on the surface and follow the spoken beat.
  const glints = shots.filter((s) => /\bred (?:glint|reflection)\b.{0,55}\b(?:broth|soup)\b/i.test(s.story));
  const glint = glints.length ? G(liquid) : null;
  if (glint) {
    glint.userData.effectRadius = .037;
    O(glint, mat(0xf70820, { glow: 1.2, smooth: true }), 0, 0, 0, .015, .002, .032);
    O(glint, mat(0xffb38a, { glow: 1.3, smooth: true }), .002, .002, .005, .006, .0018, .012);
  }
  const yaw = new THREE.Euler(0, 0, 0, "YXZ");
  const animate = (u, t, state) => {
    // A bowl can turn in someone's hands while the fluid stays high on
    // the same side of the room.
    liquid.rotation.y = -yaw.setFromQuaternion(parent.parent.quaternion, "YXZ").y;
    const sample = broth(t, state);
    for (let i = 0; i < grid.length; i++) pos.setXYZ(i, ...sample(...grid[i]));
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const slope = Math.atan2(sample(1, 0)[1] - sample(-1, 0)[1], .29);
    for (const { g, x, z } of leaves) {
      const drift = Math.abs(slope) * .196;
      g.position.set(...sample(x + drift * sin(1.6 * t + z), z + drift * cos(1.7 * t - x)));
      g.rotation.z = slope;
    }
    if (glint) {
      const active = glints.find((s) => t >= s.start && t <= s.end);
      const p = active ? cl((t - active.start) / 1.18) : 0;
      const w = S(0, .18, p) * S(1, .7, p);
      glint.position.set(...sample(-.7 + 1.24 * p, -.13 + .35 * p));
      glint.rotation.z = slope;
      glint.position.y += .0036;
      glint.scale.setScalar(w);
      glint.userData.off = !w;
      glint.visible = !!w;
    }
    const sign = state?.slope > 0 ? 1 : -1;
    for (const [i, g] of drops.entries()) {
      const f = cl(((state?.spill ?? 0) - .084 - i * .036) / .48);
      const h = S(.046, .4, f), glide = S(.35, .89, f);
      const w = S(0, .19, f) * (1 - S(.78, 1, f));
      g.userData.off = !w;
      g.visible = !!w;
      g.scale.set(w, w * (1.1 - .94 * glide), w);
      if (w) g.position.set(sign * (.15 + .033 * h + .081 * glide),
        .067 - .109 * S(.23, .74, f) ** 2, .004 * sin(i * 3) + .025 * glide);
      else g.position.set(0, 0, 0);
    }
  };
  animate(0, 0);
  return animate;
}

// A seated diner turning a bowl on the table holds the sides, without
// lifting the base. Resolve in the table's local coordinates for any yaw.
export function tableService(place, diner, dish, shot) {
  if (!dish.bowl || !/\b(?:on the tabletop|on the table|bowl in front of|bowl sits flat|bowl rotates|turns? (?:her |his |the )?bowl)\b/i.test(shot.story)) return;
  const turn = /\b(?:turns? (?:her |his |the )?bowl|bowl rotates)\b/i.test(shot.story);
  const begin = shot.at.turn ?? shot.at.around ?? shot.start;
  const end = Math.max(begin + .52, (shot.at.around ?? begin + .39) + .35);
  const yaw = (t) => turn ? Math.PI * S(begin - .07, end, t) : 0;
  let best, distance = .65;
  for (const top of Object.values(place.tops)) {
    const c = cos(top.yaw), s = sin(top.yaw), r = dish.extent.x / 2 + .016;
    const w = top.w * .5 - r, d = top.d * .5 - r;
    if (w < 0 || d < 0) continue;
    const dx = diner.x - top.x, dz = diner.z - top.z;
    const x = cl(dx * c - dz * s, -w, w), z = cl(dx * s + dz * c, -d, d);
    const px = top.x + x * c + z * s, pz = top.z - x * s + z * c;
    const dist = Math.hypot(diner.x - px, diner.z - pz);
    if (dist >= distance || dist < .18) continue;
    best = { x: px, z: pz, top, y: top.y, yaw };
    distance = dist;
  }
  return best;
}

export function turnBowl(body, served, dish, t, leftBusy) {
  const { x, y, z, yaw } = served;
  const dist = Math.hypot(body.x - x, body.z - z);
  if (dist < .01 || dist > .82) return body;
  const across = (x - body.x) / dist, along = (z - body.z) / dist;
  const r = dish.extent.x * .62, twist = .46 * sin(yaw(t) * 2);
  const dx = (along * cos(twist) - across * sin(twist)) * r;
  const dz = (-across * cos(twist) - along * sin(twist)) * r;
  const grip = (d) => ({ w: [x + dx * d, y + dish.low * .91, z + dz * d], k: 1, limit: .8, b: "chest" });
  body.R = grip(1);
  body.curlR = .37;
  if (!leftBusy) { body.L = grip(-1); body.curlL = .37; }
  return body;
}
