// Put a dropped costume piece back on the same bone on reverse seeks.
// Every landing is computed from the actor's ankle and the writer's mark.
// The pickup still belongs to the ordinary prop and hand-off system.
import { THREE, G, V, O, PI, S, cl, sin, cos, mat, outline } from "../toontales/engine.js";
import { enteringCostume } from "../../shared/lifearc-floor.ts";

const up = V(0, 1, 0), fore = V(0, 0, 1);
const at = (item, t) => item.st.findLast((e) => e.t <= t);
const onFloor = (s) => s?.type === "at" && (s.y ?? 0) < .08 && !s.mount && !s.served;
const stateKey = (e) => e.wearer + "/" + e.foot;

// Block the landing before the finder plans their walk and reach.
// Floor marks are shared with walking lanes. An item flying from an
// ankle should come down to one side, not back under the next stride.
export function floorMark(p, item, others, start, action) {
  if (start && action?.wearer && !action.recover) {
    const dx = p.x - start.x, dz = p.z - start.z, d = Math.hypot(dx, dz);
    if (d > .73) {
      const side = (action.foot === "L" ? 1 : -1) * .58 / d;
      p.x -= dz * side;
      p.z += dx * side;
    }
  }
  const occupied = Object.values(others).filter((o) => o !== item && !o.by && o.where?.y === 0);
  const clear = (x, z) => occupied.every((o) =>
    Math.hypot(o.where.x - x, o.where.z - z) > Math.min(.7, item.r + o.r + .12));
  if (clear(p.x, p.z)) return;
  for (const radius of [.58, .86, 1.14]) for (const yaw of [PI, PI / 2, -PI / 2, 0]) {
    const x = p.x + sin(yaw) * radius, z = p.z + cos(yaw) * radius;
    if (clear(x, z)) { p.x = x; p.z = z; return; }
  }
}

function underShoe(actor, leg) {
  const shoe = leg.f.children.slice();
  const foot = G(leg.f);
  const skin = mat(actor.spec.skin || "#bd8160", { r: .82, smooth: true });
  O(foot, skin, 0, .105, -.02, .092, .11, .103);
  O(foot, skin, 0, .065, .071, .122, .065, .175);
  for (let i = 0; i < 5; ++i) {
    const r = .038 - i * .004;
    O(foot, skin, leg.d * (i - 2) * .047, r * .88, .233 - i * i * .002, r, r * .84, r * 1.42);
  }
  outline(foot, .09);
  return (bare) => {
    for (const o of shoe) o.visible = !bare;
    if (leg.boot) leg.boot.visible = !bare;
    foot.visible = bare;
  };
}

export function shoeFlight(seconds, duration) {
  const u = cl(seconds / Math.max(.1, duration));
  const arc = (a, b) => {
    const v = cl((u - a) / (b - a));
    return .5 * 9.81 * (duration * (b - a)) ** 2 * v * (1 - v);
  };
  return { travel: u * (2 - u), lift: arc(0, .65) + arc(.65, .9), turn: S(0, 1, u),
    tip: .43 * sin(PI * cl(u / .65)) - .14 * sin(PI * cl((u - .65) / .25)) };
}

function loseShoe(k, e, leg, item) {
  const spot = at(item, e.time);
  if (!onFloor(spot)) return;
  const next = item.st[item.st.indexOf(spot) + 1];
  const duration = Math.min(Math.max(.2, e.duration || .51), (next?.t ?? Infinity) - e.time);
  if (duration < .1) return;
  k.act(e.time);
  const start = leg.f.getWorldPosition(V());
  const q = leg.f.getWorldQuaternion(new THREE.Quaternion());
  const end = V(spot.x, spot.y ?? 0, spot.z);
  const final = new THREE.Quaternion().setFromAxisAngle(up, spot.yaw ?? 0);
  // Reuse the same laces, sole and size on the floor and in the
  // finder's hand. Use the ankle joint as the origin during flight.
  const copy = leg.f.clone();
  copy.position.set(0, -item.low, 0);
  copy.quaternion.identity();
  leg.f.getWorldScale(copy.scale);
  item.root.add(copy);
  item.inner.visible = false;
  item.shoe = true;
  const impact = e.time + .65 * duration;
  if (impact < k.T1) k.cues.push({ name: "cine_thud_hi", at: impact, vol: .43 });
  return (t) => {
    if (at(item, t) !== spot) return;
    const r = item.root;
    if (t < e.time) {
      r.visible = false;
      // Follow the real foot prior to the release.
      item.worn = leg.f.localToWorld(V(0, .1, .12));
    } else {
      const f = shoeFlight(t - e.time, duration);
      r.position.lerpVectors(start, end, f.travel);
      r.position.y += item.low + f.lift + .105 * Math.abs(f.tip);
      r.quaternion.slerpQuaternions(q, final, f.turn);
      r.rotateX(f.tip);
      r.rotateY(.62 * sin(PI * f.turn));
    }
  };
}

// A rolling plate settles as friction removes its spin. Increasing the
// oscillation frequency as its angle drops gives the rim a final rattle.
export function skidPose(u, radius, distance, round) {
  u = cl(u);
  const travel = u * (2 - u), remaining = 1 - travel;
  const phase = 17 * u + 12 * u * u;
  const tilt = round ? 0 : .27 * sin(phase) * Math.sqrt(remaining) * S(0, .12, u);
  return { remaining, tilt, lift: .57 * radius * Math.abs(sin(tilt)),
    spin: -distance * remaining / radius * (round ? 1 : .59) };
}

function slideItem(k, e, item, spec) {
  const spot = at(item, e.time);
  if (!onFloor(spot)) return;
  const round = ["ball", "stone", "football", "gem"].includes(spec.kit);
  const radius = Math.max(.04, item.r);
  const start = e.time, duration = Math.max(.12, e.duration || .8);
  let x = 1, z = 0;
  if (e.runner) {
    const p = k.where(e.runner, start), q = k.where(e.runner, start + duration);
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > .1) { x = (q.x - p.x) / d; z = (q.z - p.z) / d; }
  }
  const turn = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-z, x));
  const origin = V(spot.x, (spot.y ?? 0) + item.low, spot.z);
  // Rolling alongside a runner is different from being kicked straight
  // ahead. Pass the existing mark in a lane just clear of both ankles.
  if (e.runner) origin.add(V(x * 1.09 - z * .47, 0, z * 1.09 + x * .47));
  item.skid = true;
  const sound = start + duration * .67;
  if (sound < k.T1 && !round) k.cues.push({ name: "cine_glass_lo", at: sound, vol: .35 });
  return (t) => {
    if (!item.root.visible || at(item, t) !== spot) return;
    const r = item.root;
    const f = skidPose((t - start) / duration, radius, e.slide, round);
    r.position.copy(origin).addScaledVector(V(x, 0, z), -e.slide * f.remaining);
    r.position.y += f.lift;
    r.quaternion.copy(turn);
    r.rotateZ(f.tilt);
    if (round) r.rotateOnAxis(fore, -f.spin);
    r.rotateY((round ? 0 : f.spin) + (spot.yaw ?? 0));
    if (item.bowl) item.anim?.(0, t, k.control(item.id, t));
  };
}

export function floorMotion(k, film, events, shots) {
  const first = shots[0].i, last = shots.at(-1).i;
  const here = events.filter((e) => e.shot >= first && e.shot <= last);
  const entry = new Set(enteringCostume(events, first));
  const changes = here.filter((e) => e.wearer);
  const wardrobe = new Set([...entry, ...changes.map(stateKey)]);
  if (!wardrobe.size && !here.length) return;
  const moves = [], worn = [];
  for (const e of here) {
    const item = k.items[e.what];
    if (!item) continue;
    if (e.wearer) {
      const leg = k.actors[e.wearer]?.legs?.[e.foot === "L" ? 0 : 1];
      if (!leg) continue;
      if (e.recover) {
        const held = at(item, e.time);
        moves.push((t) => { if (t >= e.time && at(item, t) === held) item.root.visible = false; });
      } else {
        const flight = loseShoe(k, e, leg, item);
        if (flight) { moves.push(flight); worn.push(item); }
      }
    } else if (e.slide) {
      const slide = slideItem(k, e, item, film.props[item.id]);
      if (slide) moves.push(slide);
    }
  }
  for (const key of wardrobe) {
    const [id, side] = key.split("/"), actor = k.actors[id];
    const leg = actor?.legs?.[side === "L" ? 0 : 1];
    if (!leg) continue;
    const showFoot = underShoe(actor, leg);
    const cues = changes.filter((e) => stateKey(e) === key);
    moves.push((t) => {
      const change = cues.findLast((e) => e.time <= t);
      showFoot(change ? !change.recover : entry.has(key));
    });
  }
  if (!moves.length) return;
  const act = k.act;
  k.act = (t) => {
    act(t);
    for (const item of worn) item.worn = null;
    for (const pose of moves) pose(t);
  };
}
