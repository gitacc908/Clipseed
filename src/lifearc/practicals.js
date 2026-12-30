import { THREE, G, C, O, T, M, mat, lathe, tau, sin, cos, glow, tube } from "../toontales/engine.js";
import { telescope, smallString } from "./handheld.js";
import { rollingParts, rollCues } from "./rolling.js";
import { textile } from "./textiles.js";
import { illustration } from "../../shared/toontales.ts";
import { soupBowl, liquidCues } from "./liquid.js";
import { page, ledger } from "./stationery.js";

// Resolve effects from direction once. An authored key always wins. Older
// boards may specify a literal flame and destruction in the action beat.
// A dark pot, a printed word or someone merely talking about a fire never
// destroys a document. A physical handoff into the heat is required.
export function practicalCues(film, shots) {
  const rolls = rollCues(film, shots);
  const events = liquidCues(film, shots), basins = new Map(), fires = new Set();
  events.push(...rolls.filter((e) => !e.written));
  const explicit = (who, key) => shots.some((s) => s.effects?.some((e) => e.what === who && e[key] != null));
  for (const s of shots) {
    const beat = (s.story || "").toLowerCase();
    const pot = s.props?.find(({ what }) => film.props[what]?.kit === "pan" && !film.props[what].parts);
    const lit = /\b(?:a (?:small |low |bright )?flame|alight inside|flames flicker|strikes a light and drops it in)\b/.test(beat)
      && !/\b(?:unlit|no flames?|extinguished|isn't lit|put out)\b/.test(beat);
    const stove = /\b(stove|fireplace|firebox|furnace)\b/.test(beat);
    if (lit && pot && !explicit(pot.what, "flame")) {
      events.push({ time: s.start, what: pot.what, flame: .62, duration: 0 });
    }
    for (const act of s.acts) {
      const spec = film.props[act.what];
      if (!["map", "paper"].includes(spec?.kit) || spec.parts || !["throw", "put", "drop"].includes(act.do)) continue;
      const release = (s.at[act.on] ?? s.start) + (act.after || 0);
      const authored = s.effects?.find((e) => e.what === act.what && e.burn > 0);
      const feed = /\b(?:feeds?|flame eats|paper curls and blackens|maps curl|turns to ash)\b/.test(beat)
        && /\b(?:ash|flame|blackens|black|maps curl)\b/.test(beat)
        && !/\b(?:intact|no flame|pretends|without burning|does not burn)\b/.test(beat);
      if (!authored && (!feed || !lit && !stove || explicit(act.what, "burn"))) continue;
      // Burning can begin at the heat source while the performer is
      // still holding the other end. Keep it visible in the insert.
      const contact = s.at.flame ?? s.at.stove ?? s.at.fire;
      const starts = release + (act.do === "throw" ? -.21 : .03);
      const at = authored ? s.at[authored.on] : feed && act.do === "throw" && contact >= s.start &&
        contact < starts && starts - contact < 2.5 ? contact : starts;
      const duration = Math.min(at < starts ? 1.73 : 1.35, Math.max(.44, s.end - at - .11));
      if (stove && !pot && act.do === "throw" && !film.cast[act.to]) fires.add(act);
      if (!authored) events.push({ what: act.what, time: at, burn: 1, duration });
      if (pot) {
        if (act.do === "put" && act.to === pot.at) basins.set(act, pot.what);
        if (!explicit(pot.what, "flame")) {
          events.push({ what: pot.what, time: at, flame: 1, duration: .16 });
          events.push({ what: pot.what, time: at + .34, flame: .52, duration });
        }
      }
    }
  }
  return { events, basins, fires, rolls };
}

export function practical(parent, id, film, shots, cues) {
  const spec = film.props[id];
  if (["paper", "map"].includes(spec.kit))
    return page(parent, id, spec, film.props[illustration(film, id, shots)]);
  if (["book", "notebook"].includes(spec.kit)) return ledger(parent, spec);
  if (spec.kit === "telescope") return telescope(parent, spec, shots);
  if (spec.kit === "rope") return smallString(parent, id, spec);
  if (spec.kit === "blanket") return textile(parent, id, spec, shots);
  if (["plate", "gem", "ball", "stone"].includes(spec.kit)) return rollingParts(parent, spec, id, cues.rolls);
  if (spec.kit === "soup") return soupBowl(parent, spec, shots);
  if (spec.kit === "pan") {
    const fire = cues.events.some((e) => e.what === id) || shots.some((s) => s.effects?.some((e) => e.what === id && e.flame));
    return vessel(parent, spec, fire);
  }
}

function vessel(parent, spec, fire) {
  const steel = mat(spec.color || "#34303b", { m: .48, r: .47, both: true });
  const rim = mat(0xba8461, { m: .55, r: .36 });
  lathe(parent, steel, [[0, -.045], [.116, -.045], [.139, -.029], [.163, .043], [.169, .069],
    [.155, .069], [.15, .042], [.129, -.019], [.108, -.029], [0, -.029]]);
  for (const y of [.002, .065]) T(parent, rim, 0, y, 0, y > .05 ? .163 : .147, .006).rotation.x = Math.PI / 2;
  for (const d of [-1, 1]) tube(parent, steel, [[d * .146, .038, -.044], [d * .212, .061, -.04],
    [d * .212, .067, .04], [d * .146, .038, .044]], .01);
  if (!fire) return parent;
  const basin = G(parent, 0, .026, 0), flames = G(basin);
  // All tongues and embers stay inside this local volume, even at peak.
  basin.userData.effectRadius = .31;
  C(basin, mat(0xff4812, { glow: 1.12 }), 0, .003, 0, .136, .005);
  for (let j = 0; j < 22; ++j) {
    const r = .12 * Math.sqrt(j / 22);
    O(basin, j % 3 ? 0x502719 : 0x261721, r * cos(j * 5), .014, r * sin(j * 5), .036, .015, .027);
  }
  const flicker = [];
  for (let i = 0; i < 9; i++) {
    const r = .11 * Math.sqrt(i / 9), phase = i * tau / 9, tip = G(flames, r * cos(i * 3), .014, r * sin(i * 3));
    const fire = new THREE.ConeGeometry(.047, .16, 7, 4);
    const position = fire.attributes.position;
    for (let j = 0; j < position.count; j++) {
      const u = (position.getY(j) + .08) / .16;
      position.setX(j, position.getX(j) + .027 * sin(u * 6 + phase));
    }
    fire.computeVertexNormals();
    M(tip, fire, mat(i % 2 ? 0xff7814 : 0xf43306, { glow: 1.64 }), 0, .08, 0);
    O(tip, mat(0xffd855, { glow: 2 }), 0, .025, .012, .035, .063, .034);
    flicker.push((t, heat) => {
      tip.scale.y = heat * (1.2 - 4 * r + .27 * sin(12 * t + phase) + .17 * cos(17 * t - phase));
      tip.rotation.z = .14 * sin(9 * t + i);
    });
  }
  const halo = glow(basin, 0, .08, 0, .55, 0xff7434);
  const light = new THREE.PointLight(0xff7130, 0, 1.6, 1.3);
  light.position.y = .23; basin.add(light);
  const animate = (u, t, state) => {
    const heat = state?.flame ?? 0;
    basin.scale.y = heat > 0 ? 1 : 0;
    basin.userData.off = !heat;
    basin.visible = !!heat;
    if (!heat) return;
    for (const dance of flicker) dance(t, heat);
    halo.material.opacity = heat * .63;
    light.intensity = heat * (.68 + .096 * sin(17 * t));
  };
  animate(0, 0);
  return animate;
}

// Assign stable positions on a surface using the true footprint of each
// prop in its resting orientation. Only count things still on the table.
// A planned pick or put favours the nearest reachable part of the top.
export function restingPlace(top, item, items, from) {
  const c = cos(top.yaw), s = sin(top.yaw);
  const taken = [];
  const footprint = (p) => {
    const { x, y, z } = p.extent;
    if (p.lies || p.grip === "pole") return [y / 2, z / 2];
    return [x / 2, p.grip === "flat" || p.flop ? y / 2 : z / 2];
  };
  for (const other of Object.values(items)) {
    const group = other.groups?.at(-1);
    if (group?.end === Infinity) for (const copy of group.rest) {
      if (Math.abs(copy.y - top.y) > .04) continue;
      const dx = copy.x - top.x, dz = copy.z - top.z;
      taken.push([dx * c - dz * s, dx * s + dz * c, ...footprint(other)]);
    }
    const p = other.where;
    if (!p || other.mounted || other.by || other === item || Math.abs(p.y - top.y) > .04) continue;
    const dx = p.x - top.x, dz = p.z - top.z;
    taken.push([dx * c - dz * s, dx * s + dz * c, ...footprint(other)]);
  }
  const [rx, rz] = footprint(item);
  const xmax = Math.max(0, top.w * .49 - rx), zmax = Math.max(0, top.d * .49 - rz);
  let best, cost = Infinity;
  for (let ix = -8; ix <= 8; ix++) for (let iz = -4; iz <= 4; iz++) {
    const x = xmax * ix / 8, z = zmax * iz / 4;
    const pt = { x: top.x + x * c + z * s, y: top.y, z: top.z - x * s + z * c };
    const dist = from ? Math.hypot(pt.x - from.x, pt.z - from.z) : 0;
    let score = .54 * Math.abs(x) + .9 * Math.abs(z) + 2 * Math.max(0, dist - .55) + .11 * dist;
    for (const [a, b, w, d] of taken) {
      const need = Math.min(w + rx + .018 - Math.abs(x - a), d + rz + .018 - Math.abs(z - b));
      if (need > 0) score += 42 * need;
    }
    if (score < cost) { best = pt; cost = score; }
  }
  return best;
}

// Hold a flat item by a lower corner. The reader may turn it round,
// so offset in the character's basis rather than the paper's normal.
export function holdSheet(p, item, actor, left) {
  const u = Math.min(.158, item.extent.x * .39) * (left ? 1 : -1);
  const v = .028 + item.extent.z * .47;
  p.x += cos(actor.yaw) * u + sin(actor.yaw) * v;
  p.z += cos(actor.yaw) * v - sin(actor.yaw) * u;
  p.y += item.extent.y * .34;
}
