// The Toon Tales director. It reads the shot data and works out everything the writer does not say: the way someone walks,
// when a hand must leave to arrive on the word, who looks at whom, what a landing sounds like, and where the camera stands.
import { THREE, V, G, cl, mix, S, sin, cos, abs, max, min, PI, tau, hypot, tan, atan2, outline, blob } from "./engine.js";
import { adjacentMark, onSeat, stepFrom, clearMark, underTable, sharingCover, floorSpace, pronePose, freeHands, stow, reachPocket, pocketPosition, bedside, exchangeAtBed, bedsidePose, localReach, performance, operate, keyedGrip, mountModels, platformOf, walkPaths, wristRotation, studyOnly, headRoom } from "../lifearc/blocking.js";
import { writingCues, traceWriting, writePose, drawMarks, positionPage, positionPen, pencil } from "../lifearc/writing.js";
import { mattressMark, recline, tuckLegs } from "../lifearc/bed.js";
import { beats, reaction } from "../lifearc/reaction.js";
import { countOnSurface, placeGroup } from "../lifearc/multiples.js";
import { floorMark } from "../lifearc/floor.js";
import { floorActions } from "../../shared/lifearc-floor.ts";
import { onTrays } from "../lifearc/rolling.js";
import { tableService, turnBowl } from "../lifearc/liquid.js";
import { sightAngle, sightPose } from "../lifearc/handheld.js";
import { spreadOver, drapeAt, coverSleeper } from "../lifearc/textiles.js";
import { hangProps } from "../lifearc/suspension.js";
import { inWindow } from "../lifearc/windows.js";
import { practicalCues, practical, restingPlace, holdSheet } from "../lifearc/practicals.js";
import { controls } from "../lifearc/photography.js";
import { stage, RIGS } from "./stage.js";
import { EASE, follow, ring, wander } from "./motion.js";
import { CLIPS, NOISE, over } from "./acting.js";
import { person } from "./people.js";
import { itemOf, ITEMS } from "./things.js";
import { build, STEP } from "./places.js";
import { ACTIONS, sceneObjects } from "../../shared/toontales.ts";

const wrap = (a) => { a = (a + PI) % tau; return (a < 0 ? a + tau : a) - PI; }, dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
const facing = (from, to) => atan2(to.x - from.x, to.z - from.z), last = (list, t) => { let r; for (const e of list) { if (e.t > t + 1e-6) break; r = e; } return r; };
const clean = (s) => String(s ?? "").toLowerCase().replace(/^(the|a|next to|beside|near|at|in front of|by|to|on|into|onto|toward|towards)\s+/g, "").replace(/^(the)\s+/, "").trim();

/** Everything that happens in one scene: consecutive shots in one place. `film` is shots[0].film. */
export function direct(film, shots, all, custom = {}, lineup = false) {
  // Placement and turn decisions belong to this build. Reopening an evicted
  // scene must repeat them even when a worker seeks backwards.
  shots = shots.map((shot) => ({ ...shot }));
  const T0 = shots[0].start, T1 = shots[shots.length - 1].end, k = stage({ lines: [], env: {}, duration: T1 }), notes = [], note = (m) => { if (!notes.includes(m)) notes.push(m); };
  const place = build(k, film.sets[shots[0].set] ?? { kit: "park" }, { time: shots[0].time, weather: shots[0].weather, life: film.life, custom: film.life ? undefined : custom }), g = place.g;
  const cues = film.life && practicalCues(film, shots), writing = film.life && writingCues(film, shots);
  if (film.life) k.control = controls(shots, cues.events);
  if (!film.life) k.dust(place.indoor ? 60 : 26, [6, 2.8, 5], [0, 1.6, .3]);
  // ── who is here
  const { ids, itemIds, installed } = sceneObjects(film, shots);
  const A = {}; for (const id of ids) if (film.cast[id]) A[id] = Object.assign(person(k, g, id, film.cast[id]), { mv: [], yw: [], post: [], clips: [], mood: [], vis: [], gaze: [], hold: [] });
  const items = {};
  for (const id of itemIds) { const spec = film.props?.[id]; if (!spec) continue; const root = G(g), inner = G(root), made = custom[id] ? custom[id](inner, spec) : (film.life ? spec.kit === "pencil" ? pencil(inner, spec) : practical(inner, id, film, shots, cues) : undefined) ?? itemOf(inner, spec.kit, film.life && spec.kit === "rope" ? { ...spec, cord: spec.color } : spec), meta = custom[id] ? [0, spec.size ?? .25, spec.held ?? "cup", spec.sound ?? "cine_thud_hi"] : ITEMS[spec.kit] ?? ITEMS.box, big = spec.scale ? cl(spec.scale, .5, 2.2) : 1; inner.scale.setScalar(big); outline(inner, .035); root.visible = false; const box = new THREE.Box3(); inner.updateMatrixWorld(true); inner.traverse((q) => { if (q.isMesh && !q.material.transparent) box.expandByObject(q); }); if (box.isEmpty()) box.set(V(0, -.1, 0), V(0, .1, 0)); items[id] = { id, root, inner, extent: box.getSize(V()),
    dish: made?.dish, fill: made?.fill, radius: made?.radius,
    bowl: film.life && spec.kit === "soup" && !custom[id],
    document: film.life && !custom[id] && ["map", "paper", "letter", "book", "notebook", "photo"].includes(spec.kit),
    cord: film.life && made?.thread === "cord", center: box.getCenter(V()), r: meta[1] * big, grip: meta[2], snd: meta[3], low: -box.min.y, lies: meta[2] === "stick" && !["sign", "balloon", "kite"].includes(spec.kit) && box.max.y - box.min.y > (box.max.x - box.min.x) * 1.3, thick: Math.max(-box.min.x, box.max.x) + .004, flop: !custom[id] && spec.kit === "scarf", st: [], anim: typeof made === "function" ? made : made?.act, uses: [] }; }
  if (installed?.length) mountModels(installed, place, items, k.control, T0, blob);
  const platform = film.life && platformOf(shots[0], place, items, k.control);
  const gesture = film.life && performance(shots);
  const pinHands = film.life && keyedGrip(shots, items);
  const offStage = film.life && studyOnly(shots);
  const floor = film.life ? floorActions(film, shots) : [];
  // ── positions by name
  const pos = {}, posture = {}, free = {}, seen = {}; const at = (id) => pos[id];
  const spotNamed = (name, who) => { const n = clean(name), S0 = place.spots; if (S0[n]) return S0[n]; const u = n.replace(/\s+/g, "_"); if (S0[u]) return S0[u]; const b = n.match(/^behind (?:the )?(.+)$/); if (b) return S0["behind " + b[1]] ?? S0["behind " + b[1].replace(/\s+/g, "_")] ?? S0["behind " + clean(b[1])]; if (n === "floor" || n === "ground") return pos[who] ? { x: pos[who].x + sin(pos[who].yaw) * .55, z: pos[who].z + cos(pos[who].yaw) * .55, yaw: pos[who].yaw } : S0.center; const f = Object.keys(S0).find((q) => q.includes(u) || (u.length > 3 && u.includes(q))); return f ? S0[f] : null; };
  const clearOf = (p, who) => { let x = p.x, z = p.z; for (let i = 0; i < 8; i++) { const o = Object.keys(pos).find((q) => q !== who && seen[q] && hypot(pos[q].x - x, pos[q].z - z) < .12 + A[q].headR + A[who].headR + (A[q].pet || A[who].pet ? .35 : 0)); if (!o) break; const d = i % 2 ? -1 : 1, s = .5 + .25 * i; x = p.x + d * s * cos(p.yaw ?? 0); z = p.z - d * s * sin(p.yaw ?? 0); if (!inWalk(x, z)) { x = cl(x, place.bounds[0], place.bounds[1]); } } return { ...p, x, z }; };
  const inWalk0 = (x, z, m) => inWalk(x, z, m);
  const inWalk = (x, z, m = .2) => x >= place.bounds[0] - .05 && x <= place.bounds[1] + .05 && z >= place.bounds[2] - .05 && z <= place.bounds[3] + .05 && !place.boxes.some((b) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  /** A way around the furniture: a coarse grid, then straightened. */
  const route = (a, b, who) => {
    // other people are walked round, except whoever stands at either end of the way
    const crowd = Object.keys(pos).filter((q) => q !== who && seen[q] && A[q] && hypot(pos[q].x - a.x, pos[q].z - a.z) > .8 && hypot(pos[q].x - b.x, pos[q].z - b.z) > .8).map((q) => [pos[q].x, pos[q].z, A[q].headR + (who && A[who] ? A[who].headR : .3) - .05]), inWalk = (x, z, m) => inWalk0(x, z, m) && !crowd.some((c) => hypot(c[0] - x, c[1] - z) < c[2]);
    if (film.life) floorSpace(crowd, posture, A, who);
    const ok = (p, q) => { const n = Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / .12); for (let i = 1; i < n; i++) if (!inWalk(mix(p[0], q[0], i / n), mix(p[1], q[1], i / n), .16)) return false; return true; }, s = [a.x, a.z], e = [b.x, b.z]; if (ok(s, e)) return [s, e];
    const st = .25, X0 = place.bounds[0], Z0 = place.bounds[2], nx = Math.ceil((place.bounds[1] - X0) / st) + 1, nz = Math.ceil((place.bounds[3] - Z0) / st) + 1, id = (i, j) => j * nx + i, open = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && inWalk(X0 + i * st, Z0 + j * st, .16), nearest = (p) => { let r = [0, 0], m = 1e9; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (open(i, j)) { const d = hypot(X0 + i * st - p[0], Z0 + j * st - p[1]); if (d < m) { m = d; r = [i, j]; } } return r; };
    const from = nearest(s), to = nearest(e), prev = new Map([[id(...from), -1]]); let q = [from]; while (q.length && !prev.has(id(...to))) { const n = []; for (const [i, j] of q) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a2 = i + di, b2 = j + dj; if (open(a2, b2) && !prev.has(id(a2, b2))) { prev.set(id(a2, b2), id(i, j)); n.push([a2, b2]); } } q = n; }
    if (!prev.has(id(...to))) return [s, e]; const p = []; for (let c = id(...to); c !== -1; c = prev.get(c)) p.unshift([X0 + (c % nx) * st, Z0 + Math.floor(c / nx) * st]); const pts = [s, ...p.slice(1, -1), e], out = [s]; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !ok(pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out;
  };
  const cue = (name, t, vol = 1) => { if (name && t >= T0 - .3 && t < T1) k.cues.push({ name, at: max(0, t), vol }); };
  const put = (id, p, t) => { pos[id] = { x: p.x, z: p.z, yaw: p.yaw ?? pos[id]?.yaw ?? 0, y: p.y ?? 0 }; A[id].mv.push({ t, a: t, b: t, pts: [[p.x, p.z]], len: 0, y: p.y ?? 0 }); A[id].yw.push({ t, yaw: pos[id].yaw, snap: 1 }); };
  const look = (id, t, yaw) => { if (abs(wrap(yaw - pos[id].yaw)) < .06) return; A[id].yw.push({ t, yaw }); pos[id].yaw = yaw; };
  /** Faces another point, opened a little toward the audience, as actors do. */
  const cheat = (from, to, much = .3) => { const y = facing(from, to), c = wrap(-y); return y + cl(c, -1.2, 1.2) * (abs(c) > 2.4 ? .12 : much); };
  const setPost = (id, t, kind, o = {}) => { posture[id] = { kind, ...o }; A[id].post.push({ t, kind, ...o }); };
  const rise = (id, t) => { const p = posture[id]; if (!p || p.kind === "stand") return t; setPost(id, t, "stand"); if (p.seat) { const s = p.front ?? p.seat; A[id].mv.push({ t, a: t, b: t + .45, pts: [[pos[id].x, pos[id].z], [s.x, s.z]], len: 0, slide: 1, y: 0 }); pos[id] = { ...pos[id], x: s.x, z: s.z, y: 0 }; } cue("cine_flutter_lo", t, .25); return t + .5; };
  /** Walks to a point. by: the moment the walker must have arrived, when the action needs it on a word. */
  /** A place to stop that is not inside somebody else. */
  const apart = (to, id) => { let p = to; for (let n = 0; n < 3; n++) { const o = Object.keys(pos).find((q) => q !== id && seen[q] && A[q] && hypot(pos[q].x - p.x, pos[q].z - p.z) < .06 + A[q].headR + A[id].headR); if (!o) break; const c = pos[o], need = .1 + A[o].headR + A[id].headR, from = hypot(p.x - c.x, p.z - c.z) > .05 ? p : pos[id], b = atan2(from.x - c.x, from.z - c.z); let best = null; for (const d of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, PI]) { const r = { ...p, x: c.x + sin(b + d) * need, z: c.z + cos(b + d) * need }; if (inWalk(r.x, r.z, .05) && !Object.keys(pos).some((q) => q !== id && q !== o && seen[q] && hypot(pos[q].x - r.x, pos[q].z - r.z) < .06 + A[q].headR + A[id].headR)) { best = r; break; } } p = best ?? { ...p, x: c.x + sin(b) * need, z: c.z + cos(b) * need }; } return p; };
  const walk = (id, to, t, { gait = "go", by, yaw, close } = {}) => {
    if (!close && seen[id] !== 0 && !to.out) {
      if (film.life && !to.vehicle) to = clearMark(to, inWalk);
      to = apart(to, id);
    }
    const d = dist(pos[id], to), sz = A[id].size; let t0 = max(t, free[id] ?? T0); if (d < .16) { if (yaw !== undefined) look(id, max(t0, (by ?? t0) - .4), yaw); return max(t0, by ?? t0); }
    if (by !== undefined) t0 = max(T0, free[id] ?? T0, by - d / (1.7 * sz) - .1); t0 = rise(id, t0); const pts = route(pos[id], to, id), len = pts.slice(1).reduce((n, p, i) => n + hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0), v = { go: 1.75, run: 3.8, sneak: .95, exit: 1.9 }[gait] * (.55 + .45 * sz); let D = len / v + .15, run = gait === "run"; if (by !== undefined && t0 + D > by) { D = max(len / 4.2 + .1, by - t0); run ||= len / D > 2.4; }
    const stride = (run ? .95 : gait === "sneak" ? .4 : .58) * sz * (A[id].pet ? .7 : 1), n = max(1, Math.round(len / stride)); A[id].mv.push({ t: t0, a: t0, b: t0 + D, pts, len, n, run, sneak: gait === "sneak", y: 0 });
    const end = pts[pts.length - 1], pr = pts[pts.length - 2], y1 = atan2(end[0] - pr[0], end[1] - pr[1]); pos[id] = { x: end[0], z: end[1], yaw: y1, y: 0 }; A[id].yw.push({ t: t0 + D - .02, yaw: y1, snap: 1 }); if (yaw !== undefined) look(id, t0 + D - .12, yaw);
    for (let i = 0; i < n; i++) cue(A[id].pet ? "cine_tap_hi" : STEP[place.floor], t0 + D * (i + .8) / n, (run ? .34 : gait === "sneak" ? .08 : .2) * min(1.2, sz)); free[id] = t0 + D; return t0 + D;
  };
  const beside = (id, other, gap) => { const o = pos[other], m = pos[id]; let dx = m.x - o.x, dz = m.z - o.z, d = hypot(dx, dz); if (d < .1) { dx = 1; dz = .2; d = 1.02; } const w = gap ?? .28 + A[id].headR + A[other].headR; if (posture[other]?.kind === "sit" || posture[other]?.kind === "lie") { const s = posture[other].front ?? o; dx = m.x - s.x; dz = m.z - s.z; d = hypot(dx, dz) || 1; return { x: s.x + dx / d * min(d, .35), z: s.z + dz / d * min(d, .35) }; } let p = { x: o.x + dx / d * w, z: o.z + dz / d * w }; if (!inWalk(p.x, p.z, .1)) for (const a of [.6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6]) { const q = atan2(dx, dz) + a, r = { x: o.x + sin(q) * w, z: o.z + cos(q) * w }; if (inWalk(r.x, r.z, .1)) { p = r; break; } } return p; };
  const clip = (id, a, b, name, o = {}) => { A[id].clips.push({ t: a, a, b, name, ...o }); };
  const seatOf = (name, id) => { const n = clean(name), all2 = Object.entries(place.spots).filter(([, s]) => s.seats || s.bed), hit = spotNamed(name, id), pick = (s) => s?.seats?.find((q) => !q.by || q.by === id); let s = pick(hit); if (!s && !n.match(/floor|ground/)) { const l = all2.map(([, s]) => ({ s: pick(s), f: s })).filter((q) => q.s).sort((x, y) => dist(x.s, pos[id]) - dist(y.s, pos[id])); s = !hit || !hit.seats ? l[0]?.s : l[0]?.s; } if (s) { for (const [, q] of all2) q.seats?.forEach((r) => { if (r.by === id) delete r.by; }); s.by = id; } return s; };
  const topFor = (name, id) => { const n = clean(name).replace(/^behind /, ""), t = place.tops[n] ?? place.tops[n.replace(/\s+/g, "_")] ?? place.tops[Object.keys(place.tops).find((q) => n.includes(q) || q.includes(n))]; return t; };
  const slot = (t) => { const i = t.n++, x = [0, -.3, .3, -.15, .15, -.42, .42][i % 7] * t.w, z = (i % 2 ? .12 : -.04) * t.d + .1 * t.d, c = cos(t.yaw), n = sin(t.yaw); return { x: t.x + c * x + n * z, y: t.y, z: t.z - n * x + c * z }; };
  const lay = (it, name, id, t, from, event) => { const top = topFor(name ?? "", id); let p; if (top) {
    const user = film.life && (writing.find((a) => a.id === it.id) ?? shots.flatMap((s) => s.acts).find((a) =>
      (a.what === it.id || cues.basins.get(a) === it.id) && ["pick", "carry", "put", "write", "snatch", "open", "use"].includes(a.do)));
    if (film.life && event) {
      const previous = it.groups?.at(-1);
      if (previous) previous.end = t;
      p = placeGroup(g, it, film.props[it.id], event.p, event.s, top, shots, t);
      if (!p && event.p.copies > 1) note("Leave more room for " + it.id + " or use fewer copies.");
    }
    p ??= film.life ? restingPlace(top, it, items, pos[id ?? user?.who]) : slot(top);
  } else { const s = spotNamed(name ?? "floor", id) ?? place.spots.center; p = { x: s.piece ? s.x - sin(s.yaw) * -.0 : s.x, y: 0, z: s.z }; if (!from && Object.keys(pos).some((q) => seen[q] && hypot(pos[q].x - p.x, pos[q].z - p.z) < .5)) p.x += .75;
    if (film.life && event && !from) {
      const motion = floor.find((e) => e.what === it.id && e.shot === event.s.i);
      floorMark(p, it, items, pos[motion?.wearer], motion);
    }
  } it.where = p; it.st.push({ t, type: "at", ...p, yaw: film.life && top ? top.yaw : (id && pos[id] ? pos[id].yaw * .15 : .15), from }); it.by = null; return p; };
  const hand = (it, id, t, quick) => {
    if (it.by && A[it.by] && !it.st.at(-1)?.left) A[it.by].hold.push({ t, what: null });
    const left = film.life && (it.cord || Object.values(items).some((other) => other !== it && other.by === id && !other.st.at(-1)?.left));
    it.st.push({ t, type: "hand", who: id, quick, left });
    it.by = id;
    if (film.life) it.pocket = null;
    if (!left) A[id].hold.push({ t, what: it.id });
  };
  const held = (id) => Object.values(items).find((i) => i.by === id);
  const point = (name, t) => { if (A[name]) return { who: name }; if (items[name]) return { item: name }; const s = spotNamed(name); return s ? { p: s.piece ? [s.cx, min(1.7, s.h * .8), s.cz] : [s.x, 1.2, s.z], s } : null; };
  const ground = (n) => (A[n] ? pos[n] : items[n] ? items[n].by ? pos[items[n].by] : items[n].mounted && items[n].anim.contact ? items[n].anim.contact() : items[n].where : (() => { const s = spotNamed(n); return s ? { x: s.cx ?? s.x, z: s.cz ?? s.z } : null; })());
  const gaze = (id, t, name) => { const q = point(name); if (q && name !== id) A[id].gaze.push({ t, ...q }); };
  const others = (id, t) => Object.keys(pos).filter((q) => q !== id && seen[q]);

  // ── the acts, in the order they are spoken
  const acts = shots.flatMap((s) => [
    ...(s.cast ?? []).map((c, i) => ({ t: s.start, first: 1, c, s, i })), ...(s.props ?? []).map((p) => ({ t: s.start, first: film.life && countOnSurface(p, s, film.props[p.what]) > 1 ? 1.5 : 2, p, s })),
    ...(film.life ? s.acts.concat(freeHands(s, items)) : s.acts).map((a, i) => { const t = (s.at[a.on] ?? s.start) + cl(a.after ?? 0, -2, 6); return { t: cl(t, s.start, s.end - .1), a, s, i }; })]).sort((x, y) => x.t - y.t || (x.first ?? 9) - (y.first ?? 9) || x.i - y.i);
  const show = (id, t, on = 1) => { seen[id] = on; A[id].vis.push({ t, on }); };
  // who walks in during a shot is not in the room before
  const lateIn = (who, s) => { const a = s.acts.filter((q) => q.who === who).sort((x, y) => (s.at[x.on] + (x.after ?? 0)) - (s.at[y.on] + (y.after ?? 0)))[0]; return a?.do === "enter"; };
  for (const e of acts) {
    if (e.c) { const { who, face, mood, holds } = e.c; if (!A[who]) continue; const late = !seen[who] && lateIn(who, e.s) && place.spots.outside, where = late ? "outside" : e.c.at, meal = film.life && !e.c.pose && face && place.tops[face] && e.s.acts.some((a) => a.who === who && a.do === "eat") &&
        /\b(sits|seated|sitting)\b/i.test(e.s.story) && Object.values(place.spots).some((p) => p.seats?.some((s) => dist(s, place.tops[face]) < 1.34)),
        pose = late ? null : meal ? "sit" : e.c.pose;
      const target = clean(where), other = A[target] && pos[target];
      const fixed = platform && platform.what === where ? platform.spot(who) : spotNamed(where, who);
      // Actors enter before loose props are laid out. Use the prop's planned
      // mark in this shot, or its actual location if it is already on stage.
      const prop = film.life && !fixed && items[target];
      const mark = prop && e.s.props?.find((v) => v.what === target);
      const anchor = other || (prop && (mark ? spotNamed(mark.at, who) : ground(target)));
      let near;
      if (other && pos[who]) near = beside(who, target);
      else if (anchor) {
        const gap = A[who].headR + (other ? .28 + A[target].headR : .12 + prop.r);
        near = adjacentMark(anchor, gap, (x, z) => inWalk(x, z) && Object.keys(pos).every((id) =>
          id === who || !seen[id] || hypot(x - pos[id].x, z - pos[id].z) >= .12 + A[id].headR + A[who].headR));
      }
      const s = near ?? fixed ?? (anchor || (note(`"${where}" is not a place in this set.`), place.spots.center));
      let p = near ? { ...near, yaw: 0 } : s;
      if (seen[who] && pos[who] && hypot(pos[who].x - p.x, pos[who].z - p.z) < .7 && !pose) { if (mood) A[who].mood.push([e.t, mood]); continue; }
      pos[who] ??= { x: p.x, z: p.z, yaw: 0 }; const outside = s.out; if (A[who].pet && s.piece && !near) p = { ...s, x: s.x - 1.5 * cos(s.yaw), z: s.z + 1.5 * sin(s.yaw) + .2, yaw: .8 }; if (!near) p = clearOf(p, who);
      if (film.life && !outside && !near && !pose && !s.vehicle && where !== platform?.what) {
        p = clearMark(p, inWalk);
        const host = e.s.cast.find((a) => a.who === face && a.pose === "lie");
        const bed = host && spotNamed(host.at, host.who)?.bed;
        const besideBed = bed && e.s.acts.some((a) => a.who === who && a.to === face && a.on === "start" && ["kneel", "lean_in"].includes(a.do));
        if (besideBed) p = bedside(bed, inWalk) ?? p;
      }
      if (!outside && !near && !inWalk(p.x, p.z, .05)) p = { ...p, x: cl(p.x, place.bounds[0], place.bounds[1]), z: cl(p.z, place.bounds[2], place.bounds[3]) }; posture[who] = null; setPost(who, e.t, "stand"); put(who, p, e.t); show(who, e.t, outside ? 0 : 1); free[who] = e.t; A[who].mood.push([e.t, mood ?? "happy"]);
      if (pose === "sit") { const q = seatOf(where, who); if (q) { const f = { x: q.x + sin(q.yaw) * .55, z: q.z + cos(q.yaw) * .55 }; put(who, film.life ? onSeat(q) : q, e.t); setPost(who, e.t, "sit", { seat: q, front: film.life ? stepFrom(q, f, inWalk) : f, snap: 1 }); } else setPost(who, e.t, "kneel", { snap: 1 }); } if (pose === "lie") { const b = spotNamed(where, who)?.bed;
        const sideBySide = film.life && sharingCover(e.s);
        const sharedTop = sideBySide && e.s.cast.find((c) => c.pose === "lie" && place.tops[clean(c.at)]);
        const under = film.life && !b && underTable(e.s, e.c, place.tops[clean(sharedTop?.at ?? where)], A[who]);
        if (under) put(who, under, e.t);
        else if (film.life) A[who].quilt ??= coverSleeper(A[who], e.s);
        if (b) put(who, { x: b.x, z: b.z, yaw: b.yaw }, e.t); setPost(who, e.t, "lie", { under, bed: b, snap: 1, front: b && { x: s.x, z: s.z }, seat: b }); } if (pose === "kneel") setPost(who, e.t, "kneel", { snap: 1 });
      if (!["sit", "lie"].includes(pose)) e.face = face; if (holds && items[holds]) {
        const it = items[holds];
        hand(it, who, e.t, 1);
        if (it.bowl && pose === "sit") it.st.at(-1).served = tableService(place, pos[who], it, e.s);
      }
      e.s.placed = [...(e.s.placed ?? []), [who, face, e.t, pose]]; continue; }
    if (e.p) { const it = items[e.p.what]; if (!it) continue;
      if (film.life && place.window && film.props[it.id].parts && inWindow(place, it, e.p.at, e.s, k.control)) continue;
      if (it.platform) { it.st.push({ t: e.t, type: "at", ...place.spots[it.id] }); continue; } if (A[clean(e.p.at)]) hand(it, clean(e.p.at), e.t, 1); else lay(it, e.p.at, null, e.t, undefined, e); continue; }
    // once everyone stands where the shot begins, they turn to whom they are with
    settle(e.s);
    act(e.a, e.t, e.s);
  }
  shots.forEach(settle);
  function settle(s) { if (s.done) return; s.done = 1; for (const [who, face, t, pose] of s.placed ?? []) { if (pose === "lie") continue;
    const sitting = pose === "sit";
    if (sitting && (!film.life || !face)) continue;
    let p = face && ground(clean(face));
    if (sitting && p && A[face]) gaze(who, t, face); const o = others(who); if (!face && o.length) p = pos[o.sort((a, b) => dist(pos[a], pos[who]) - dist(pos[b], pos[who]))[0]]; const y = face === "front" || face === "camera" ? 0 : p ? cheat(pos[who], p) : pos[who].yaw * .35; const seat = posture[who]?.seat;
    const yaw = sitting && seat && !seat.swivel ? seat.yaw + cl(wrap(y - seat.yaw), -.46, .46) : y;
    A[who].yw.push({ t, yaw, snap: 1 }); pos[who].yaw = yaw; } }
  function act(a, t, s) {
    const id = a.who, me = A[id]; if (!me) return; if (!pos[id]) { put(id, place.spots.center, s.start); setPost(id, s.start, "stand"); show(id, s.start); free[id] = s.start; me.mood.push([s.start, "happy"]); }
    const to = clean(a.to), who2 = A[to] && to !== id ? to : null, it = items[a.what] ?? (["give", "show", "drop", "throw", "put", "eat", "drink", "read", "look_at", "use", "open", "close", "carry", "write"].includes(a.do) ? held(id) : null); if (a.mood) me.mood.push([max(s.start, t - .1), a.mood]);
    if (!seen[id] && !["enter"].includes(a.do)) show(id, t); if (who2 && !pos[who2]) { put(who2, clearOf(place.spots.right, who2), s.start); setPost(who2, s.start, "stand"); show(who2, s.start); free[who2] = s.start; A[who2].mood.push([s.start, "happy"]); }
    const target = a.to ? ground(to) : null, faceTo = (tt = t) => { if (target && !["sit", "lie"].includes(posture[id]?.kind)) look(id, tt - .15, cheat(pos[id], target)); if (a.to) gaze(id, tt - .2, to); }, len = CLIPS[a.do]?.[0] ?? 1.4;
    const reach = (p, tc, side = 1, o = {}) => clip(id, tc - .42, tc + .4, "@reach", { p, tc, low: p[1] < me.hip * .9 ? cl((me.hip * .95 - p[1]) / me.hip, 0, 1) : 0, ...o });
    switch (a.do) {
      case "go": case "run": case "sneak": {
        const bed = film.life && who2 && posture[who2]?.bed;
        const visit = bed && bedside(bed, inWalk);
        const s0 = visit || (who2 ? { ...beside(id, who2), yaw: undefined } : a.to ? spotNamed(to, id) : null); if (!s0) { note(`"${a.to}" is not a place in this set.`); clip(id, t, t + 1, "look_around"); break; } const p = who2 ? s0 : clearOf(s0, id), end = walk(id, p, t, { gait: a.do, yaw: visit?.yaw ?? (who2 ? cheat(p, pos[who2]) : s0.yaw === undefined ? undefined : s0.piece ? s0.yaw : s0.yaw * .5) }); if (a.to) gaze(id, t, to); if (who2) gaze(who2, t + .3, id); if (s0.y) A[id].mv.push({ t: end, a: end, b: end + .3, pts: [[p.x, p.z]], len: 0, y: s0.y, hop: 1 }); break; }
      case "enter": if (seen[id]) { const p = who2 ? beside(id, who2) : a.to ? clearOf(spotNamed(to, id) ?? pos[id], id) : pos[id]; walk(id, p, t, { yaw: who2 ? cheat(p, pos[who2]) : undefined }); break; } { const o = place.spots.outside, d = place.spots.door; put(id, o, t); setPost(id, t, "stand"); show(id, t); free[id] = t; if (place.indoor) { useDoor("door", t - .1, t + 1.3); } walk(id, d, t); const p = who2 ? beside(id, who2) : clearOf(spotNamed(to || "right", id) ?? place.spots.right, id); walk(id, p, t, { yaw: who2 ? cheat(p, pos[who2]) : cheat(p, others(id).length ? pos[others(id)[0]] : { x: 0, z: 2 }) }); for (const q of others(id)) gaze(q, t + .35, id); break; }
      case "exit": { const d = place.spots.door, o = place.spots.outside, a1 = walk(id, d, t, { gait: "exit" }); if (place.indoor) useDoor("door", a1 - .35, a1 + 1); const a2 = walk(id, o, a1); show(id, a2, 0); break; }
      case "sit": { const q = seatOf(a.to ?? "", id); if (!q) { setPost(id, t, "kneel"); break; } const front = { x: q.x + sin(q.yaw) * (.5 + (q.legs ?? .3) * .3), z: q.z + cos(q.yaw) * (.5 + (q.legs ?? .3) * .3) }, f = film.life ? stepFrom(q, front, inWalk) : front, end = walk(id, f, t, { yaw: q.yaw }); setPost(id, end, "sit", { seat: q, front: f }); me.mv.push({ t: end, a: end, b: end + .5, pts: [[f.x, f.z], [q.x, q.z]], len: 0, slide: 1, y: 0 }); pos[id] = { ...q, y: 0 }; me.yw.push({ t: end, yaw: q.yaw }); cue("cine_flutter_lo", end + .4, .4); free[id] = end + .55; break; }
      case "stand": free[id] = rise(id, t); break;
      case "kneel": {
        const start = max(t, free[id] ?? 0);
        const before = posture[id];
        const seat = film.life && !me.pet && before?.kind === "sit" && before.seat;
        const support = seat && a.to && spotNamed(to, id);
        if (support?.bed && support.seats?.includes(seat)) {
          const mark = mattressMark(seat, support.bed);
          const end = start + .86;
          me.mv.push({ t: start + .3, a: start + .3, b: end, slide: 1, len: 0,
            pts: [[seat.x, seat.z], [mark.x, mark.z]], y: 0 });
          Object.assign(pos[id], mark);
          setPost(id, start, "kneel", { seat, front: before.front, tucked: true });
          free[id] = end;
          break;
        }
        const at = seat ? rise(id, start) : start;
        setPost(id, at, "kneel");
        if (a.to) faceTo(at);
        break;
      }
      case "lie": {
        const s0 = a.to ? spotNamed(to, id) : null, b = s0?.bed;
        const seat = film.life && posture[id]?.kind === "sit" && posture[id].seat;
        if (b && seat && s0.seats?.includes(seat)) {
          const start = max(free[id] ?? t, t), end = start + 1.19;
          me.mv.push({ t: start, a: start, b: end, pts: [[seat.x, seat.z], [b.x, b.z]], len: 0,
            rest: { seat: { ...seat, yaw: pos[id].yaw }, bed: b }, y: 0 });
          me.yw.push({ t: end, yaw: b.yaw, snap: 1 });
          pos[id] = { x: b.x, z: b.z, yaw: b.yaw, y: 0 };
          setPost(id, start, "lie", { bed: b, seat: b, front: { x: s0.x, z: s0.z }, end });
          cue("cine_flutter_lo", start + .43, .45);
          free[id] = end;
          break;
        }
        let end = t; if (b) { end = walk(id, s0, t, {}); me.mv.push({ t: end, a: end, b: end + .6, pts: [[pos[id].x, pos[id].z], [b.x, b.z]], len: 0, slide: 1, y: 0 }); pos[id] = { x: b.x, z: b.z, yaw: b.yaw, y: 0 }; me.yw.push({ t: end, yaw: b.yaw }); } setPost(id, end, "lie", { bed: b, seat: b, front: b && { x: s0.x, z: s0.z } }); cue("cine_flutter_lo", end + .4, .5); free[id] = end + .7; break; }
      case "fall": { rise(id, t); setPost(id, t, "fall"); if (it && it.by === id) loose(it, id, t + .1); cue("cine_slide_mid", t, .35); cue("cine_thud_lo", t + .42, .9); k.kick(t + .42, .8); free[id] = t + .7; for (const q of others(id)) gaze(q, t + .1, id); break; }
      case "turn": if (target) { rise0(id, t); look(id, t, cheat(pos[id], target, .15)); gaze(id, t, to); } else look(id, t, to === "front" ? 0 : pos[id].yaw + PI * .9); cue("cine_flutter_hi", t, .15); break;
      case "pick": case "carry": { if (!it) break; if (it.by === id) { break; } if (film.life && it.pocket === id) {
        const at = max(t, free[id] ?? T0);
        hand(it, id, at);
        (me.pockets ??= []).push({ t: at, left: it.st.at(-1).left, take: true });
        cue(it.snd, at, .35);
        free[id] = at + .23;
        break;
      } if (it.by) { take(id, it.by, it, t, 0); break; } if (!it.where) lay(it, a.to ?? to, null, s.start); const p = it.where, d = dist(pos[id], p), R = .42 + me.wide * .5; let q = pos[id]; if (d > me.reach * .8 + .1 && !(film.life && posture[id]?.kind === "sit" && d < me.reach + .11)) { const top = topFor(a.to ?? "", id) ?? Object.values(place.tops).find((z) => abs(z.y - p.y) < .02 && hypot(z.x - p.x, z.z - p.z) < 1.6), dir = p.y > .1 && top ? nearSide(id, p) : { x: pos[id].x - p.x, z: pos[id].z - p.z }, n = hypot(dir.x, dir.z) || 1; q = p.y > .1 && top ? dir.at : { x: p.x + dir.x / n * R, z: p.z + dir.z / n * R }; } const end = walk(id, q, t, { by: t, yaw: facing(q, p) }); reach([p.x, p.y + it.low * .6 + .04, p.z], end); hand(it, id, end); gaze(id, end - .6, it.id); cue("cine_tap_hi", end, .35); free[id] = end + .3; break; }
      case "put": { if (!it || it.by !== id) { note(`${id} cannot put ${a.what ?? "anything"} down: it is not in their hands.`); break; } if (film.life && !me.pet && a.to === id) {
        const at = max(t, free[id] ?? T0);
        stow(it, me, at, a.collar);
        cue("cine_flutter_hi", at, .31);
        free[id] = at + .25;
        break;
      }
        const served = it.st.at(-1)?.served;
        if (served && served.top === topFor(a.to, id)) {
          const { x, y, z } = served;
          it.where = { x, y, z };
          it.st.push({ t, type: "at", x, y, z, yaw: served.yaw(t), quick: 1 });
          me.hold.push({ t, what: null });
          it.by = null;
          cue(it.snd, t, .29);
          break;
        }
        const top = topFor(a.to ?? "", id), sp = a.to ? spotNamed(to, id) : null; let end = max(t, free[id] ?? t), p; if (top) { const q = nearSide(id, top); end = walk(id, dist(pos[id], top) > me.reach + .55 ? q.at : pos[id], t, { by: t }); look(id, end - .3, facing(pos[id], top)); } else if (sp && a.to && !/floor|ground/.test(a.to)) end = walk(id, { x: sp.x, z: sp.z }, t, { by: t }); if (top) {
        const basin = cues && items[cues.basins.get(a)];
        p = basin?.where ? { ...basin.where, y: basin.where.y + .147 * basin.inner.scale.x, tilt: -.79 } : film.life ? restingPlace(top, it, items, pos[id]) : slot(top);
        const d = hypot(p.x - pos[id].x, p.z - pos[id].z), m = me.reach * 1.05; if (d > m && !film.life) { p.x = pos[id].x + (p.x - pos[id].x) * m / d; p.z = pos[id].z + (p.z - pos[id].z) * m / d; const hx = top.w / 2 + .1; } it.where = p; it.st.push({ t: end, type: "at", ...p, yaw: pos[id].yaw + PI * 0 }); me.hold.push({ t: end, what: null }); it.by = null; } else { me.hold.push({ t: end, what: null }); p = lay(it, "floor", id, end, 1); } reach([p.x, p.y + it.low, p.z], end); gaze(id, end - .4, it.id); cue(it.snd, end, .6); free[id] = end + .35; break; }
      case "give": { if (!it) { note(`${id} has nothing to give.`); break; } if (it.by !== id) { if (it.by && it.by !== who2) take(id, it.by, it, t - 1.2, 0); else hand(it, id, max(s.start, t - .6), 1); } if (who2) take(who2, id, it, t, 1); break; }
      case "take": case "snatch": { if (!it) break; const from = it.by ?? who2; if (it.by && it.by !== id) take(id, it.by, it, t, 0, a.do === "snatch"); else if (it.by !== id) act({ ...a, do: "pick" }, t, s); if (from && A[from] && a.do === "snatch") clip(from, t + .1, t + 1.2, "gasp"); break; }
      case "drop": if (!it || it.by !== id) note(`${id} cannot drop ${a.what ?? "anything"}: it is not in their hands.`); if (it && it.by === id) { loose(it, id, t); gaze(id, t + .15, it.id); } break;
      case "throw": {
        const clothTop = it?.anim?.fabric === "sheet" && a.to && topFor(a.to, id);
        if (clothTop && it.by === id && !who2) {
          faceTo();
          const duration = cl(.52 + .14 * dist(pos[id], clothTop), .58, 1.13);
          clip(id, t - .38, t + .36, "@throw");
          spreadOver(it, id, clothTop, t, duration);
          me.hold.push({ t, what: null });
          cue("cine_flutter_lo", t, .68);
          cue(it.snd, t + duration, .51);
          break;
        }
        // A sheet fed to a fire stays within the hot surface. Sending it
        // on a catch trajectory would put the camera through the cabinet.
        if (cues && cues.fires.has(a) && it?.by === id) {
          const hob = place.spots.stove ?? place.spots.fireplace;
          if (hob) {
            const yaw = hob.yaw ?? PI;
            const p = { x: hob.cx ?? hob.x + sin(yaw) * .47, z: hob.cz ?? hob.z + cos(yaw) * .47,
              y: (place.tops.stove?.y ?? place.tops.kitchen?.y ?? .93) + .025, tilt: -1.44 };
            it.where = p;
            it.st.push({ t, type: "at", ...p, yaw: yaw + PI });
            me.hold.push({ t, what: null });
            it.by = null;
            gaze(id, t - .22, it.id);
            reach([p.x, p.y + .09, p.z], t);
            cue("cine_paper_mid", t, .52);
            break;
          }
        }
        if (!it || it.by !== id) { note(`${id} cannot throw ${a.what ?? "anything"}: it is not in their hands.`); break; } faceTo(); clip(id, t - .45, t + .4, "@throw"); cue("cine_whoosh_hi", t - .06, .5); me.hold.push({ t, what: null }); it.by = null; const to2 = who2 ? { who: who2 } : { p: target ?? { x: pos[id].x + sin(pos[id].yaw) * 2, z: pos[id].z + cos(pos[id].yaw) * 2 } }, D = .55 + .1 * (target ? dist(pos[id], target) : 2); it.st.push({ t, type: "arc", from: id, D, ...to2, low: it.low }); if (who2) { clip(who2, t + D - .5, t + D + .3, "@catch", { item: it.id }); gaze(who2, t - .2, it.id); it.st.push({ t: t + D, type: "hand", who: who2, quick: 1 }); it.by = who2; A[who2].hold.push({ t: t + D, what: it.id }); cue("cine_tap_mid", t + D, .7); } else { it.where = { x: to2.p.x, y: 0, z: to2.p.z }; it.st.push({ t: t + D, type: "at", ...it.where, yaw: 1 }); cue(it.snd, t + D, .9); } gaze(id, t, it.id); break; }
      case "hug": { if (!who2) break; const end = walk(id, beside(id, who2, (me.headR + A[who2].headR) * .94), t, { by: t, close: 1 }); look(id, end - .2, cheat(pos[id], pos[who2], .22)); look(who2, end - .3, cheat(pos[who2], pos[id], .22)); for (const q of [id, who2]) { clip(q, end - .35, end + 2.4, "@hug", { with: q === id ? who2 : id }); free[q] = max(free[q] ?? 0, end + 1.6); } cue("cine_flutter_lo", end, .6); break; }
      case "shake": case "highfive": { if (!who2) break; const end = walk(id, beside(id, who2, .2 + me.headR + A[who2].headR), t, { by: t }); look(id, end - .25, cheat(pos[id], pos[who2], .15)); look(who2, end - .25, cheat(pos[who2], pos[id], .15)); for (const q of [id, who2]) { clip(q, end - .4, end + (a.do === "shake" ? 1.3 : .35), "@meet", { with: q === id ? who2 : id, tc: end, up: a.do === "highfive", pump: a.do === "shake" }); gaze(q, end - .5, q === id ? who2 : id); } cue(a.do === "shake" ? "cine_tap_lo" : "cine_hit_hi", end, .7); free[id] = end + .4; break; }
      case "pat": case "whisper": { if (!who2) break; const end = walk(id, beside(id, who2, .08 + me.headR + A[who2].headR), t, { by: t }); look(id, end - .2, facing(pos[id], pos[who2])); clip(id, end - .3, end + 1.5, a.do === "pat" ? "@pat" : "whisper", { with: who2, tc: end }); gaze(id, end - .3, who2); if (a.do === "pat") for (const q of [0, .4, .8]) cue("cine_tap_lo", end + q, .3); free[id] = end + .6; break; }
      case "point": faceTo(); clip(id, t - .15, t + 1.8, "@point", { ...(a.to ? point(to) : { p: [pos[id].x + sin(pos[id].yaw) * 3, 1.2, pos[id].z + cos(pos[id].yaw) * 3] }) }); if (a.to) for (const q of others(id)) if (q !== to) gaze(q, t + .35, to); cue("cine_flutter_hi", t, .2); break;
      case "open": case "close": case "use": { const n = a.what && (!items[a.what] || it?.mounted) ? clean(a.what) : a.to ? to : null, key = n && (place.uses[n] ? n : place.uses[n?.replace(/\s+/g, "_")] ? n.replace(/\s+/g, "_") : null); if (key) { const sp = place.spots[key]; let end = t; if (sp && !sp.vehicle) { end = walk(id, sp, t, { by: t, yaw: sp.yaw });
        const target = items[key]?.mounted && items[key].anim.contact;
        if (target) {
          const action = s.effects?.find((e) => e.what === key && e.work !== undefined && Math.abs(s.at[e.on] - t) < .5);
          const release = action ? s.at[action.on] + Math.min(2, action.duration ?? .48) : end + .52;
          (me.operations ??= []).push({ at: end, until: Math.max(end + .39, release) + .1, target });
          gaze(id, end - .23, key);
        } else clip(id, end - .4, end + .5, "@point", { p: sp.contact ?? [sp.cx ?? sp.x + sin(sp.yaw) * .5, me.hip + .25, sp.cz ?? sp.z + cos(sp.yaw) * .5], flat: 1 }); } useDoor(key, end, a.do === "close" ? end : 1e9, a.do === "close"); } else if (it) { it.uses.push({ t, off: a.do === "close" }); clip(id, t - .2, t + 1.6, "look_at"); gaze(id, t, it.id); cue(it.anim ? "cine_click_mid" : "cine_paper_mid", t, .6); } else { faceTo(); clip(id, t - .1, t + 1.6, "type"); cue("cine_click_mid", t, .6); } break; }
      default: { const c = CLIPS[a.do]; if (!c) break; if (a.to) faceTo(); if (["push", "pull", "knock"].includes(a.do) && a.to && target && !who2) { const sp = spotNamed(to, id); if (sp) t = walk(id, sp, t, { by: t, yaw: sp.yaw }); } if (["write", "type", "cook", "play"].includes(a.do) && a.to) { const sp = spotNamed(to, id); if (sp && !["sit"].includes(posture[id]?.kind)) t = walk(id, sp, t, { by: t, yaw: sp.yaw }); } if (["read", "eat", "drink", "look_at", "show", "sweep", "hammer", "phone", "play", "write"].includes(a.do) && it && !it.mounted && it.by !== id && !it.by) act({ ...a, do: "pick", mood: undefined, to: undefined }, max(s.start, t - .7), s);
        const D = c[0]; clip(id, t - .12, c[2] ? 1e9 : t + D, a.do, { ex: 1 }); if (NOISE[a.do]) { const [n, v, f] = NOISE[a.do], L = c[2] ? min(s.end - t, 6) : D; for (const q of f(L)) cue(n, t + q, v); } if (["gasp", "jump", "stomp", "cheer", "laugh", "stumble"].includes(a.do)) { if (a.do === "gasp" || a.do === "stumble") k.kick(t, .25); for (const q of others(id)) gaze(q, t + .2, id); } if (["read", "look_at"].includes(a.do) && it) gaze(id, t, it.id); }
    }
  }
  function rise0() {}
  function nearSide(id, p) { const o = Object.entries(place.spots).filter(([, s]) => s.piece && hypot(s.cx - p.x, s.cz - p.z) < 1.5).map(([, s]) => s).filter((s) => inWalk(s.x, s.z, .02)).sort((a, b) => dist(a, pos[id]) + hypot(a.x - p.x, a.z - p.z) * .8 - dist(b, pos[id]) - hypot(b.x - p.x, b.z - p.z) * .8)[0] ?? { x: p.x, z: p.z + .7 }; const c = cl((p.x - o.x), -.9, .9); const at = inWalk(o.x + c * abs(cos(o.yaw ?? 0)), o.z, .02) ? { x: o.x + c * abs(cos(o.yaw ?? 0)), z: o.z } : { x: o.x, z: o.z }; return { x: o.x - p.x, z: o.z - p.z, at }; }
  function useDoor(key, a, b, closing) { (place.used ??= {})[key] ??= []; place.used[key].push({ a, b, closing }); cue("cine_creak_hi", a, .5); if (b < 1e8) cue("cine_thud_mid", b + .35, .5); }
  /** One person takes a prop from another's hands, at the moment tc. giver walks when `gives`. */
  function take(id, from, it, t, gives, fast) {
    const patient = film.life && [id, from].find((q) => posture[q]?.bed);
    const visitor = patient && (patient === id ? from : id);
    const source = it.st.at(-1);
    const over = dist(pos[id], pos[from]) < 1.95 && [.3, .4, .5, .6, .7].some((u) => !inWalk(mix(pos[id].x, pos[from].x, u), mix(pos[id].z, pos[from].z, u), -.02)), walker = gives ? from : id, other = gives ? id : from, end = patient ? t : walk(walker, over || dist(pos[walker], pos[other]) < .5 + A[id].headR + A[from].headR ? pos[walker] : beside(walker, other, .2 + A[id].headR + A[from].headR), t, { by: t }); for (const [q, o] of [[id, from], [from, id]]) { if (!["sit", "lie"].includes(posture[q]?.kind)) look(q, end - .4, cheat(pos[q], pos[o], .18)); clip(q, end - (fast && q === id ? .24 : .5), end + (q === id ? .25 : .3), "@meet", { with: o, tc: end, item: it.id, give: q === from }); gaze(q, end - .7, it.id); gaze(q, end + .35, o); } hand(it, id, end);
    if (patient && source?.type === "hand" && !A[visitor].pet && !A[patient].pet)
      exchangeAtBed(A[patient], A[visitor], posture[patient].bed, pos[visitor], end, source, it.st.at(-1));
    cue(fast ? "cine_whoosh_hi" : "cine_flutter_hi", end - .1, fast ? .7 : .25); cue(it.snd, end, .35); free[id] = max(free[id] ?? 0, end + .3); free[from] = max(free[from] ?? 0, end + .2); }
  function loose(it, id, t) { A[id].hold.push({ t, what: null }); it.by = null; const w = { x: pos[id].x + sin(pos[id].yaw + .5) * .5, z: pos[id].z + cos(pos[id].yaw + .5) * .5 }; it.where = { ...w, y: 0 }; it.st.push({ t, type: "fall", from: id, ...w }); const h = A[id].hip + .1, f = Math.sqrt(2 * h / 9.8); cue(it.snd, t + f, 1); cue(it.snd, t + f + .34, .4); cue(it.snd, t + f + .52, .18); }

  // ── who is talking, and who listens
  const talk = all.filter((q) => q.b > T0 && q.a < T1); for (const q of talk) { if (!A[q.who]) continue; const o = Object.keys(A).filter((x) => x !== q.who); const near = o[0]; if (!A[q.who].gaze.some((e) => abs(e.t - q.a) < .8) && near) A[q.who].gaze.push({ t: q.a - .1, who: o.length > 1 ? talk.filter((z) => z.a < q.a && z.who !== q.who && A[z.who]).pop()?.who ?? near : near }); for (const x of o) { A[x].gaze.push({ t: q.a + .22, who: q.who }); if (q.b - q.a > 1.2) A[x].clips.push({ t: q.b - .45, a: q.b - .45, b: q.b + .5, name: "nod", soft: 1 }); } if (!A[q.who].clips.some((c) => c.b > q.a && c.a < q.b)) A[q.who].clips.push({ t: q.a - .1, a: q.a - .1, b: q.b, name: "talk", soft: 1 }); }
  for (const id in A) { const a = A[id]; for (const n of ["mv", "yw", "post", "clips", "vis", "gaze", "hold"]) a[n].sort((x, y) => x.t - y.t); a.mood.sort((x, y) => x[0] - y[0]); if (film.life) a.mood = beats(a.mood); if (!a.mv.length) { put(id, place.spots.center, T0); show(id, T0, 0); } }
  for (const i of Object.values(items)) i.st.sort((x, y) => x.t - y.t); k.voice = (who) => k.speak?.(who, k.frame) ?? 0;

  const roll = cues?.rolls?.length && onTrays(cues.rolls, items, k.control);
  const pens = writing?.length ? traceWriting(writing, items, film, A) : null;
  // ── one moment of the scene
  const along = (m, u) => { if (m.pts.length < 2) return [m.pts[0][0], m.pts[0][1], null]; const seg = m.pts.slice(1).map((p, i) => hypot(p[0] - m.pts[i][0], p[1] - m.pts[i][1])), L = seg.reduce((a, b) => a + b, 0) || 1; let d = u * L, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const a = m.pts[i], b = m.pts[i + 1], q = cl(d / (seg[i] || 1)); let y = atan2(b[0] - a[0], b[1] - a[1]); if (i + 1 < seg.length && seg[i] - d < .35) { const c = m.pts[i + 2], y2 = atan2(c[0] - b[0], c[1] - b[1]); y += wrap(y2 - y) * .5 * (1 - (seg[i] - d) / .35); } if (i > 0 && d < .35) { const z = m.pts[i - 1], y0 = atan2(a[0] - z[0], a[1] - z[1]); y += wrap(y0 - y) * .5 * (1 - d / .35); } return [mix(a[0], b[0], q), mix(a[1], b[1], q), y]; };
  const go = (p) => (p < .14 ? p * p / .28 : p > .86 ? .86 - (1 - p) ** 2 / .28 : p - .07) / .86; // gathers speed, then slows
  /** Where someone stands at t, from the plan alone (cameras use this too). */
  const pathPosition = (id, t) => { const a = A[id], m = last(a.mv, t) ?? a.mv[0]; let x, z, y = m.y ?? 0, yaw, walkP;
    if (m.rest && t < m.b) return recline(a, m.rest.seat, m.rest.bed, (t - m.a) / (m.b - m.a));
    if (t < m.b) { const p = cl((t - m.a) / (m.b - m.a)), u = m.slide ? S(0, 1, p) : m.len ? cl(go(p)) : 0; [x, z, yaw] = along(m, u); if (m.len) walkP = u * m.n; else yaw = null; if (m.hop) y = m.y * EASE.out(p); } else { const e = m.pts[m.pts.length - 1]; [x, z] = e; yaw = null; }
    if (yaw === null || yaw === undefined) { let i = -1; while (i + 1 < a.yw.length && a.yw[i + 1].t <= t) i++; const c = a.yw[max(0, i)]; yaw = c?.yaw ?? 0; if (c && !c.snap && i > 0) { let p = a.yw[i - 1].yaw; const D = .3 + .12 * abs(wrap(c.yaw - p)); yaw = p + wrap(c.yaw - p) * EASE.launch(cl((t - c.t) / D)); } } else { const u0 = cl((t - m.a) / .22), py = (() => { let q; for (const e of a.yw) if (e.t < m.a) q = e; return q?.yaw; })(); if (py !== undefined && u0 < 1) yaw = py + wrap(yaw - py) * S(0, 1, u0); }
    return { x, z, y, yaw, walk: walkP, run: walkP !== undefined && m.run, sneak: walkP !== undefined && m.sneak }; };
  const where = film.life && !lineup ? walkPaths(A, pathPosition, T0, T1, platform) : pathPosition;
  const lying = (id, t) => { const a = A[id], p = last(a.post, t); if (!p) return [0];
    if (p.end && t < p.end) return [S(.14, 1, (t - p.t) / (p.end - p.t)), p];
    const i = a.post.indexOf(p), prev = a.post[i - 1], q = p.snap ? 1 : cl((t - p.t) / .5), is = (e) => e && ["lie", "fall"].includes(e.kind); return is(p) ? [p.kind === "fall" ? EASE.fall(cl((t - p.t) / .42)) : S(0, 1, q), p] : is(prev) ? [1 - S(0, 1, q), prev] : [0]; };
  const headAt = (id, t) => {
    const w = where(id, t);
    if (w.rest) return [w.x, w.rest.head, w.z];
    const postureNow = last(A[id].post, t);
    if (postureNow?.tucked) {
      const actor = A[id], { hip } = tuckLegs(actor, postureNow.seat, (t - postureNow.t) / .86);
      return [w.x, w.y + hip + actor.headY - actor.hip, w.z];
    }
    const a = A[id], p = last(a.post, t), i = a.post.indexOf(p), prev = a.post[i - 1], q = !p || p.snap ? 1 : S(0, 1, (t - p.t) / .5), h = (e) => (e?.kind === "sit" ? e.seat.y + a.headY - a.hip : e?.kind === "kneel" ? a.headY - a.hip * .5 : a.headY), [ly, lp] = lying(id, t); let y = w.y + mix(h(prev), h(p), q), x = w.x, z = w.z; if (ly) { const by = (lp.bed?.y ?? 0) + a.wide * .6 + .1, off = lp.bed ? 0 : a.headY; y = mix(y, by, ly); x -= sin(w.yaw) * off * ly; z -= cos(w.yaw) * off * ly; } return [x, y, z]; };
  const itemAt = (id, t) => { const q = items[id], s = last(q.st, t) ?? q.st[0]; if (!s) return [0, 1, 0]; if (s.type === "hand" || s.type === "pocket") { const w = where(s.who, t), h = headAt(s.who, t), a = A[s.who]; return [w.x + sin(w.yaw) * .42 * a.size, h[1] - .62 * a.size, w.z + cos(w.yaw) * .42 * a.size]; } if (s.type === "arc") { const a = headAt(s.from, s.t), b = s.who ? headAt(s.who, s.t) : [s.p.x, 0, s.p.z], u = cl((t - s.t) / s.D); return [mix(a[0], b[0], u), mix(a[1] - .4, s.who ? b[1] - .5 : .1, u) + 1.6 * u * (1 - u), mix(a[2], b[2], u)]; } return [s.x, (s.y ?? 0) + q.low, s.z]; };
  Object.assign(k, { where, headAt, itemAt, lying });
  const gazeAt = (id, t) => { const a = A[id]; let i = -1; while (i + 1 < a.gaze.length && a.gaze[i + 1].t <= t) i++; const point = (e) => (e?.who ? A[e.who] && headAt(e.who, t) : e?.item ? itemAt(e.item, t) : e?.p), now = point(a.gaze[i]), was = point(a.gaze[i - 1]); if (!now) return null; const u = S(0, .26, t - a.gaze[i].t); return was && u < 1 ? now.map((v, j) => mix(was[j], v, u)) : now; };
  const palm = (id, side = "R") => V().setFromMatrixPosition(A[id][side === "R" ? "palmR" : "palmL"]?.matrixWorld ?? A[id].root.matrixWorld);
  const heldGrip = { big: { R: [.2, .3, .5], L: [.2, .3, .5], palmR: [-1, .3, 0], palmL: [1, .3, 0], curlR: .15, curlL: .15 }, big1: { R: [.12, .36, .46], L: [.3, .3, .42], curlR: .5, curlL: .4 }, hang: { R: [.46, .0, .12], curlR: 1 }, pole: { R: [.42, .36, .36], curlR: 1 }, stick: { R: [.32, .4, .46], curlR: 1 }, flat: { R: [.26, .44, .48], curlR: .6 }, flatup: { R: [.26, .4, .5], palmR: [0, 1, 0], curlR: .1 }, cup: { R: [.26, .42, .48], palmR: [-.4, .6, .5], curlR: .75 } };
  const swing = {};
  const suspended = film.life && hangProps(film, shots, items, place, k.control);
  k.act = (t) => {
    k.t = t; k.frame = Math.round(t * 24) / 24; place.tick(t); place.crowd?.pose({ up: .2, cheer: k.cheer ?? 0 });
    for (const [n, list] of Object.entries(place.used ?? {})) { let v = 0; for (const e of list) { if (e.closing) { if (t > e.a) v = 1 - S(0, .5, t - e.a); } else if (t > e.a) v = S(0, .45, t - e.a) * (1 - S(0, .45, t - e.b)); } place.uses[n]?.(place.spots[n]?.vehicle ? EASE.in(cl((t - list[0].a) / 3)) * 1.4 : v, t); }
    // Evaluate installations before solving any arms. Their moving grip
    // points follow the very same state that is about to be photographed.
    if (pens) drawMarks(pens, t);
    for (const entry of installed ?? []) items[entry.what].mounted(t);
    for (const id in A) {
      const a = A[id], w = where(id, t), vis = last(a.vis, t); a.root.visible = !!vis?.on; if (!a.root.visible) continue; const md = film.life ? reaction(a.mood, k.frame) : (() => { const f = k.frame; let i = 0; while (i + 1 < a.mood.length && f >= a.mood[i + 1][0]) i++; let bl; a.mood.slice(1).forEach(([q]) => { if (abs(f - q) < .09) bl = 1 - abs(f - q) / .09; }); return { mood: a.mood[i]?.[1] ?? "happy", ...(bl ? { blink: bl } : {}) }; })();
      const holding = last(a.hold, t), hi = holding?.what && items[holding.what]; let q = { x: w.x, y: w.y, z: w.z, yaw: w.yaw, ...md, walk: w.walk };
      if (w.run) { q.lean = .24; q.R = [.4, .42 + .16 * sin(w.walk * PI), .34 * sin(w.walk * PI) + .12]; q.L = [.4, .42 - .16 * sin(w.walk * PI), -.34 * sin(w.walk * PI) + .12]; q.hop = .05 * abs(cos(w.walk * PI)); q.curlR = q.curlL = 1; } if (w.sneak) { q.crouch = .35; q.lean = .22; q.R = [.34, .62, .4]; q.L = [.34, .62, .4]; }
      // posture, blended from the last one
      const p = last(a.post, t), pi = a.post.indexOf(p), prev = a.post[pi - 1], u = !p || p.snap ? 1 : cl((t - p.t) / .5), form = (e) => { if (!e || e.kind === "stand" || e.kind === "fall" || e.kind === "lie") return {}; if (e.kind === "kneel") return { crouch: 1.15 }; const y = e.seat.y, high = y / a.size > a.leg + .06; return { sit: y + .02, sitZ: high ? .34 : .46 * a.leg + .04, ...(high ? { dangle: 1 } : {}), R: "lap", L: "lap" }; }, f1 = form(p), f0 = form(prev);
      if (!a.pet) { if (f1.sit !== undefined || (f0.sit !== undefined && u < 1)) { const st = (a.leg + .05) * a.size, e = S(0, 1, u), y0 = f0.sit ?? st, y1 = f1.sit ?? st; q.sit = mix(y0, y1, e) - (u < 1 ? .05 * sin(u * PI) : 0); q.sitZ = mix(f0.sitZ ?? .02, f1.sitZ ?? .02, e); if (f1.dangle && u > .6) q.dangle = 1; q.lean = (q.lean ?? 0) + .34 * sin(u * PI) * (u < 1); if (!q.R && e > .5 && f1.R) { q.R = f1.R; q.L = f1.L; } if (f1.sit !== undefined && u >= 1) q.walk = undefined; } q.crouch = (q.crouch ?? 0) + mix(f0.crouch ?? 0, f1.crouch ?? 0, S(0, 1, u)); }
      // look at whoever matters
      const gz = gazeAt(id, t), [ly, lp] = lying(id, t); if (gz && !ly && !a.pet) { const h = headAt(id, t), dx = gz[0] - h[0], dz = gz[2] - h[2], D = hypot(dx, dz); if (D > .15) { const r = wrap(atan2(dx, dz) - w.yaw), v = atan2(gz[1] - h[1], D), n = cl(r * .72, -.85, .85), tw = abs(r) > 1.1 ? cl(r - Math.sign(r) * 1.1, -.4, .4) : 0; q.twist = tw; q.turn = n - tw * .4; q.nod = cl(-v * .6, -.32, .36); q.look = [cl((r - n) * 1.3, -1, 1), cl(v * 1.1, -1, 1)]; } } else if (gz && a.pet) { q.nod = 0; }
      if (hi && !a.pet) q = over(q, heldGrip[hi.grip] ?? heldGrip.cup, S(0, .2, t - holding.t)); const lost = a.hold[a.hold.indexOf(holding) - 1]; if (holding && !holding.what && lost?.what && t - holding.t < .3) q = over(q, heldGrip[items[lost.what].grip] ?? heldGrip.cup, 1 - S(0, .3, t - holding.t));
      // gestures
      for (const c of a.clips) { if (c.a > t) break; if (t > c.b + .32) continue; const next = c.b > 1e8 ? a.clips.find((n) => n.a > c.a && !n.soft && !["nod", "no"].includes(n.name)) ?? a.mv.find((m) => m.a > c.a && m.len) : null, b = next ? min(c.b, next.a + .1) : c.b; if (t > b + .3) continue; const d = min(b, c.a + (CLIPS[c.name]?.[0] ?? 1)) - c.a, s = t - c.a, wt = S(0, c.name[0] === "@" ? .3 : .2, s) * (1 - S(0, .3, t - b)) * (c.soft ? .75 : 1); let e;
        if (c.name[0] !== "@") { const def = CLIPS[c.name]; e = def[1](cl(s / max(.4, def[2] ? def[0] : b - c.a)), s, d); if (c.soft && hi) { e = { ...e }; delete e.R; delete e.palmR; delete e.curlR; } }
        else if (c.name === "@reach") { const ex = c.tc ? EASE.launch(cl(1 - (c.tc - t) / .4)) : 1; e = { R: { w: c.p, k: ex, b: "chest" }, curlR: mix(.05, .8, S(-.05, .1, t - c.tc)), lean: .16 + .34 * c.low, crouch: c.low * 1.0, nod: .15 }; if (hi?.grip === "big" || items[a.hold.find((z) => abs(z.t - c.tc) < .05)?.what]?.grip === "big") { const n = [cos(w.yaw) * .2, 0, -sin(w.yaw) * .2]; e.R = { w: c.p.map((v, i) => v + n[i]), k: ex, b: "chest" }; e.L = { w: c.p.map((v, i) => v - n[i]), k: ex, b: "chest" }; } }
        else if (c.name === "@throw") { const v = s / .45; e = { R: v < 1 ? [.55, mix(.5, 1.25, S(0, .7, v)), mix(.4, -.3, S(0, .7, v))] : [.2, mix(1.25, .5, cl(v - 1)), .75], lean: v < 1 ? -.16 * v : .22, twist: v < 1 ? -.35 * v : .3, curlR: v < 1 ? .9 : .05 }; }
        else if (c.name === "@catch") { const h = itemAt(c.item, t); e = { R: { w: h, k: S(0, .4, s) * .8, b: [.2, .7, .5] }, L: { w: h, k: S(0, .4, s) * .8, b: [.2, .7, .5] }, curlR: .1, curlL: .1, crouch: .15 }; }
        else if (c.name === "@point") { const g2 = c.who ? headAt(c.who, t) : c.item ? itemAt(c.item, t) : c.p, h = headAt(id, t), sh = [h[0], h[1] - .55 * a.size, h[2]], dx = g2.map((v, i) => v - sh[i]), L = Math.hypot(...dx) || 1, r = min(L, a.reach * (c.flat ? .95 : 1.02)); e = { R: { w: sh.map((v, i) => v + dx[i] / L * r), k: EASE.out(cl(s / .3)), b: "chest" }, curlR: c.flat ? .1 : .55, lean: .07 }; }
        else if (c.name === "@meet") { const h1 = headAt(id, t), h2 = headAt(c.with, t), o = A[c.with], up = c.up, y = up ? min(h1[1], h2[1]) + .12 : (h1[1] - .62 * a.size + h2[1] - .62 * o.size) / 2, m = [(h1[0] + h2[0]) / 2, y + (c.pump ? .035 * sin((t - c.tc) * 17) * (t > c.tc) : 0), (h1[2] + h2[2]) / 2], wide = c.item && items[c.item].grip === "big" ? .17 : 0, n = [cos(w.yaw) * wide, 0, -sin(w.yaw) * wide], ex = EASE.launch(cl(1 - (c.tc - t) / .42)); e = { R: { w: m.map((v, i) => v + n[i]), k: ex, b: "chest" }, curlR: t < c.tc ? .15 : .7, palmR: up ? [sin(w.yaw), 0, cos(w.yaw)] : c.give ? [0, 1, 0] : undefined, lean: .1 }; if (!e.palmR) delete e.palmR; if (wide) e.L = { w: m.map((v, i) => v - n[i]), k: ex, b: "chest" }; }
        else if (c.name === "@pat") { const h = headAt(c.with, t), y = A[c.with].headY < a.headY * .8 ? h[1] + A[c.with].headR * .8 : h[1] - A[c.with].headR - .1; e = { R: { w: [h[0], y + .05 * abs(sin((t - c.tc) * 8)) * (t > c.tc) * (t < c.tc + 1), h[2]], k: EASE.out(cl(s / .3)), b: "chest" }, curlR: .1, lean: .1 }; }
        else if (c.name === "@hug") { const o = A[c.with], dy = (o.headY - a.headY) / a.size; e = { R: [.1, cl(.52 + dy * .4, .1, 1.1), .62], L: [.1, cl(.44 + dy * .4, .1, 1.05), .62], curlR: .2, curlL: .2, lean: (film.life ? .04 : .16) + cl(-dy * .3, 0, .4), tilt: a.size < o.size ? .16 : -.12, nod: .08, side: .04 * sin(s * 2.4), mood: ["sad", "soft"].includes(q.mood) ? q.mood : "proud" }; }
        q = over(q, e, wt); }
      if (hi && (hi.grip === "big") && q.walk === undefined && !q.R) q = over(q, heldGrip.big, 1); if (q.kick) q.feet = [null, [.17, .1 + .4 * q.kick, .7 * q.kick]]; if (ly) { q.R = lp.kind === "fall" ? [.7, .7 + .1 * sin(t * 5) * (1 - ly), .2] : [.3, .3, .3]; q.L = lp.kind === "fall" ? [film.life ? .75 : .7, .8, .2] : [.3, .3, .3];
        if (film.life && lp.kind === "fall") {
          const down = S(.55, .96, ly);
          q.R = [.75, .61, .15];
          q.L = [.75, .61, .15];
          q.feet = [-1, 1].map((d) => [d * .19, .1 + down * .14, -down * (.5 * a.prop.headK - .17)]);
          q.curlL = q.curlR = .18;
        } q.noShadow = ly > .4; q.turn = q.twist = 0; q.walk = undefined; }
      if (gesture && !a.pet) {
        let leftBusy = false, optics = hi?.anim?.sight ? hi : null;
        // A second carry uses the free hand, including through a reverse.
        for (const item of Object.values(items)) {
          const state = last(item.st, t);
          if (!state?.left || state.who !== id || state.type !== "hand" || item.cord) continue;
          leftBusy = true;
          if (item.anim?.sight) optics = item;
          const grip = heldGrip[item.grip] ?? heldGrip.cup;
          q = over(q, { L: grip.R.slice(), curlL: grip.curlR ?? .8 }, state.quick ? 1 : S(0, .2, t - state.t));
        }
        q = gesture(id, t, q);
        if (optics && !k.control(optics.id, t)?.angle) {
          q = sightPose(q, optics, t, optics !== hi);
          q.precise = true;
        }
        const served = hi?.bowl && last(hi.st, t)?.served;
        if (served) q = turnBowl(q, served, hi, t, leftBusy);
        if (pens?.length && (!ly || lp?.under)) q = writePose(pens, a, q, t);
        if (a.operations && !ly && !(hi && leftBusy)) q = operate(a, q, t, hi);
        if (pinHands && !ly && w.walk === undefined) q = pinHands(a, q, t, hi, leftBusy);
      }
      if (ly && lp?.under) q = pronePose(a, q, lp.under, ly);
      if (a.pockets) q = reachPocket(a, q, t);
      if (a.bedside) q = bedsidePose(a, q, t, ly && lp.bed);
      if (p?.tucked) {
        const { hip, feet } = tuckLegs(a, p.seat, (t - p.t) / .86);
        q.sit = hip;
        q.feet = feet;
        q.crouch = 0;
        q.walk = undefined;
      }
      if (w.rest) {
        q.sit = w.rest.hip;
        q.feet = w.rest.feet;
        q.lean = .085 * sin(PI * w.rest.amount);
        q.crouch = 0;
      }
      const lift = w.rest?.lift ?? (ly * ((lp?.bed?.y ?? 0) + .3 * a.size));
      const slide = w.rest?.slide ?? (lp?.bed ? ly * a.headY : lp?.under ? -lp.under.offset * S(.8, 1, ly) : 0);
      if (film.life && ly) { q = localReach(q, ly, lift, slide); q.precise = true; }
      if (a.hem) {
        const seated = q.sit === undefined ? 0 : cl((a.hip - q.sit) / (.32 * a.size));
        const fold = max(seated, cl(q.crouch ?? 0) * .75);
        a.hem.scale.set(1 + fold * .07, 1 - fold * .68, .84 + fold * .1);
        a.hem.position.y = -.131 + .092 * fold;
      }
      if (a.quilt) {
        a.quilt.visible = ly > .91;
        // Fold the covers down to the waist when arms need to come out.
        if (a.bedside) a.quilt.scale.y = .6;
      }
      a.pose(q); a.now = q; if (a.sc) { a.sc.rotation.x = -PI / 2 * ly; a.sc.position.y = lift; a.sc.position.z = slide; if (lp?.kind === "fall") a.sc.position.y += .12 * bump(t - lp.t - .42); }
      // loose parts trail the body
      if (!k.quick && !a.pet) { const f = (swing[id] ??= { x: follow((s) => where(id, s).x, { swing: 1.7, damp: .24, gain: 1.7 }), z: follow((s) => where(id, s).z, { swing: 1.7, damp: .24, gain: 1.7 }) }), moving = a.mv.some((m) => t > m.a - .1 && t < m.b + 1.5 && m.len), sx = moving ? f.x(t) : 0, sz = moving ? f.z(t) : 0, c = cos(w.yaw), n = sin(w.yaw), fx = c * sx - n * sz, fz = n * sx + c * sz, idle = .03 * sin(t * 1.7); a.cords?.forEach((o, i) => o.rotation.set(-max(0, fz) + idle, 0, -fx + idle * (i ? -1 : 1))); a.strands?.forEach((o, i) => o.rotation.set(-fz * .9 + idle, 0, -fx * .9)); if (a.cape) a.cape.rotation.set(max(0, -fz * 1.3) + .12 + idle, 0, -fx * .6); if (a.tail) a.tail.rotation.set(-fz * .5, .25 * sin(t * 2.4) + (film.life ? S(.1, .96, ly) * 1.89 : 0), 0); a.ears?.forEach((o, i) => { if (a.spec.ink) {
        const down = ({ sad: .8, scared: .58, angry: .44, sleepy: .56, shock: -.24, think: i ? .42 : 0 })[q.mood] ?? 0;
        const point = a.spec.ink.ears === "point", base = point && a.cap ? .47 : .34;
        o.rotation.z = (i ? -1 : 1) * (base + down + .048 * sin(t * 4.2 - i * .7));
        o.rotation.x = -.13 - .4 * fz - (q.hop ?? 0) * .8;
      } else if (a.spec.species === "rabbit" || a.spec.species === "dog") o.rotation.x = -fz * .7 + (q.hop ?? 0) * -1.2; }); }
      a.root.updateMatrixWorld(true);
    }
    if (film.life) headRoom(A);
    for (const it of Object.values(items)) {
      if (it.groups) for (const group of it.groups) group.pose(t, k.control);
      if (it.mounted) { if (it.window) it.mounted(t); continue; }
      if (it.platform) { it.platform.pose(t); continue; }
      if (offStage && offStage.has(it.id)) { it.root.visible = false; continue; }
      const i = (() => { let r = -1; while (r + 1 < it.st.length && it.st[r + 1].t <= t) r++; return r; })(), s = it.st[i]; it.root.visible = !!s && !(s.type === "pocket" && t - s.t >= .2); if (!it.root.visible) continue;
      const P0 = (e, tt) => {
        if (e.cloth) return drapeAt(e, t, e.type === "spread" ? where(e.from, e.t) : e, A[e.from]);
        if (e.served) {
          const a = e.served;
          return [V(a.x, a.y + it.low, a.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a.yaw(tt))];
        }
        if (e.type === "pocket") return pocketPosition(A[e.who], e);
        const r = V(), rot = new THREE.Euler(0, 0, 0, "YXZ"); if (e.type === "at") { r.set(e.x, (e.y ?? 0) + (it.anim?.fabric ? .297 * it.inner.scale.x : it.low), e.z); rot.y = e.yaw; if (it.grip === "flat") { r.y = (e.y ?? 0) + .03; rot.x = e.tilt ?? -PI / 2 + (it.document ? .003 : .02); if (it.document && e.tilt === undefined) r.y = (e.y ?? 0) + it.extent.z * .5 + .003; } if (it.grip === "pole") { rot.z = PI / 2 - .05; r.y = (e.y ?? 0) + .08; } if (it.lies) { rot.z = PI / 2; r.y = (e.y ?? 0) + it.thick; } if (it.flop) { rot.x = -PI / 2; r.y = (e.y ?? 0) + .05; } if (it.grip === "hang") r.y = (e.y ?? 0) + it.low; } else if (e.type === "hand") { const a = A[e.who]; if (!a.root.visible) it.root.visible = false; const w = where(e.who, t), R = a.pet ? V(w.x + sin(w.yaw) * .62, .42, w.z + cos(w.yaw) * .62) : palm(e.who, e.left ? "L" : "R"); r.copy(R); rot.y = w.yaw; const n = a.now ?? {}, name = a.clips.filter((c) => c.a <= t && c.b > t).pop()?.name; if (!a.pet) { if (it.cord) {
        const wrist = e.left ? a.handL : a.handR;
        return [wrist.localToWorld(V(0, -.09, 0)), wrist.getWorldQuaternion(new THREE.Quaternion())];
      } if (it.grip === "big") r.lerp(palm(e.who, "L"), .5).add(V(sin(w.yaw) * .04, .05, cos(w.yaw) * .04)); if (it.grip === "big1") r.y += .1; if (it.grip === "cup" && it.anim?.thread !== "strand") r.add(V(0, .06, 0)); if (it.grip === "flat") { if (it.document) holdSheet(r, it, w, e.left); else r.y += .08; if (["read", "look_at"].includes(name)) { rot.y += PI; rot.x = -.5; r.add(V(0, .03, 0)); } else rot.x = -.1; } if (it.grip === "stick" || it.grip === "pole") { rot.z = -.08; rot.x = name === "hammer" ? (n.R?.[1] > .8 ? -.3 : .9) : name === "drink" ? -.9 : name === "write" ? .5 : .1; } if (it.grip === "cup" && name === "drink") rot.x = -.75 * cl(((n.R?.[1] ?? .5) - .5) / .4); if (film.life) {
        const angle = k.control(it.id, tt)?.angle;
        wristRotation(rot, it.grip, n, angle, e.left);
        if (!angle && a.bedside && film.props[it.id]?.kit === "key") {
          // Keep the bow visible to the camera at the foot of the bed
          // through the change of hands, then turn with the new owner.
          for (const event of a.bedside) {
            if (event.hand !== (e.left ? "L" : "R")) continue;
            const dt = tt - event.t;
            const hold = S(-.48, -.12, dt) * S(1.2, .68, dt);
            rot.y += hold * wrap(event.bed.yaw - rot.y);
            rot.x = mix(rot.x, -.36, hold);
          }
        }
        if (it.anim?.sight && !angle) sightAngle(rot, it, tt);
      } if (it.grip === "hang") { const m = a.mv.some((q) => t > q.a && t < q.b + 1.2 && q.len); rot.x = m ? .22 * sin((w.walk ?? t * 1.6) * PI) : .02 * sin(t * 2); } } } else if (e.type === "arc") { r.set(...itemAt(it.id, t)); rot.set(t * 7, t * 3, 0); } else if (e.type === "fall") { const a = headAt(e.from, e.t), y0 = a[1] - .6 * A[e.from].size, s2 = t - e.t, f = Math.sqrt(2 * max(.1, y0 - it.low) / 9.8); let y, tw = cl(s2 / f); if (s2 < f) y = y0 - 4.9 * s2 * s2; else { let h = .34, z = s2 - f, base = it.low; y = base; for (const b of [.34, .18, .1]) { if (z < b) { y = base + 4.9 * z * (b - z); break; } z -= b; } } const w0 = where(e.from, e.t), sx = w0.x + sin(w0.yaw) * .42 * A[e.from].size, sz = w0.z + cos(w0.yaw) * .42 * A[e.from].size, u = cl(s2 / (f + .55)); r.set(mix(sx, e.x, EASE.out(u)), y, mix(sz, e.z, EASE.out(u))); rot.set((it.grip === "flat" ? -PI / 2 : 0) * cl(s2 / (f + .3)) + sin(s2 * 14) * .5 * (1 - cl(s2 / (f + .5))), u * 2.4, 0); } return [r, new THREE.Quaternion().setFromEuler(rot)]; };
      const [p, q] = P0(s, t), pre = it.st[i - 1], D = s.type === "pocket" ? .2 : s.quick || s.type !== "hand" && s.type !== "at" ? 0 : .16; if (pre && D && t - s.t < D && pre.type !== "arc") { const [p2, q2] = P0(pre.type === "hand" && s.type === "at" ? pre : pre, t), u = S(0, D, t - s.t); p.lerpVectors(p2, p, u); q.slerpQuaternions(q2, q, u); }
      if (s.mount) positionPage(s.mount, t, p, q);
      if (it.scripts && s.type === "hand" && A[s.who].now) positionPen(it, A[s.who].now, t, p, q);
      it.root.position.copy(p); it.root.quaternion.copy(q); if (it.anim && it.uses.length) { const e = last(it.uses, t); it.anim(e ? (e.off ? 1 - S(0, .6, t - e.t) : S(0, .6, t - e.t)) : 0, t, k.control?.(it.id, t)); } else it.anim?.(0, t, k.control?.(it.id, t), s); const hitT = s.type === "at" && !pre?.served && !s.cloth ? s.t : 0; it.inner.rotation.z = hitT && t - hitT < 1 ? ring(t, [[hitT, .06]], 9, 6) : 0;
    }
    if (suspended) suspended(t);
    if (roll) roll(t);
  };
  const bump = (s) => (s > 0 && s < .25 ? 4 * s / .25 * (1 - s / .25) : 0);
  for (const a of Object.values(A)) k.probe(...[a.head, a.arms?.[0].h, a.arms?.[1].h].filter(Boolean)); for (const i of Object.values(items)) k.probe(i.root);
  return Object.assign(k, { place, actors: A, items, notes, T0, T1, shots, point, spotNamed, talk });
}
export { wrap, clean };
