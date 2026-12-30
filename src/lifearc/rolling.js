// Rigid props running along a support. Do all translation, spin and burial
// in the support's frame so a lifted or turned tray carries its contents.
import { THREE, V, O, T, S, cl, mat, lathe, tube, sin, cos, tau } from "../toontales/engine.js";

export function rollCues(film, shots) {
  const events = [], placed = new Map(), explicit = new Set();
  for (const s of shots) for (const e of s.effects ?? []) if (e.surface) {
    explicit.add(e.what);
    events.push({ ...e, time: s.at[e.on], written: true });
  }
  // On existing boards require all three signals together. A literal
  // action, a detail of both objects and a recorded action cue.
  for (const s of shots) {
    const rolls = /\brolls?\b/i.test(s.story) && Number.isFinite(s.at?.rolls ?? s.at?.roll) &&
      !/\b(?:won't|can't|never|without|doesn't|not|cannot) roll\b/i.test(s.story);
    const sink = s.at?.swallows ?? s.at?.sinks ?? s.at?.sink ?? s.at?.disappears;
    const buried = Number.isFinite(sink) && /\b(?:sinks?|closes over|goes under|buried|gone under)\b/i.test(s.story) &&
      !/\b(?:does not|won't|never|doesn't|cannot) sink\b/i.test(s.story);
    if (!rolls && !buried) continue;
    for (const v of s.views ?? []) {
      if (v.size !== "insert" || v.study) continue;
      const find = (...kits) => v.of.find((id) => kits.includes(film.props[id]?.kit) && !film.props[id].parts);
      const surface = find("plate"), what = find("ball", "gem", "stone");
      if (!surface || !what || explicit.has(what)) continue;
      if (!rolls) {
        const place = s.acts?.find((a) => a.do === "put" && a.what === what);
        const at = place && s.at[place.on] + (place.after ?? 0);
        if (place && at < sink && /\b(?:sand|salt|mud|snow|soil|powder)\b/i.test(s.story)) {
          events.push({ surface, what, time: at, duration: 0, roll: 0 });
          events.push({ surface, what, time: sink - .33, duration: .92, sink: 1 });
        }
        break;
      }
      const time = s.at.rolls ?? s.at.roll, previous = placed.get(what);
      const stop = s.at.stops ?? s.at.stop;
      if (previous?.time === time) break;
      const from = previous?.surface === surface ? previous.roll : -1;
      const roll = stop > time && /\b(?:halfway|middle|center|centre)\b/i.test(s.story) ? 0 : from > 0 ? -1 : 1;
      if (previous?.surface !== surface) events.push({ surface, what, time, duration: 0, roll: from });
      const cue = { surface, what, time, duration: cl((stop ?? s.at.fine ?? time + .81) - time, .45, 1.28), roll };
      events.push(cue);
      placed.set(what, cue);
      if (buried && sink > time) {
        const start = Math.max(time + cue.duration, sink - .16);
        events.push({ surface, what, time: start, sink: 1, duration: cl(s.end - start - .14, .26, 1.14) });
      }
      break;
    }
  }
  return events.sort((a, b) => a.time - b.time);
}

// The inset ring is a stop. Subtract the actual radius from the run, and
// integrate the spin by distance, including a direction change or seek.
export function rollPose(radius, scale, fill, state) {
  const run = Math.max(0, .173 * scale - radius);
  const x = run * (state?.roll ?? 0), sink = state?.sink ?? 0;
  return { x, y: (fill ? .078 : .018) * scale + radius * (1 - 2.13 * sink),
    angle: -x / radius, hidden: sink >= .995 };
}

export function rollingParts(parent, spec, id, cues) {
  if (cues.some((e) => e.surface === id)) {
    const fill = cues.some((e) => e.surface === id && e.sink > 0), h = fill ? .091 : .041;
    const enamel = mat(0x315061, { r: .33, m: .29, both: true });
    lathe(parent, enamel, [[0, 0], [.167, 0], [.184, .011], [.197, h - .004],
      [.194, h], [.188, h], [.173, .018], [0, .018]]);
    T(parent, 0xb79059, 0, h, 0, .192, .004).rotation.x = Math.PI / 2;
    if (fill) {
      const crystals = spec.color || "#e6dfd0";
      lathe(parent, mat(crystals, { both: true }), [[0, .017], [.169, .017], [.184, .078], [0, .078]]);
      const grains = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), mat(crystals, { r: .4 }), 1300);
      const point = new THREE.Object3D();
      for (let i = 0; i < grains.count; i++) {
        const r = .183 * Math.sqrt(i / grains.count), phi = 2.39996 * i;
        point.position.set(r * cos(phi), .077, r * sin(phi));
        point.rotation.set(phi, sin(i) * .66, cos(i) * .91);
        point.scale.setScalar(.004 + .002 * sin(i * 41));
        point.updateMatrix();
        grains.setMatrixAt(i, point.matrix);
      }
      parent.add(grains);
    } else lathe(parent, mat(spec.color || 0xffecda, { both: true }), [[.17, .0184], [0, .0184]]);
    return { dish: true, fill };
  }
  if (!cues.some((e) => e.what === id)) return;
  if (spec.kit === "stone") {
    const r = .06;
    O(parent, spec.color ?? 0x705448, 0, 0, 0, .082, r, .065);
    tube(parent, 0xcfa887, [[-.042, .049, .002], [-.025, .058, .014],
      [-.002, .059, .021], [.031, .055, .012], [.048, .047, -.005]], .007);
    return { radius: r };
  }
  const r = spec.kit === "ball" ? .114 : .071;
  O(parent, mat(spec.color || 0x296bd8, { r: .17, m: .26, smooth: true }), 0, 0, 0, r);
  for (const sign of [-1, 1]) {
    const arc = Array.from({ length: 37 }, (_, i) => {
      const a = i * tau / 36, h = .26 * sin(2 * a) + .184 * sign;
      return [cos(a) * cos(h) * r, sin(a) * cos(h) * r, sin(h) * r];
    });
    tube(parent, mat(sign > 0 ? 0x98efea : 0xf4ca77, { r: .24 }), arc, r * (sign > 0 ? .069 : .036), 48);
  }
  return { radius: r };
}

export function onTrays(keys, items, control) {
  const links = [];
  for (const { what, surface, time } of keys) {
    const ball = items[what], dish = items[surface];
    if (!ball?.radius || !dish?.dish || !dish.st.length) continue;
    const current = links.findLast((e) => e.ball === ball);
    if (current && current.end > time) {
      if (current.dish === dish) continue;
      current.end = time;
    }
    const next = ball.st.find((e) => e.t > time && !(e.type === "fall" && control(what, e.t)?.sink > 0));
    ball.rolls ??= keys.filter((e) => e.what === what);
    links.push({ ball, dish, time, end: next?.t ?? Infinity });
  }
  if (!links.length) return;
  return (t) => {
    for (const { ball, dish, time, end } of links) {
      if (t < time - .23 || t >= end || !dish.root.visible) continue;
      const u = ball.root.visible ? S(time - .23, time, t) : 1;
      const state = control(ball.id, Math.max(time, t));
      const p = rollPose(ball.radius * ball.inner.scale.x, dish.inner.scale.x, dish.fill, state);
      const target = V(p.x, p.y, 0).applyQuaternion(dish.root.quaternion).add(dish.root.position);
      const spin = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), p.angle);
      ball.root.position.lerp(target, u);
      ball.root.quaternion.slerp(spin.premultiply(dish.root.quaternion), u);
      ball.root.visible = !p.hidden;
    }
  };
}
