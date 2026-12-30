// Pencil, wrist and ink share a trajectory in page coordinates. Sample
// from the spoken cue, never from elapsed time in a rendering worker.
import { THREE, V, M, mat, C, tau, sin, cos, cl, S } from "../toontales/engine.js";
import { over } from "../toontales/acting.js";

export function tracePoint(u, chart) {
  const x = chart ? .514 + .224 * u : .18 + .64 * u;
  const y = chart ? .698 - .169 * u + .041 * sin(tau * u) : .641 + .031 * sin(tau * 6 * u) - .05 * u;
  const crease = .007 * Math.abs(2 * ((x * (chart ? 2 : 1)) % 1) - 1);
  return V((x - .5) * (chart ? .5 : .28), (.5 - y) * .36, crease + sin(x * Math.PI) * .005 + .0013);
}

export function stroke(parent, chart) {
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => tracePoint(i / 80, chart)));
  const geometry = new THREE.TubeGeometry(path, 96, .0028, 4);
  const line = M(parent, geometry, mat(0x262139, { flat: true }));
  return (value) => {
    line.visible = value > 0;
    geometry.setDrawRange(0, 24 * Math.round(distance(value) * 96));
  };
  // TubeGeometry samples by arc length. The pencil travels in curve time.
  function distance(u) {
    const lengths = path.getLengths(80);
    const i = Math.floor(u * 80), f = u * 80 - i;
    return (lengths[i] + f * (lengths[Math.min(i + 1, 80)] - lengths[i])) / lengths[80];
  }
}

export function pencil(parent, spec) {
  C(parent, spec.color ?? "#d7832a", 0, -.013, 0, .013, .224);
  C(parent, 0xffd693, 0, .113, 0, .013, .029, .004);
  C(parent, 0x1e1827, 0, .132, 0, .0042, .01, 0);
  C(parent, mat(0xd1913f, { m: .4 }), 0, -.115, 0, .014, .025);
  C(parent, 0x572732, 0, -.134, 0, .0135, .015);
  return parent;
}

export function writingCues(film, shots) {
  const tracks = [], papers = new Map();
  const sheet = (id) => !film.props[id]?.parts && ["map", "paper"].includes(film.props[id]?.kit);
  for (const s of shots) {
    for (const { what, at } of s.props ?? []) if (sheet(what) && !film.cast[at]) papers.set(what, at);
    for (const a of s.acts) {
      if (a.do === "write") {
        const id = sheet(a.what) ? a.what : papers.size === 1 ? papers.keys().next().value : null;
        if (!id) continue;
        const at = s.at[a.on] + (a.after ?? 0);
        const end = Math.min(s.end - .085, at + 1.72);
        if (end - at > .22) tracks.push({ id, who: a.who, at, end });
      } else if (["pick", "carry", "give", "throw"].includes(a.do)) papers.delete(a.what);
      else if (a.do === "put" && sheet(a.what)) papers.set(a.what, a.to);
    }
  }
  return tracks;
}

function sample(t, { at, end }) {
  return {
    u: S(at, end, t),
    wt: S(at - .34, at, t) * S(end + .37, end, t),
  };
}

// A sheet pressed to the underside is written on from below. Measure
// from the nearest lip to leave clearance for the writer's wrist.
export function underside(under, page, hand, end) {
  const { side, top } = under;
  const x = cl(side + (hand.left ? -.076 : .076), -.49 * top.w, .49 * top.w), z = top.d * .43;
  const c = cos(top.yaw), s = sin(top.yaw);
  const origin = V(top.x + c * x + s * z, top.y - .107, top.z - s * x + c * z);
  const facing = new THREE.Euler(Math.PI / 2, top.yaw, 0, "YXZ");
  const grip = V((hand.left ? -1 : 1) * page.extent.x * .445, page.extent.y * .2, .061).applyEuler(facing).add(origin);
  const pose = new THREE.Quaternion().setFromEuler(facing);
  return { origin, facing, grip, pose, left: hand.left, from: hand.t, end };
}

export function traceWriting(tracks, items, film, actors) {
  for (const mark of tracks) {
    const page = items[mark.id];
    if (!page) continue;
    const at = (item) => item.st.findLast((k) => k.t <= mark.at);
    const s = at(page);
    const pen = Object.values(items).find((p) => film.props[p.id].kit === "pencil" && !film.props[p.id].parts &&
      at(p)?.type === "hand" && at(p).who === mark.who);
    if (!pen || !s) continue;
    const posts = actors?.[mark.who]?.post;
    const under = posts?.findLast((e) => e.t <= mark.at)?.under;
    const held = s.type === "hand" && s.who === mark.who && s.left !== at(pen).left && under;
    if (s.type !== "at" && !held) continue;
    const chart = film.props[page.id].kit === "map";
    const left = at(pen).left;
    const next = [page, pen].flatMap((p) => p.st.filter((a) => a.t > mark.at).map((a) => a.t));
    if (held) next.push(...posts.filter((a) => a.t > mark.at).map((a) => a.t));
    mark.end = Math.min(mark.end, ...next);
    if (mark.end <= mark.at) continue;
    const mount = held && (s.mount = underside(under, page, s, Math.min(...next)));
    const origin = mount ? mount.origin : V(s.x, s.y + page.extent.z * .5 + .003, s.z);
    const facing = mount ? mount.facing : new THREE.Euler(-Math.PI / 2 + .003, s.yaw, 0, "YXZ");
    const track = { ...mark, left, mount, draw: stroke(page.inner, chart),
      tip: (u) => tracePoint(u, chart).multiplyScalar(page.inner.scale.x).applyEuler(facing).add(origin) };
    (pen.scripts ??= []).push(track);
  }
  return Object.values(items).filter((p) => p.scripts);
}

function contact(t, track, pen, actor) {
  const { u, wt } = sample(t, track);
  const tip = track.tip(u), yaw = actor.yaw;
  const side = (track.left ? -1 : 1) * .28;
  if (track.mount) {
    const dir = V(cos(yaw) * side + sin(yaw) * .43, -.87, -sin(yaw) * side + cos(yaw) * .43).normalize();
    return { center: tip.addScaledVector(dir, .137 * pen.inner.scale.x), wt, dir };
  }
  const dir = V(cos(yaw) * side - sin(yaw) * .42, .87, -sin(yaw) * side - cos(yaw) * .42).normalize();
  const center = tip.clone().addScaledVector(dir, .137 * pen.inner.scale.x);
  const distance = Math.hypot(center.x - actor.x, center.z - actor.z);
  return { center, wt: wt * S(.99, .76, distance), dir };
}

export function writePose(pens, actor, pose, t) {
  for (const pen of pens) for (const track of pen.scripts) {
    if (actor.id !== track.who) continue;
    const mount = track.mount;
    if (mount && t >= mount.from && t < mount.end) {
      const hand = mount.left ? "L" : "R";
      pose = over(pose, { [hand]: { w: mount.grip.toArray(), k: 1, limit: .79, b: "chest" },
        ["curl" + hand]: .29 }, S(0, .34, mount.end - t));
    }
    const { center, wt } = contact(t, track, pen, pose);
    if (!wt) continue;
    const key = track.left ? "L" : "R";
    const grip = { [key]: { w: center.toArray(), limit: .778, k: 1, b: "chest" },
      ["curl" + key]: .85, lean: .345, nod: .26, look: [0, -.77] };
    pose = over(pose, grip, wt);
  }
  return pose;
}

export function positionPage(mount, t, p, q) {
  if (t < mount.from || t >= mount.end) return;
  const weight = S(0, .34, mount.end - t);
  p.lerp(mount.origin, weight);
  q.slerp(mount.pose, weight);
}

export function positionPen(pen, actor, t, p, q) {
  for (const track of pen.scripts) {
    const { center, wt, dir } = contact(t, track, pen, actor);
    if (!wt) continue;
    if (center.distanceTo(p) < .072) p.lerp(center, wt);
    q.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.negate()), wt);
  }
}

export function drawMarks(pens, t) {
  for (const pen of pens) for (const track of pen.scripts) track.draw(cl(sample(t, track).u));
}
