import { floorActions } from "../../shared/lifearc-floor.ts";
import { reachMotion } from "../lifearc/reach.js";
import { floorMotion } from "../lifearc/floor.js";
import { releaseDrawing } from "./resources.js";
// A whole Toon Tales film from its data: scenes built when they are needed, a camera worked out for every view, and the
// checks. A view is only accepted when the faces it is about can really be seen, measured on a small drawing of the frame.
import { THREE, V, createEngine, cl, mix, S, sin, cos, tan, abs, min, max, hypot, atan2, PI, tau, showInk, rnd } from "./engine.js";
import { direct, wrap, clean } from "./director.js";
import { EASE, wander, ring } from "./motion.js";
import { timeToon, speech, scenesOf, LIGHTS } from "../../shared/toontales.ts";
import { protectLights } from "../lifearc/layout.js";
import { editViews, coverCrossing, lensMove } from "../lifearc/edit.js";
import { faceCoverage, adjustCoverage } from "../lifearc/coverage.js";
import { groupAt } from "../lifearc/multiples.js";
import { trackAction, propFrame, belowSurface } from "../lifearc/tracking.js";
import { makeStudy } from "../lifearc/models.js";
import { bounce, photography } from "../lifearc/photography.js";
import { compileCustom } from "./custom.js";

const PW = 256, PH = 144;
/** Small drawings that answer: which faces can be seen, and is anything too near the lens? */
function prober(ren) {
  const rt = new THREE.WebGLRenderTarget(PW, PH, { type: THREE.UnsignedByteType }), px = new Uint8Array(PW * PH * 4), marks = new WeakMap(), focus = { value: 4 };
  const black = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { focus }, vertexShader: "varying float d; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }", fragmentShader: "varying float d; uniform float focus; void main(){ gl_FragColor=vec4(0., d<focus*.42?1.:0., clamp(d/60.,.02,1.), 1.); }" });
  const prepare = (k) => {
    if (marks.has(k)) return marks.get(k); const list = Object.values(k.actors).slice(0, 18).map((a, i) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((i + 1) * 10 / 255, 0, 0), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }), o = a.patch ? new THREE.Mesh(a.patch.geometry, m) : new THREE.Mesh(new THREE.SphereGeometry(a.pet === "pet_dog" ? .16 : .3, 16, 12), m); if (a.patch) o.scale.copy(a.patch.scale).multiplyScalar(1.012); o.scale.multiplyScalar(.98 + .02); o.layers.set(3); (a.patch ? a.head : a.head).add(o); a.head.traverse((q) => { if (q.isMesh && q !== o) q.layers.enable(10 + i); }); return { id: a.id, i, m: (i + 1) * 10 }; });
    k.scene.traverse((o) => { if (o.layers.mask === 8) return; const m = o.material; if (o.isSprite || o.userData.beyond || o.userData.ink || o.isInstancedMesh || m?.transparent || m?.side === THREE.BackSide) o.layers.set(1); }); k.cam.layers.enable(1); marks.set(k, list); return list;
  };
  const count = () => { ren.readRenderTargetPixels(rt, 0, 0, PW, PH, px); const c = {}; let near = 0, deep = 0; const box = {}; for (let i = 0; i < px.length; i += 4) { if (px[i]) { const m = Math.round(px[i] / 10) * 10; c[m] = (c[m] ?? 0) + 1; const x = (i / 4) % PW, y = Math.floor(i / 4 / PW), b = (box[m] ??= [1e9, 1e9, -1, -1]); b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y); } if (px[i + 1] > 128) near++; if (px[i + 2] > 5) deep++; } return { c, near: near / (PW * PH), deep: deep / (PW * PH), box }; };
  /** → { id: { seen, own, share } } for every face in the picture. */
  const flat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(250 / 255, 0, 0), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const probe = (k, ids, thing) => {
    const list = prepare(k), cam = k.cam, mask = cam.layers.mask, bg = k.scene.background, sm = ren.shadowMap.autoUpdate, ac = ren.autoClear, old = ren.getRenderTarget(); focus.value = k.focus; ren.shadowMap.autoUpdate = false; k.scene.background = null; ren.setClearColor(0, 1);
    const shoot = (layer) => { ren.setRenderTarget(rt); ren.autoClear = true; k.scene.overrideMaterial = black; cam.layers.set(layer); ren.render(k.scene, cam); ren.autoClear = false; k.scene.overrideMaterial = null; cam.layers.set(3); ren.render(k.scene, cam); return count(); };
    const all = shoot(0), out = {}; for (const f of list) { if (ids && !ids.includes(f.id)) continue; const a = k.actors[f.id]; if (!a.root.visible) continue; const others = list.filter((q) => q !== f).map((q) => k.actors[q.id]); const vis = others.map((o) => o.root.visible); others.forEach((o) => (o.root.visible = false)); const own = shoot(10 + f.i).c[f.m] ?? 0; others.forEach((o, i) => (o.root.visible = vis[i])); const seen = all.c[f.m] ?? 0; out[f.id] = { seen, own, share: own ? seen / own : 0, box: all.box[f.m] }; }
    let item;
    if (thing) {
      // The object pass is a temporary mask. A flag left on a different
      // prop would inflate the visible pixels on the next camera solve.
      const marked = [];
      thing.traverse((o) => {
        if (!o.isMesh || o.userData.ink || o.material.transparent || o.layers.isEnabled(4)) return;
        o.layers.enable(4);
        marked.push(o);
      });
      const two = (solid) => { ren.setRenderTarget(rt); ren.autoClear = true; k.scene.overrideMaterial = black; cam.layers.set(solid ? 0 : 30); ren.render(k.scene, cam); ren.autoClear = false; k.scene.overrideMaterial = flat; cam.layers.set(4); ren.render(k.scene, cam); k.scene.overrideMaterial = null; return count().c[250] ?? 0; }; const seen = two(1), own = two(0); item = { seen, own, share: own ? seen / own : 0 };
      for (const o of marked) o.layers.disable(4);
    }
    cam.layers.mask = mask; k.scene.background = bg; ren.shadowMap.autoUpdate = sm; ren.autoClear = ac; ren.setRenderTarget(old); return { faces: out, near: all.near, deep: all.deep, item };
  };
  probe.dispose = () => { rt.dispose(); black.dispose(); flat.dispose(); };
  return probe;
}

// ───────── cameras
const LENS = { face: 24, close: 27, medium: 32, full: 36, wide: 42, two: 33, over: 31, insert: 27 };
const ANG = { auto: [.42, -.42, .72, -.72, .16, -.16, 1.05, -1.05, 1.4, -1.4, 0], front: [0, .16, -.16, .34, -.34], left: [-.7, -.95, -.45, -1.2], right: [.7, .95, .45, 1.2], side: [1.45, -1.45, 1.2, -1.2], low: [.4, -.4, .1, -.1, .8, -.8], high: [.35, -.35, 0, .8, -.8], top: [0, .3, -.3], behind: [2.75, -2.75, 2.4, -2.4, 3.1] };
const ELEV = { low: -.17, high: .52, top: 1.3 };

export function createFilm(canvasSize, data, engine) {
  const { segments, duration } = data, film = data.shots[0].film, shots = timeToon(data.shots, segments, duration), all = speech(data.shots, segments), E = engine ?? createEngine(...canvasSize), probe = prober(E.ren), custom = compileCustom(film), scenes = [];
  const floor = film.life ? floorActions(film, shots) : [];
  for (const g of scenesOf(shots)) scenes.push({ shots: g.map((i) => shots[i]), start: shots[g[0]].start });
  scenes.forEach((s, i) => (s.end = scenes[i + 1]?.start ?? duration)); const env = data.env, live = [];
  const speakNow = (who, f) => { for (const q of all) if (q.who === who && f >= q.a - .04 && f <= q.b + .06) { if (env) { const i = Math.round(f * 24); return cl(env[i] ?? 0); } const w = q.words.find(([a, b]) => f >= a && f <= b); return w ? .25 + .5 * abs(sin((f - w[0]) * 15)) : 0; } return 0; };
  const open = (sc) => {
    if (sc.k) { live.splice(live.indexOf(sc), 1); live.push(sc); return sc.k; } while (live.length >= 3) { const o = live.shift(); releaseDrawing(o.k.scene); o.k = null; }
    const k = (sc.k = direct(film, sc.shots, all, custom)); live.push(sc);
    if (film.life) reachMotion(k, sc.shots);
    if (floor.length) floorMotion(k, film, floor, sc.shots);
    const act = k.act;
    k.turned = {};
    k.act = (t) => {
      // Camera cheats live on the head, whereas an actor's pose resets the
      // neck. Undo the previous camera before solving a new time or angle.
      if (film.life) for (const id in k.turned) k.actors[id].head.rotation.y -= k.turned[id];
      k.turned = {};
      act(t);
    };
    k.speak = speakNow;
    if (film.life) trackAction(k);
    k.views_ = viewsOf(sc, k); return k;
  };
  /** The planned cuts, with extra ones where a picture would stay up too long. */
  function viewsOf(sc, k) {
    const out = [];
    sc.shots.forEach((s) => { const list = s.views.map((v, n) => ({ ...v, print: !!(film.life && v.size === "insert" && k.items[v.of[0]]?.document &&
      (film.props[v.of[0]].text || film.props[v.of[0]].kit === "map")), from: v.on === "start" || (!n && s.at[v.on] - s.start < .7) ? s.start : s.at[v.on] - .05, s, n, key: `${s.i}.${n}` })).sort((a, b) => a.from - b.from); if (!list.length || list[0].from > s.start + .01) list.unshift({ on: "start", size: "wide", of: ["all"], ...(list[0] ? {} : {}), from: s.start, s, n: -1, key: `${s.i}.0a` }); for (const v of list) { const p = out[out.length - 1]; if (p && p.s === s && v.from - p.from < (film.life && (s.keepViews || groupAt(k.items[p.of[0]], p.from)) ? 1 / 24 : .6)) { if (film.life && p.graphic && !v.graphic) v.graphic = p.graphic; out[out.length - 1] = { ...v, from: p.from }; continue; } out.push(v); } });
    const words = segments.flatMap((q) => q.words ?? []), more = [];
    if (film.life) for (const v of out) {
      if (k.items[v.of[0]]?.window && (!v.study || !v.s.keepViews)) {
        // The art has a usable opening. Show the working model in the
        // location unless the user pinned the technical cutaway.
        v.study = false;
        v.window = true;
        if (v.size === "over" && !v.s.keepViews) v.size = "insert";
      }
      const item = k.items[v.of[0]];
      v.object = v.size === "insert" && !!item;
      v.suspended = item?.suspended;
      if (item?.rotor && !v.study && !v.s.keepViews && !v.of.some((id) => k.actors[id])) {
        v.installed = item.root.rotation.y;
        if (["face", "close", "insert"].includes(v.size)) v.feature = "rotor";
        v.passing = !v.graphic && /\b(?:passing train|drifting|slides? (?:past|steadily|sideways)|moving train|train passes)\b/i.test(v.s.story);
      }
      if (item?.platform && item.anim?.detail && ["insert", "close", "medium"].includes(v.size)) {
        const change = k.control(item.id, v.from + .02)?.change ?? 0;
        // Preserve the location during a moving close-up. A technical
        // cutaway still wins if a user has explicitly pinned that view.
        if (v.study && !v.s.keepViews && change > 0 && change < 1 && !v.graphic) v.study = false;
        const fracture = item.anim.fault;
        if (!v.study && fracture && !v.s.keepViews && v.size === "insert" && change < fracture.until &&
          v.s.effects?.some((e) => e.what === item.id && e.change > change &&
            v.s.at[e.on] >= v.from - .11 && v.s.at[e.on] < v.from + .62)) v.feature = "fault";
        else if (!v.study) v.feature = change > .11 && !(change >= 1 && v.size === "medium") ? "change" : "travel";
      }
      v.handle = v.size === "insert" && v.of.find((id) => k.items[id]?.mounted && k.items[id]?.anim?.handle);
      v.fire = v.size === "insert" && v.of.some((id) => k.items[id]?.document) &&
        v.of.some((id) => film.props[id]?.kit === "pan") &&
        v.of.some((id) => k.control(id, v.s.end)?.burn > 0);
      v.underside = v.size === "insert" && item?.st?.find((e) => e.mount && v.from >= e.mount.from && v.from < e.mount.end)?.mount;
      v.below = v.size === "two" && v.of.every((id) => k.actors[id] && k.lying(id, v.from)[1]?.under);
      v.roll = v.size === "insert" && v.of.some((id) => k.items[id]?.dish) && v.of.some((id) => k.items[id]?.radius);
      if (v.roll) {
        const rider = k.items[v.of.find((id) => k.items[id]?.radius)];
        const sink = rider.rolls?.find((e) => e.sink && e.time >= v.from - .15 && e.time < v.s.end && v.of.includes(e.surface));
        if (sink) v.settle = sink.time + sink.duration;
      }
      if (v.size === "insert" && groupAt(item, v.from)) v.feature = "table";
      v.bowl = v.size === "insert" && k.items[v.of[0]]?.bowl;
      v.rise = v.s.acts.some((a) => a.do === "stand" && a.on === v.on && v.of.includes(a.who) && k.actors[a.who] &&
        k.lying(a.who, v.from - .03)[1]?.under);
    }
    const selected = film.life ? sc.shots.flatMap((s) => editViews(out.filter((v) => v.s === s), s.end, s.keepViews)) : out;
    if (film.life) selected.forEach((v, i) => coverCrossing(v, selected[i + 1],
      (id, t) => k.actors[id] && k.headAt(id, t)));
    selected.forEach((v, i) => { const z = selected[i + 1]?.from ?? sc.end, d = z - v.from; if (film.life && (v.s.keepViews || v.graphic) || v.study || d < 5.2 || v.move === "track" && d < 7 || v.s.hush && d < 7) { more.push(v); return; } const n = min(4, Math.round(d / 3.3)); let from = v.from; for (let j = 0; j < n; j++) { const want = v.from + d * j / n, w = j ? words.reduce((a, q) => (abs(q.start - want) < abs(a - want) ? q.start : a), want) : want, f = j ? (abs(w - want) < .9 ? w - .04 : want) : v.from; if (j && f - from < 1.2) continue; from = f; more.push({ ...v, from: f, key: v.key + (j ? "+" + j : ""), ...(j ? vary(v, j, k, f) : {}) }); } });
    more.forEach((v, i) => { v.to = more[i + 1]?.from ?? sc.end; v.i = i; v.first = !i || more[i - 1].s !== v.s; }); return more;
  }
  const vary = (v, j, k, t) => { const who = (all.find((q) => q.a <= t + .4 && q.b > t + .3 && k.actors[q.who])?.who) ?? v.of?.find((o) => k.actors[o]) ?? Object.keys(k.actors).find((id) => k.headAt(id, t)), order = { face: "medium", close: "two", medium: "close", full: "medium", wide: "medium", two: "close", over: "close", insert: "medium" }; const size = j % 2 ? order[v.size] : v.size === "wide" ? "two" : v.size; return { ...(v.graphic ? { graphic: undefined } : {}), size: size === "two" && Object.keys(k.actors).length < 2 ? "full" : size, of: j % 2 && who ? [who] : v.of, enter: "cut", angle: "auto", move: j % 2 ? "push" : v.move === "still" ? "push" : v.move, fix: 0 }; };
  // what a view is about
  const subjects = (v, k, t) => {
    const on = (id) => { const l = k.actors[id].vis; let r; for (const e of l) if (e.t <= t + .02) r = e; return r?.on; }, here = Object.keys(k.actors).filter(on); let who = [], things = [], places = [];
    for (const o of v.of ?? []) { const n = clean(o); if (n === "all") who.push(...here); else if (k.actors[o]) who.push(o); else if (k.items[o]) things.push(o); else { const s = k.spotNamed(o); if (s) places.push(s); } } who = [...new Set(who)];
    if (film.life && v.size === "wide") {
      const above = who.filter((w) => !(k.lying(w, t)[0] > .9 && k.lying(w, t)[1]?.under));
      if (above.length && above.length < who.length) who = above;
    }
    const shown = who.filter((w) => here.includes(w)); if (shown.length || things.length || places.length) who = shown; if (!who.length && !things.length && !places.length) who = here.slice(0, 3);
    if ((v.size === "two" || v.size === "over") && who.length < 2) { const near = here.filter((h) => !who.includes(h)).sort((a, b) => { const p = k.where(who[0] ?? h0(here), t); return hypot(k.where(a, t).x - p.x, k.where(a, t).z - p.z) - hypot(k.where(b, t).x - p.x, k.where(b, t).z - p.z); }); if (near[0] && who[0]) who.push(near[0]); }
    // An insert on a prop follows its grip. Naming the owner as a second
    // subject should not force the camera out to a head-to-knees shot.
    if (film.life && v.size === "insert" && things[0] && v.of[0] === things[0]) who = [];
    // The whole trajectory fits inside the dish. Track its rim through a
    // stop or disappearance, even when the small object leaves the picture.
    if (v.underside || v.size === "insert" && k.items[things[0]]?.suspended)
      return { who: [], things: [things[0]], places: [], here };
    if (v.roll) return { who: [], things: things.filter((id) => k.items[id]?.dish), places, here };
    return { who, things, places, here };
  };
  const h0 = (l) => l[0];
  /** Framing of a view at one moment, for a direction (az, el): where the camera stands and what it looks at. */
  const frame = (k, v, Q, az, el, t, o = {}) => {
    const fov = LENS[v.size] ?? 32, T2 = tan(fov * PI / 360), pts = [], size = v.size, A = k.actors; let main = Q.who[0], look = 0;
    const body = (id, top, low) => { const h = k.headAt(id, t), a = A[id], up = a.tall - a.headY, r = a.headR; pts.push([h[0], h[1] + max(r, up) , h[2]], [h[0], h[1] - low, h[2]]); const w = max(r * 1.05, a.wide * (low > r * 2 ? 1.1 : .7)); pts.push([h[0] + w, h[1], h[2]], [h[0] - w, h[1], h[2]], [h[0], h[1], h[2] + w], [h[0], h[1], h[2] - w]); };
    const low = (id) => { const a = A[id], h = k.headAt(id, t); return { face: a.headR * .95, close: a.headR * 1.75, medium: (a.headY - a.hip) * 1.12, over: a.headR * 2.2, two: (a.headY - a.hip) * 1.05, insert: a.headR }[size] ?? h[1] - k.where(id, t).y; };
    const crowdy = size === "over" ? [main] : Q.who; for (const id of crowdy) body(id, 1, min(low(id), k.headAt(id, t)[1]));
    for (const id of Q.things) { const [p, r] = propFrame(k, id, t, size, v.feature); for (const d of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) pts.push(p.map((c, i) => c + d[i])); }
    for (const s of Q.places) { const w = max(.5, s.w ?? .6), h = min(size === "insert" ? 1.5 : 3, s.h ?? 1.4), x = s.cx ?? s.x, z = s.cz ?? s.z; pts.push([x - w, 0.1, z], [x + w, 0.1, z], [x, h, z + .3], [x, h, z - .3]); }
    if (!pts.length) pts.push([0, 0, 0], [0, 1.8, 0], [-1, 1, 0], [1, 1, 0]); if (size === "wide") { const c = pts.reduce((a, p) => a.map((q, i) => q + p[i] / pts.length), [0, 0, 0]), W = k.place.indoor ? 2.3 : 2.9; pts.push([c[0] - W, .1, c[2] - .4], [c[0] + W, .1, c[2] - .4], [c[0], k.place.indoor ? 2.55 : 2.9, c[2] - .3]); }
    const dir = [sin(az) * cos(el), sin(el), cos(az) * cos(el)], rt = [cos(az), 0, -sin(az)], up = [-sin(az) * sin(el), cos(el), -cos(az) * sin(el)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const x = pts.map((p) => dot(p, rt)), y = pts.map((p) => dot(p, up)), z = pts.map((p) => dot(p, dir)), x0 = min(...x), x1 = max(...x), y0 = min(...y), y1 = max(...y), fill = { face: [.8, .9], close: [.76, .8], medium: [.74, .84], full: [.76, .86], wide: [.96, .96], two: [.76, .82], over: [.6, .66], insert: [.52, .6] }[size] ?? [.78, .8], D = max((y1 - y0) / 2 / (T2 * fill[0]), (x1 - x0) / 2 / (T2 * 16 / 9 * fill[1])) * (v.closer ? 1 - .12 * cl(v.closer, -4, 3) : 1); let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const cz = (Math.max(...z) + min(...z)) / 2, hw = D * T2 * 16 / 9;
    if (main && Q.who.length === 1 && !Q.things.length && ["face", "close", "medium", "full"].includes(size)) { const w = k.where(main, t), fc = sin(wrap(w.yaw - az)); cx += cl(fc, -1, 1) * hw * .2; } // room in front of the eyes
    if (["close", "face"].includes(size)) cy += D * T2 * .03; const at = [0, 1, 2].map((i) => rt[i] * cx + up[i] * cy + dir[i] * cz), depth = (Math.max(...z) - min(...z)) / 2 * (size === "wide" ? .4 : 1);
    return { at, dist: D + depth + .1, fov, dir };
  };
  /** Where faces point on average, or for two people, the side of their line that faces the audience. */
  const bearing = (k, v, Q, t) => { if (v.installed !== undefined) return v.installed; if (Q.who.length >= 2 && v.size !== "over") { const a = k.headAt(Q.who[0], t), b = k.headAt(Q.who[Q.who.length - 1], t); if (hypot(a[0] - b[0], a[2] - b[2]) > .35) { let q = atan2(b[0] - a[0], b[2] - a[2]) + PI / 2; if (cos(q) < 0) q += PI; return q; } } if (Q.who.length) { if (v.size === "over" && Q.who[1]) { const a = k.headAt(Q.who[0], t), b = k.headAt(Q.who[1], t); return atan2(b[0] - a[0], b[2] - a[2]); } const w = k.where(Q.who[0], t).yaw; return v.angle && v.angle !== "auto" ? w : w + cl(wrap(-w), -.45, .45); } const p = Q.things[0] && k.items[Q.things[0]], h = p?.st && [...p.st].reverse().find((e) => e.t <= t); if (h?.type === "hand") { const y = wrap(k.where(h.who, t).yaw); return cos(y) < -.25 ? y - Math.sign(y || 1) * 1.3 : y * .7; } return Q.places[0]?.yaw !== undefined && Q.places[0].piece ? Q.places[0].yaw + PI : 0; };
  const pathAt = (k, v, c, t) => {
    const u = cl((t - v.from) / max(.4, v.to - v.from)), d = v.to - v.from, amt = min(1, d / (film.life ? 1.85 : 3.2)); let { az, el, dk = 1 } = c, m = v.move ?? "push"; const Q = c.Q; // people and props that move are followed smoothly
    if (c.under) return belowSurface(k, v, c, t, S(0, 1, u));
    const T = [-.36, -.18, 0, .18, .36].map((q) => cl(t + q, v.from, v.to)), F = T.map((q) => frame(k, v, Q, az, el, q)), at = [0, 1, 2].map((i) => F.reduce((n, f) => n + f.at[i], 0) / 5); let D = max(...F.map((f) => f.dist)) * .5 + F.reduce((n, f) => n + f.dist, 0) / 10; const f0 = c.F0 ??= frame(k, v, Q, az, el, mix(v.from, v.to, .35)), followed = c.follow, look = at, e = S(0, 1, u); let base = followed ? at : f0.at.map((q, i) => mix(q, at[i], c.drift ? .5 : .12)), aim = followed ? at : f0.at.map((q, i) => mix(q, at[i], c.drift ? .85 : .6)); if (!followed) D = f0.dist;
    let k2 = 1, daz = 0, del = 0, roll = 0; if (m === "push") k2 = mix(1.06, 1.06 - .15 * amt, e); else if (m === "pull") k2 = mix(.94, .94 + .2 * amt, e); else if (m === "orbit") daz = mix(-.2, .2, u) * amt * (c.az0 < 0 ? -1 : 1); else if (m === "rise") del = mix(-.1, .16, e) * amt; else if (m === "sink") del = mix(.16, -.06, e) * amt; else if (m === "snap") k2 = mix(1.14, .86, EASE.launch(cl((t - v.from - .12) / .4))); else if (m === "still") k2 = mix(1.01, .985, u);
    if (film.life) {
      const [arc, travel] = lensMove(v, u, e, d, c.az0 < 0 ? -1 : 1);
      daz += arc;
      k2 += travel;
      if (v.passing) {
        // A travelling observer sees the landmark enter and pass the
        // lens. Leading the eye across a moving field is different
        // from orbiting a fixed point in the middle of the picture.
        const lateral = (u - .5) * D * .44 * amt;
        base = base.slice();
        aim = aim.slice();
        for (const [i, factor] of [[0, cos(az)], [2, -sin(az)]]) {
          base[i] += factor * lateral;
          aim[i] += factor * lateral * .51;
        }
      }
    }
    const a = az + daz, q = el + del, dst = D * k2 * dk; const dir = [sin(a) * cos(q), sin(q), cos(a) * cos(q)]; const p = base.map((b, i) => b + dir[i] * dst); p[1] = max(.16, p[1]); return { p, at: aim, fov: f0.fov, roll, handheld: m === "handheld" };
  };
  const setCam = (k, v, c, t) => {
    const P = pathAt(k, v, c, t), s = t - v.from; let at = P.at; if (v.enter === "whip" && s < .3) { const q = 1 - EASE.out(cl(s / .3)), d = [P.at[0] - P.p[0], 0, P.at[2] - P.p[2]], L = hypot(d[0], d[2]); at = [P.at[0] - d[2] / L * q * L * 1.1 * (v.i % 2 ? 1 : -1), P.at[1], P.at[2] + d[0] / L * q * L * 1.1 * (v.i % 2 ? 1 : -1)]; } const nx = k.views_[v.i + 1]; if (nx?.enter === "whip" && v.to - t < .14) { const q = EASE.in(1 - (v.to - t) / .14), d = [P.at[0] - P.p[0], P.at[2] - P.p[2]]; at = [at[0] + d[1] * q * .9, at[1], at[2] - d[0] * q * .9]; }
    const f = v.size === "wide" ? .12 : v.size === "insert" ? .85 : { face: .75, close: .7, medium: .52, two: .4, over: .62, full: .32 }[v.size] ?? .4, fo = c.Q.who[0] && v.size !== "insert" ? k.headAt(c.Q.who[0], t) : P.at; k.look(P.p, at, P.fov, { shake: P.handheld ? 3.4 : 1, focus: fo, ap: f, light: fo, roll: P.roll });
    for (const h of k.place.hideable) h.o.visible = !c.hide?.includes(h); toLens(k, v, c); };
  /** Whoever a view is about turns the head a little to the audience when the face would be lost, as actors and cartoons do. */
  const toLens = (k, v, c) => {
    if (c.under || ["insert"].includes(v.size) || v.angle === "behind" || v.angle === "top") return;
    for (const id of v.size === "over" ? c.Q.who.slice(0, 1) : c.Q.who) { const a = k.actors[id]; if (!a.root.visible || film.life && (a.touching || a.sc?.rotation.x < -.55)) continue; a.head.rotation.y -= k.turned[id] ?? 0; a.head.updateWorldMatrix(true, false); const m = a.head.matrixWorld.elements, d = wrap(atan2(k.cam.position.x - m[12], k.cam.position.z - m[14]) - atan2(m[8], m[10])), q = abs(d), add = Math.sign(d) * min(.7, max(0, q - .6) * .85) * (1 - S(2.2, 2.8, q)); k.turned[id] = add; a.head.rotation.y += add; }
  };
  const hideFor = (k, v, c) => k.place.hideable.filter((h) => [0, .5, 1].some((u) => { const P = pathAt(k, v, c, mix(v.from, v.to - .01, u)).p; return (P[0] - h.p.x) * h.n.x + (P[1] - h.p.y) * h.n.y + (P[2] - h.p.z) * h.n.z < .12; }));
  /** Tries positions around the subject and keeps the first that shows what the view is about. */
  const solve = (sc, k, v) => {
    if (film.life && v.study) return { az: 0, az0: 0, el: .2, dk: 1, Q: { who: [], things: v.of } };
    const saved = data.cams?.[v.key]; const mid = mix(v.from, v.to, .45), Q = subjects(v, k, mid), moves = Q.who.concat().some((id) => { const a = k.headAt(id, v.from), b = k.headAt(id, v.to - .02), c = k.headAt(id, mid); return max(hypot(a[0] - b[0], a[2] - b[2]), hypot(a[0] - c[0], a[2] - c[2]), abs(a[1] - b[1])) > .3; }), shift = Q.things.some((id) => { const [a] = propFrame(k, id, v.from, v.size, v.feature), [b] = propFrame(k, id, v.to - .02, v.size, v.feature); return hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > .12; }), follow = !!v.feature || v.move === "track" || shift || (moves && v.size !== "wide");
    const under = film.life && v.size !== "wide" && Q.who.length && Q.who.every((id) => k.lying(id, mid)[0] > .9 && k.lying(id, mid)[1]?.under)
      ? k.lying(Q.who[0], mid)[1].under : null;
    const mk = (az0, el, dk = 1) => { const b = under ? under.yaw : v.underside ? v.underside.facing.y : v.bowl || v.roll ? 0 : bearing(k, v, Q, mid); const c = { under, az: b + az0, az0, el, dk, Q, follow, drift: moves && !follow }; c.hide = hideFor(k, v, c); return c; };
    if (saved) return mk(...saved);
    const ang = (v.bowl || v.roll) && !v.angle ? [0, -.26, .26] : v.window ? [0, .29, -.29, .49, -.49] : under ? (Q.who.length === 1 ? [0, -.31, .31, -.62, .62] : [0, -.12, .12, -.24, .24]) : v.size === "over" ? [.42, -.42, .6, -.6, .3, -.3, .85, -.85] : ANG[v.angle] ?? ANG.auto, el0 = ELEV[v.angle] ?? { face: .02, close: .03, medium: .06, full: .1, wide: .2, two: .07, over: .12, insert: .42 }[v.size] ?? .06, els = v.feature === "fault" ? [.94, 1.19, .72] : v.feature === "table" ? [.85, 1.12, .55] : v.feature && !v.s.keepViews ? [.19, .37, .09, .58] : v.roll && !ELEV[v.angle] ? [.51, .64, .77] : v.bowl && !ELEV[v.angle] ? [.39, .52, .74] : v.window ? [.04, -.16, .19] : under ? [.55, .72, .4, .34] : ELEV[v.angle] !== undefined ? [el0, el0 * .75] : v.size === "insert" ? [el0, el0 + .22, el0 - .08, .95] : [el0, el0 + .22, el0 - .08], prev = k.views_[v.i - 1]?.cam, pv = k.views_[v.i - 1], must = v.size === "insert" && !under || v.angle === "behind" || v.angle === "top" && !under ? [] : v.size === "over" ? [Q.who[0]] : Q.who.slice(0, 4), times = [.06, .5, .94].map((u) => mix(v.from, v.to - .03, u));
    if (all.some((q) => k.actors[q.who] && q.b > v.from + .3 && q.a < v.to - .3)) for (const q of all) if (q.b > v.from + .3 && q.a < v.to - .3 && k.actors[q.who] && Q.who.includes(q.who) && !must.includes(q.who)) must.push(q.who);
    const list = []; for (const el of els) for (const a of ang) list.push(mk(a, el));
    if (v.underside) {
      list.length = 0;
      // Start just behind the writing hand, close enough to fit
      // between the table legs. Look up at the paper from the floor.
      for (const da of [PI, -2.92, 2.92, -2.65, 2.65, -1.56, 1.56, -1.12, 1.12])
        for (const el of [-.67, -.5, -.32]) list.push(mk(da, el, .49));
    }
    const preferred = list.length;
    const aimed = Q.things[0] && k.items[Q.things[0]];
    const target = v.handle ? k.items[v.handle].anim.handle :
      aimed && (v.size === "insert" || aimed.suspended && !Q.who.length) ? aimed.root : null;
    if (v.handle) {
      // Include the working side even when the first subject is a
      // cuff or wrist pointing away from the operator.
      const normal = k.items[v.handle].root.rotation.y;
      const anchor = bearing(k, v, Q, mid);
      for (const tilt of [.04, .36, -.21]) for (const da of [0, -.49, .49, .97, -.97, 1.32, -1.32]) {
        list.push(mk(wrap(normal + da - anchor), tilt));
      }
    }
    if (v.print && !v.window && !v.underside) {
      // A reverse on a moving sheet or a high angle on a letter.
      for (const a of [0, .64, -.64, 1.42, -1.42, 2.48, -2.48, PI])
        for (const el of [.19, .81, 1.31]) list.push(mk(a, el));
    }
    // A prescribed low angle can put a hand in front of a whole performance.
    // Keep the brief as a preference and compare a few clear neutral angles.
    if (film.life && !under && !v.underside && !v.window && !["behind", "top"].includes(v.angle) && (v.angle || v.size === "insert")) {
      for (const a of [-1.32, -.94, -.52, 0, .52, .94, 1.32]) list.push(mk(a, v.size === "insert" ? .63 : .22));
    }
    if (film.life && !under && must.length >= 2 && !["behind", "top"].includes(v.angle)) {
      for (const a of [-1.18, -.66, -.26, 0, .26, .66, 1.18]) list.push(mk(a, .56));
    }
    if (film.life && !under && ["face", "close", "two"].includes(v.size) &&
        must.some((id) => k.lying(id, mid)[0] > .74)) {
      // A face on a pillow can point at the ceiling. Include a look from
      // the foot of the bed as well as the ordinary side cameras.
      for (const a of [-2.8, -1.92, -1.07, 0, 1.07, 1.92, 2.8]) {
        list.push(mk(a, 1.18));
        list.push(mk(a, .87));
      }
    }
    k.quick = true; const skip = v.fix ?? 0; let test = times;
    for (let round = 0; ; round++) {
      const bad = new Float64Array(list.length); list.forEach((c, i) => { bad[i] = .012 * (i % ang.length) + .1 * Math.floor(i / ang.length); if (i >= preferred) bad[i] = .24 + .04 * abs(c.az0); const cz = cos(c.az), P = pathAt(k, v, c, mid).p; if (cz < -.05 && v.angle !== "behind") bad[i] += k.place.indoor ? .22 : .5 + .3 * -cz; if (!k.place.indoor && P[2] > 9) bad[i] += .1; if (k.place.indoor) bad[i] += .9 * min(1, 2 * max(0, abs(P[0]) - k.place.size[0] / 2 + .1)) + .6 * min(1, max(0, -k.place.size[2] / 2 - P[2])); if (prev) { const d = abs(wrap(c.az - prev.az)); if (d < .4 && pv.size === v.size && v.enter !== "match") bad[i] += .35 * (1 - d / .4); if (Q.who.length > 1 && prev.Q.who.length > 1 && cos(c.az - prev.az) < -.2) bad[i] += .25; } });
      if (v.installed !== undefined) list.forEach((c, i) => {
        if (!["behind", "side", "left", "right"].includes(v.angle))
          bad[i] += .59 * Math.abs(c.az0) + .57 * Math.abs(c.el - (v.angle === "low" ? -.15 : .035));
      });
      for (const t of test) { k.act(t); list.forEach((c, i) => { const was = bad[i]; for (const h of k.place.hideable) h.o.visible = true; setCam(k, v, c, t); k.scene.updateMatrixWorld(true); k.cam.updateMatrixWorld(true); const r = probe(k, must.length ? must : v.size === "insert" ? null : [], target); if (r.item) {
          if (aimed?.suspended === "handle" && !v.s.keepViews)
            bad[i] += Math.abs(c.el - .41) * 1.24;
          if (v.underside) bad[i] += .33 * (PI - abs(c.az0)) + .74 * abs(c.el + .67);
          if (v.handle && cos(c.az - k.items[v.handle].root.rotation.y) < 0) bad[i] += 1.52;
          bad[i] += (1 - r.item.share) * (film.life ? 4 : 1.6);
          if (film.life) bad[i] += 1.8 * max(0, 1 - r.item.seen / (PW * PH * .025));
          if (v.print && !v.window && !v.handle) {
            const obj = k.items[Q.things[0]].root;
            const normal = V(0, 0, 1).transformDirection(obj.matrixWorld);
            const up = V(0, 1, 0).transformDirection(obj.matrixWorld);
            const incidence = abs(normal.dot(V(0, 0, 1).transformDirection(k.cam.matrixWorld)));
            const upright = up.dot(V(0, 1, 0).transformDirection(k.cam.matrixWorld));
            bad[i] += 3.6 * max(0, .87 - incidence) + 1.3 * max(0, .78 - upright);
          }
        } if (v.size === "insert") for (const a of Object.values(k.actors)) { if (!a.root.visible) continue; const h = V(...k.headAt(a.id, t)), d = h.distanceTo(k.cam.position), q = h.project(k.cam); if (d < k.focus * .95 && q.z < 1 && abs(q.x) < 1.15 && abs(q.y) < 1.15) bad[i] += .9; } if (v.size === "insert") for (const f of Object.values(r.faces)) { const b = f.box; if (f.seen > 30 && b && (b[0] < 2 || b[1] < 2 || b[2] > PW - 3 || b[3] > PH - 3)) bad[i] += .7; } if (r.near > .06) bad[i] += r.near * 4; if (r.deep < .5) bad[i] += .4; if (k.place.indoor) bad[i] += 2.4 * max(0, .97 - r.deep); for (const id of must) { const f = r.faces[id]; if (!f) continue; const a = k.actors[id], h = V(...k.headAt(id, t)), d = h.distanceTo(k.cam.position), full = (a.headR / d / tan(k.cam.fov * PI / 360) * PH / 2) ** 2 * 2.1, w = id === must[0] ? 1 : .7; if (film.life && f.own <= 8 && !v.s.gag) bad[i] += w * (round ? 8 : 2.1);
          if (film.life && f.own > 18) bad[i] += w * (round ? 23 : 8) * max(0, .965 - f.share);
          bad[i] += w * (1 - f.share) * (f.own > 6 ? 2.4 : .6) + w * (["face", "close"].includes(v.size) ? 2.6 * max(0, .75 - f.own / max(8, full)) : 1.9 * max(0, .6 - f.own / max(8, full))); const c2 = h.clone().add(V(0, c.under ? a.headR : a.tall - a.headY - .02, 0)).project(k.cam), c1 = h.clone().project(k.cam); if (abs(c1.x) > .94) bad[i] += w * 1.2; if (c2.y > 1.0 && !["face", "over"].includes(v.size) && v.angle !== "top") bad[i] += w * .8 * min(1, (c2.y - 1) * 4 + .2); if (c1.y < -.9) bad[i] += w; }
        for (const id of Q.things) { const q = V(...propFrame(k, id, t, v.size, v.feature)[0]).project(k.cam); if (abs(q.x) > .95 || abs(q.y) > .95) bad[i] += .7; } bad[i] = was + (bad[i] - was) * 3 / test.length; }); }
      const order = [...bad.keys()].sort((a, b) => bad[a] - bad[b]);
      let rank = min(order.length - 1, skip);
      if (film.life && bad[order[rank]] - bad[order[0]] > 1.05) rank = 0;
      const pick = list[order[rank]];
      pick.bad = bad[order[rank]];
      // look along the whole view: something may cross a face between those moments
      const hurt = [];
      const measure = (c, t) => {
        setCam(k, v, c, t);
        k.scene.updateMatrixWorld(true);
        k.cam.updateMatrixWorld(true);
        const r = probe(k, must);
        if (!film.life) return { covered: must.some((id) => r.faces[id]?.own > 14 && r.faces[id].share < .93) };
        return { ...faceCoverage(k, v, c, t, must, r, PH), depth: r.deep };
      };
      let out = 0, hidden = 0;
      if (must.length) for (let t = v.from + (film.life ? .02 : .04); t < v.to; t += film.life ? .125 : .17) {
        k.act(t);
        const f = measure(pick, t);
        if (f.covered || f.missing || f.cropped) hurt.push(t);
        if (f.cropped) out++;
        if (f.covered > .12) hidden++;
      }
      if (film.life && !under && hurt.length && !round) {
        // A crossing between the three initial probes can defeat every
        // frontal angle. Try a reverse and higher sightlines as well.
        for (const a of [-2.76, -2.2, -1.66, -.99, -.46, 0, .46, .99, 1.66, 2.2, 2.76, PI]) {
          list.push(mk(a, .78));
          if (abs(a) > 1.55) list.push(mk(a, .19));
        }
      }
      if (film.life && !under && round >= 2 && (out > 1 || hidden > 1)) {
        const ranked = [pick, ...order.filter((i) => list[i] !== pick).map((i) => list[i])];
        const better = adjustCoverage({ k, v, make: mk, ranked, measure, away: out > 1 });
        k.quick = false;
        return better;
      }
      if (!hurt.length || round >= 2) { k.quick = false; pick.hurt = hurt.length; return pick; } test = [...test, ...hurt.filter((_, i) => i % Math.ceil(hurt.length / 3) === 0)].slice(0, 9);
    }
  };
  const viewAt = (k, t) => { let i = 0; while (i + 1 < k.views_.length && t >= k.views_[i + 1].from - 1e-6) i++; return k.views_[i]; };
  const camOf = (sc, k, v) => { for (let i = 0; i <= v.i; i++) { const q = k.views_[i]; if (!q.cam) q.cam = solve(sc, k, q); } return v.cam; };
  const sceneAt = (t) => scenes.reduce((a, s) => (t >= s.start - 1e-6 ? s : a), scenes[0]);
  const pose = (t) => {
    const sc = sceneAt(t), k = open(sc), v = viewAt(k, t), c = camOf(sc, k, v), s = v.s; k.t = t; k.fx = {}; k.act(t); if (!film.life || !v.study) setCam(k, v, c, t); k.view_ = { name: `${s.i + 1}.${v.n + 1} ${v.size}`, v }; k.span = [v.from, v.to];
    if (film.life && v.study) { if (t > duration - .8) k.fx.fade = S(0, .8, duration - t); return k; }
    const base = k.place.rig, want = LIGHTS.includes(v.light) ? v.light : LIGHTS.includes(s.light) ? s.light : base === "set" && k.place.night ? "night" : base, prev = k.views_[v.i - 1], pl = prev && prev.s === s ? prev.light ?? want : want; k.rig(pl, want, prev && pl !== want && v.enter === "match" ? S(0, .5, t - v.from) : 1);
    if (film.life && !v.silhouette && Object.keys(k.actors).length) bounce(k, want, v.size);
    else if (k.bounce) k.bounce.intensity = 0;
    if (!k.place.indoor && want === "set") k.fx.expo = 1.02; if (s.look === "memory") Object.assign(k.fx, { sepia: .72, vig: .8, grain: .045 }); if (s.look === "dream") Object.assign(k.fx, { bloom: .8, sat: .85, vig: .3, expo: 1.1 });
    if (t > duration - .8) k.fx.fade = S(0, .8, duration - t); if (t < .25 && !film.life) k.fx.fade = S(-.1, .25, t);
    k.scene.updateMatrixWorld(true); k.cam.updateMatrixWorld(true); let far = 0; const hide = []; for (const a of Object.values(k.actors)) { if (!a.root.visible) continue; const h = V().setFromMatrixPosition(a.head.matrixWorld), d = h.distanceTo(k.cam.position), q = h.clone().project(k.cam); if (film.life) far = max(far, d + 1.4 * a.headR); if (abs(q.x) < 1.2 && abs(q.y) < 1.2 && q.z < 1) { far = max(far, d); hide.push([q.x, q.y, a.headR * 1.25 / d / tan(k.cam.fov * PI / 360), d]); } } k.farFace = far; k.atmosphere?.(t); k.tick?.(t); if (film.life) protectLights(k); else for (const o of k.scene.children) if (o.isSprite) { const q = o.position.clone().project(k.cam); o.visible = !hide.some(([x, y, r]) => hypot((q.x - x) * 16 / 9, q.y - y) < r); } k.scene.updateMatrixWorld(true); return k;
  };
  const spots = (k) => { const l = []; for (const o of k.probes) { const p = V().setFromMatrixPosition(o.matrixWorld), z = -p.clone().applyMatrix4(k.cam.matrixWorldInverse).z, s = p.project(k.cam); l.push(z > .15 && abs(s.x) < 1.2 && abs(s.y) < 1.2 ? [s.x * 960, s.y * 540] : null); } const m = k.cam.matrixWorld.elements, f = tan(k.cam.fov * PI / 360); l.push([atan2(m[8], m[10]) / f * 540, Math.asin(cl(m[9], -1, 1)) / f * 540]); l.eye = k.cam.position.clone(); l.focus = k.focus; return l; };
  const moments = (t, most = 16) => { const h = .5 / 48; let k = pose(t); const [a, z] = k.span, lo = max(a, t - h), hi = min(z - 1e-4, t + h); k = pose(lo); const A = spots(k); k = pose(hi); const Z = spots(k); let far = A.eye.distanceTo(Z.eye) / max(.3, k.focus) * 900; A.forEach((p, i) => { if (p && Z[i]) far = max(far, hypot(p[0] - Z[i][0], p[1] - Z[i][1])); }); if (!Number.isFinite(far)) throw new Error(`Invalid camera motion at ${t.toFixed(3)} s`); const n = far < 2.5 ? 1 : min(most, Math.ceil(far / 5) + 1); return Array.from({ length: n }, (_, i) => (n === 1 ? t : lo + (hi - lo) * (i + .5) / n)); };
  const render = (t, o = {}) => { const list = o.blur === 0 ? [t] : moments(t, o.most); let k; return E.render(list.length, (i) => { k = pose(list[i]); if (k.inked !== true) { showInk(k.scene, true); k.inked = true; } const a = k.aimUV?.clone().project(k.cam); return { scene: k.scene, cam: k.cam, focus: k.focus, ap: k.ap, envI: k.envI, fuv: a ? [cl(a.x / 2 + .5), cl(a.y / 2 + .5)] : [.5, .5] }; }, { ...k_fx(t), time: t }); };
  const k_fx = (t) => pose(t).fx;
  const life = film.life ? photography(E, shots, pose, moments) : null;
  /** Everything the server needs to judge the film: cuts, problems, sounds and the chosen cameras. */
  const inspect = (only) => {
    const problems = [], cams = {}, cues = [], cuts = [], tones = [];
    for (const sc of scenes) {
      if (only && !sc.shots.some((s) => only.includes(s.i))) continue; let k; try { k = open(sc); } catch (e) { problems.push({ shot: sc.shots[0].i, kind: "error", text: `The scene cannot be built: ${e.message}` }); continue; }
      for (const n of k.notes) problems.push({ shot: sc.shots[0].i, kind: "data", text: n }); tones.push({ a: sc.start, b: sc.end, name: k.place.tone });
      for (const v of k.views_) {
        const c = camOf(sc, k, v), s = v.s; cams[v.key] = [c.az0, c.el, c.dk]; if (c.bad > 1.2) cams[v.key].bad = 1; cuts.push({ t: v.from, d: v.to - v.from, shot: s.i, view: v.n, size: v.size, of: v.of, auto: v.key.includes("+") });
        if (life) {
          life.inspect(v, cuts.at(-1));
          const label = cuts.at(-1).graphic;
          if (label && !label.box) problems.push({ shot: s.i, view: v.n, key: v.key, kind: "label", at: v.from, text: "The " + label.kind + " was omitted to keep the faces clear. Allow more time or move to a wider view." });
          if (v.study) continue;
        }
        const must = v.size === "insert" && !c.under ? [] : v.size === "over" ? [c.Q.who[0]] : c.Q.who; let cov = 0, covAt = 0, who = "", out = 0, outAt, outWho, gone = 0, away = 0, still = 0, prev, n = 0, hidden = 0; k.quick = true;
        for (let t = v.from + .02; t < v.to; t += 1 / 8) { n++; pose(t); const r = probe(k); for (const [id, f] of Object.entries(r.faces)) if (f.own > 24 && f.share < .9 && !s.gag && !k.actors[id].clips.some((q) => q.name === "@hug" && t > q.a - .2 && t < q.b + .2) && !k.actors[id].vis.some((e) => e.on && e.t > sc.start - .01 && e.t <= t && t - e.t < 1) && (must.includes(id) || all.some((q) => q.who === id && t > q.a && t < q.b && v.size !== "insert" && c.Q.who.includes(id)))) { const q = 1 - f.share; if (q > .12) hidden++; if (q > cov) { cov = q; covAt = t; who = id; } } if (must.length && v.angle !== "behind" && v.angle !== "top" && !must.some((id) => (r.faces[id]?.seen ?? 0) > 8)) gone++; else if (must.length && ["face", "close"].includes(v.size) && v.angle !== "behind" && v.angle !== "top") { const a = k.actors[must[0]], f = r.faces[must[0]], d = V(...k.headAt(must[0], t)).distanceTo(k.cam.position); if (a.root.visible && (f?.own ?? 0) < .3 * (a.headR / d / tan(k.cam.fov * PI / 360) * PH / 2) ** 2 * 2.1) away++; } for (const id of must.slice(0, 1)) { const a = k.actors[id]; if (!a?.root.visible) continue; const h = V(...k.headAt(id, t)), p = h.clone().project(k.cam), q = h.add(V(0, c.under ? a.headR : a.tall - a.headY - .05, 0)).project(k.cam); if (abs(p.x) > 1 || abs(p.y) > 1 || (q.y > 1.12 && !["face", "over"].includes(v.size))) { out++; outAt ??= t; outWho = id; } } const sig = spots(k); if (prev) { let m = sig.eye.distanceTo(prev.eye) * 300; sig.forEach((p, i) => { if (p && prev[i]) m = max(m, hypot(p[0] - prev[i][0], p[1] - prev[i][1])); }); if (m < .6) still++; } prev = sig; }
        k.quick = false; const near = (x) => x / 8 > .3; const add = (kind, at, text) => problems.push({ shot: s.i, view: v.n, key: v.key, kind, at: +at.toFixed(2), text }); if (cov > .12 && hidden > 2) add("covered", covAt, `${who}'s face is ${Math.round(cov * 100)}% hidden at ${covAt.toFixed(1)} s (view ${v.n + 1}, ${v.size}).`); if (near(gone) && gone > n * .4) add("noface", v.from, `View ${v.n + 1} (${v.size}) never shows the face of ${must.join(", ")}.`); if (near(away) && away > n * .35 && !(near(gone) && gone > n * .4)) add("noface", v.from, `${must[0]} is turned away from us in view ${v.n + 1} (${v.size}).`); if (near(out) && out > n * .3) add("cropped", outAt, `${outWho} leaves the frame in view ${v.n + 1} (${v.size}).`); if (still > 14) add("still", v.from, `Almost nothing moves in view ${v.n + 1}.`);
      }
      // people standing inside each other
      const ids = Object.keys(k.actors); for (const s of sc.shots) for (let t = s.start + .1; t < s.end; t += .5) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = k.actors[ids[i]], b = k.actors[ids[j]], on = (x) => { let r; for (const e of x.vis) if (e.t <= t) r = e; return r?.on; }; if (!on(a) || !on(b)) continue; const p = k.headAt(ids[i], t), q = k.headAt(ids[j], t); if (hypot(p[0] - q[0], p[2] - q[2]) < (a.headR + b.headR) * .62 && abs(p[1] - q[1]) < (a.headR + b.headR) * .8 && !problems.some((x) => x.shot === s.i && x.kind === "clash")) problems.push({ shot: s.i, kind: "clash", at: +t.toFixed(2), text: `${ids[i]} and ${ids[j]} stand inside each other at ${t.toFixed(1)} s.` }); }
      cues.push(...k.cues); if (!only || sc.shots.some((s) => only.includes(s.i))) for (const v of k.views_) if (v.enter === "whip") cues.push({ name: "cine_whoosh_mid", at: v.from - .08, vol: .5 });
    }
    return { problems, cams, cues, cuts, tones, starts: shots.map((s) => s.start) };
  };
  const dispose = () => {
    for (const sc of live) { releaseDrawing(sc.k.scene); sc.k = null; }
    live.length = 0;
    probe.dispose();
    life?.dispose();
  };
  return { E, shots, scenes, pose, dispose, render: life?.render ?? render, inspect, open, sceneAt, duration };
}
/** What the writer may name in each set: where people stand and sit, where things lie, what opens. */
export function mapSets(film) {
  const out = {}; for (const id of Object.keys(film.sets)) { const k = direct({ ...film, sets: film.sets }, [{ i: 0, start: 0, end: 2, at: { start: 0, end: 2 }, set: id, acts: [], views: [], cues: [], says: [] }], [], compileCustom(film)), p = k.place; out[id] = { spots: Object.fromEntries(Object.entries(p.spots).map(([n, s]) => [n, { x: +s.x.toFixed(1), z: +s.z.toFixed(1), ...(s.seats ? { seats: s.seats.length } : {}), ...(s.bed ? { bed: true } : {}) }])), tops: Object.keys(p.tops), uses: Object.keys(p.uses) }; } return out;
}
/** Pages for Studio: the cast on one sheet, or a set. */
export function gallery(E, film, what, id) {
  if (what === "model" && film.life) {
    const draw = makeStudy(film.props[id]);
    try { return E.render(1, () => draw(.41, 0), { time: 0, cel: 1, grain: .024 }); }
    finally { draw.dispose(); }
  }
  const cast = what === "cast" ? Object.keys(film.cast) : [], n = max(1, cast.length), set = what === "set" ? id : null, shot = { i: 0, start: 0, end: 4, at: { start: 0, end: 4 }, set: set ?? "_", acts: [], views: [], cues: [], says: [], cast: cast.map((who) => ({ who, at: "center", face: "camera" })) };
  const k = direct({ ...film, sets: { ...film.sets, _: { kit: "theatre", colors: { wall: "#6a90a0" }, remove: ["curtain", "curtain2", "curtain3", "curtain4", "piano", "stool", "microphone"] } } }, [shot], [], compileCustom(film), true); let W = 0; const w = cast.map((c) => { const a = k.actors[c], q = film.life ? max(1.23, a.wide * 3.3) : max(.95, a.wide * 2.3); W += q; return q; }); let x = -W / 2; cast.forEach((c, i) => { const a = k.actors[c], p = { x: x + w[i] / 2, z: 0 }; x += w[i]; a.mv = [{ t: 0, a: 0, b: 0, pts: [[p.x, p.z]], len: 0 }]; a.yw = [{ t: 0, yaw: a.pet ? .9 : (i - (n - 1) / 2) * -.08, snap: 1 }]; a.gaze = []; });
  k.act(1);
  if (set && k.place.indoor && film.life) {
    // Look through the flown front wall. Frame a complete room without
    // exposing the void above the ceiling or under the floor.
    const [width, h, depth] = k.place.size;
    const distance = Math.min(h * 1.14, width * .64);
    k.look([.18, h * .505, depth * .5 + distance], [0, h * .444, -.6], 42, { ap: .04, shake: 0 });
  } else if (set) { k.look([1.4, 2.5, k.place.indoor ? 9.6 : 9], [0, 1.15, -.6], k.place.indoor ? 40 : 48, { ap: .05, shake: 0 }); } else { const D = max(film.life ? 5.8 : 4.4, W * .98); k.look([0, 1.3, D], [0, film.life ? 1.42 : 1.08, 0], 34, { ap: .1, shake: 0 }); } for (const h of k.place.hideable) h.o.visible = (k.cam.position.x - h.p.x) * h.n.x + (k.cam.position.y - h.p.y) * h.n.y + (k.cam.position.z - h.p.z) * h.n.z > .1; k.rig(set ? (k.place.indoor ? k.place.rig : k.place.night ? "night" : "set") : "window"); k.scene.updateMatrixWorld(true);
  try { return E.render(1, () => ({ scene: k.scene, cam: k.cam, focus: k.focus, ap: k.ap, envI: k.envI, fuv: [.5, .5] }), { ...k.fx, edge: .85, time: 1, cel: film.life ? 1 : 0 }); }
  finally { releaseDrawing(k.scene); }
}
