// Fixed steps for the dynamics, independent of frame order, render workers,
// motion blur and the number of times the camera solver samples a shot.
import { THREE, B, C, G, O, V, cl, mat, mix, sin, cos, line, tube } from "../toontales/engine.js";

export function swingPath(pin, start, end, length, yaw, amplitude) {
  const hz = 96, step = 1 / hz, span = Math.max(.08, length);
  const x = V(cos(yaw), 0, -sin(yaw));
  const points = [pin(start)], angles = [amplitude];
  let w = 0;
  for (let i = 1, n = Math.ceil((end - start) * hz); i <= n; i++) {
    const t = i * step;
    const pivot = pin(start + t);
    const dv = pivot.clone().sub(points[i - 1]);
    if (i > 1) dv.add(points[i - 2]).sub(points[i - 1]);
    else dv.set(0, 0, 0);
    points.push(pivot);
    const a = angles.at(-1);
    // Acceleration of the attachment enters the pendulum equation.
    // A sudden reset of a mechanism is a cut, not a huge impulse.
    const tangent = cl(-dv.dot(x) * hz * hz, -5, 5) * cos(a);
    const gravity = 9.81 + cl(dv.y * hz * hz, -4, 4);
    const push = amplitude * (1.4 * sin(2.9 * t) + .55 * sin(6.37 * t));
    w += ((push + tangent - gravity * sin(a)) / span - .86 * w) * step;
    angles.push(cl(a + w * step, -.71, .71));
  }
  return (t) => {
    const q = cl((t - start) * hz, 0, angles.length - 1);
    const i = Math.floor(q);
    return mix(angles[i], angles[i + 1] ?? angles[i], q - i);
  };
}

// Choose an actual end of an arm in the artist's rest model. A short
// cantilever on a rotor is useful when the story calls out a broken arm.
export function anchorPoint(model, id, broken) {
  const joint = model.joints[id], origin = V(...joint.origin);
  const parts = model.parts.filter((p) => p.joint === id);
  const tips = [];
  for (const part of parts) {
    const p = V(...part.at);
    let extent = V(), center = p;
    if (part.shape === "bar") {
      const b = V(...part.end);
      extent = b.clone().sub(p).multiplyScalar(.5);
      center = p.clone().lerp(b, .5);
    } else if (part.shape === "box" || part.shape === "cylinder") {
      const length = part.shape === "box" ? Math.max(...part.size) : part.size[1];
      extent.setComponent(part.shape === "box" ? part.size.indexOf(length) : 1, length / 2);
      if (part.rotate) extent.applyEuler(new THREE.Euler(...part.rotate.map((v) => v * Math.PI / 180)));
    }
    const size = extent.length();
    for (const sign of [1, -1]) {
      const tip = center.clone().addScaledVector(extent, sign * .94);
      tips.push({ tip, size, r: tip.distanceTo(origin) });
    }
  }
  const major = Math.max(...tips.map((p) => p.size));
  const arms = tips.filter((p) => p.size >= major * .64 && p.r >= major * .26);
  const pool = arms.length ? arms : tips;
  return pool.sort((a, b) => (broken ? a.r - b.r : b.r - a.r) || b.tip.x - a.tip.x)[0]?.tip ?? origin;
}

export function suspension(placement, shot, film) {
  if (placement.hang) return placement.hang;
  const spec = film.props[placement.what];
  if (!spec || film.cast[placement.at] || placement.copies || placement.platform) return;
  const story = shot.story ?? "";
  if (spec.kit === "blanket" && /\b(pegged|clothesline|hung out|flapping|line of laundry)\b/i.test(story)) return "line";
  if (!/\b(hangs?|hanging|dangl(?:es?|ing)|suspend(?:ed)?|swings?|swinging)\b/i.test(story)) return;
  const model = film.props[placement.at];
  if (model?.parts && ["basket", "bucket", "lantern", "key"].includes(spec.kit)) {
    const moving = Object.entries(model.joints ?? {}).filter(([, j]) => j.channel === "work" && j.turn);
    return moving.sort((a, b) => Math.hypot(...b[1].turn) - Math.hypot(...a[1].turn))[0]?.[0];
  }
  if (/\b(lintel|nail|peg|hook|beam|doorframe)\b/i.test(story) &&
      (/\b(string|loop|pendulum|bell|chime|rope)\b/i.test(spec.model) ||
       ["key", "lantern", "basket", "bucket"].includes(spec.kit))) return "hook";
}

// A pair of pegs and the pinned corners share a coordinate system. A
// clothesline belongs to the set, so a reverse sees it from the back.
function lineRig(item, state, mark, story) {
  if (!item.anim?.fabric || !["sheet", "rag"].includes(item.anim.fabric)) return;
  const scale = item.inner.scale.x;
  const frame = G(item.root.parent), size = item.anim.fabric === "rag" ? .51 : 1;
  const w = .435 * size * scale;
  const drop = .86 * size * scale;
  const y = Math.max(1.75, drop + .68);
  // Keep the inside post off the door or aisle next to an edge mark.
  const edge = mark?.cx ?? state.x;
  const x = edge + (Math.abs(edge) > 1.8 ? Math.sign(edge) * w * .68 : 0);
  const z = (mark?.cz ?? state.z) - .26;
  const h = w * 1.35, peg = mat(0xdfae71, { r: .68 });
  frame.position.set(x, y, z);
  for (const side of [-1, 1]) {
    C(frame, 0x74604e, side * h, -.5 * y, 0, .024, y + .19, .036);
    O(frame, 0xd79953, side * h, .098, 0, .038);
    const clip = B(frame, peg, side * w, -.006, .008, .039, .128, .052, .008);
    clip.rotation.z = side * -.07;
    B(frame, 0x544653, side * w, 0, .009, .043, .014, .055, .004);
  }
  tube(frame, 0xead9ad, [[-h, .049, 0], [-w, 0, 0], [0, -.046 * scale * size, 0], [w, 0, 0], [h, .049, 0]], .007);
  const wet = /\b(wet|drips?|dripping|soaked|damp)\b/i.test(story);
  item.center.set(0, -drop * .51, .057);
  item.r = drop * .49;
  item.suspended = "line";
  state.line = size;
  const drops = wet ? [-.88, .76, -.53].map(() =>
    O(frame, mat(0xa6dfeb, { r: .14, m: .12 }), 0, 0, 0, .008, .02, .008)) : [];
  for (const drip of drops) drip.userData.effectRadius = 1;
  return (t, active) => {
    frame.visible = active;
    if (!active) return;
    item.root.position.copy(frame.position);
    item.root.rotation.set(0, 0, 0);
    item.inner.rotation.z = 0;
    for (const [i, drip] of drops.entries()) {
      const dt = (t + .47 * i) % (.87 + .19 * i);
      const at = item.anim.hem([-.88, .76, -.53][i], t - dt, size);
      drip.position.copy(at).multiplyScalar(scale);
      drip.position.y -= 4.905 * dt * dt;
      drip.userData.off = drip.position.y <= -y;
      drip.visible = !drip.userData.off;
    }
  };
}

function brushOnRim(item, brush, state, spec) {
  const tool = brush?.st.find((q) => q.type === "at" && q.t === state.t);
  if (!tool) return;
  const scale = item.inner.scale.x;
  const varnish = mat(spec.color || "#b84a37", { r: .2 });
  const fill = C(item.inner, varnish, 0, -.148, 0, .149, .006);
  const drip = O(item.root.parent, varnish, 0, 0, 0, .012, .023, .012);
  drip.userData.effectRadius = 1;
  const brushAt = () => {
    const p = item.root.localToWorld(V(.036, -.096, .059).multiplyScalar(scale));
    brush.root.position.copy(p);
    brush.root.quaternion.copy(item.root.quaternion);
    brush.root.rotateZ(-1.69);
  };
  return (t, active, pose) => {
    const held = active && live(brush, t) === tool;
    fill.visible = active;
    drip.visible = !!held;
    drip.userData.off = !held;
    if (!held) return;
    // Release from the previous tip location. The drop continues falling
    // instead of arcing back as the handle swings the other way.
    const dt = (t - state.t) % .83;
    pose(t - dt);
    brushAt();
    drip.position.copy(brush.inner.localToWorld(V(0, .18, 0)));
    drip.position.y -= 4.905 * dt * dt;
    drip.visible = drip.position.y > .015 && dt < .81;
    pose(t);
    drip.userData.off = !drip.visible;
    brushAt();
    brush.inner.rotation.z = 0;
    fill.rotation.z = -.3 * item.root.rotation.z;
  };
}

const live = (item, t) => item.st.findLast((e) => e.t <= t);

function hookRig(item, state, mark, parent, hang, shot, film, control, end, brush) {
  const spec = film.props[item.id];
  const hanging = item.grip === "hang";
  const top = hanging ? .019 * item.inner.scale.x : item.center.y + item.extent.y / 2;
  const height = Math.max(.1, item.extent.y * .59);
  const yaw = parent?.root.rotation.y ?? 0;
  const story = shot.story ?? "";
  const still = /\b(motionless|stock still|hangs still)\b/i.test(story);
  let pin;
  const fixture = G(item.root.parent);
  if (hang !== "hook") {
    if (!parent?.mounted || !parent.anim?.pin) return;
    const where = anchorPoint(film.props[parent.id], hang, /\b(snapped|broken|stump|short arm)\b/i.test(story));
    const point = parent.anim.pin(hang, where);
    if (!point) return;
    pin = (t) => {
      parent.anim(0, t, control(parent.id, t));
      return point();
    };
  } else {
    const post = !mark?.piece || !(mark.h > 1.39);
    const rising = state.y ?? 0;
    const lift = post ? Math.max(1.72, rising + item.extent.y + .57) : mark.h - .12;
    const anchor = V(mark?.cx ?? state.x, lift, mark?.cz ?? state.z);
    pin = () => anchor.clone();
    if (post) {
      const h = lift - rising;
      C(fixture, 0x82533a, 0, -.5 * h, 0, .021, h, .035);
      C(fixture, 0x615045, 0, -h + .016, 0, .106, .034, .119);
      O(fixture, 0xb88641, 0, .026, 0, .037);
    }
  }
  const gap = hang === "hook" ? .159 : .132;
  const axle = mat(0x8e7251, { m: .66, r: .35 });
  line(fixture, axle, [0, 0, -.024], [0, 0, gap + .021], .009);
  O(fixture, axle, 0, 0, gap + .024, .017);
  const start = state.t;
  const swing = swingPath(pin, start, end, height, yaw, still ? 0 : hanging ? .29 : .132);
  const rim = brush ? brushOnRim(item, brush, state, spec) : null;
  item.suspended = hanging ? "handle" : "hook";
  const pose = (t) => {
    fixture.position.copy(pin(t));
    fixture.rotation.y = yaw;
    const p = fixture.localToWorld(V(0, 0, gap));
    const roll = swing(t);
    item.root.rotation.set(0, yaw + .18 * sin((t - start) * 2.49), roll, "YXZ");
    item.root.position.copy(p).sub(V(0, top, 0).applyQuaternion(item.root.quaternion));
    item.inner.rotation.z = 0;
  };
  return (t, active) => {
    fixture.visible = active;
    if (active) pose(t);
    rim?.(t, active, pose);
  };
}

export function hangProps(film, shots, items, place, control) {
  const rigs = [], end = shots.at(-1).end;
  for (const shot of shots) for (const p of shot.props ?? []) {
    const mode = suspension(p, shot, film), item = items[p.what];
    if (!mode || !item) continue;
    const state = item.st.find((q) => q.type === "at" && q.t === shot.start);
    if (!state) continue;
    const mark = place.spots[p.at];
    const brush = film.props[p.what].kit === "bucket" && shot.props.find((q) =>
      q.at === p.at && film.props[q.what]?.kit === "brush");
    const render = mode === "line" ? lineRig(item, state, mark, shot.story) :
      hookRig(item, state, mark, items[p.at], mode, shot, film, control, end, brush && items[brush.what]);
    if (render) rigs.push((t) => render(t, item.root.visible && live(item, t) === state));
  }
  if (rigs.length) return (t) => { for (const pose of rigs) pose(t); };
}
