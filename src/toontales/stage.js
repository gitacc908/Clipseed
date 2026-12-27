// The Toon Tales stage: one scene in several views, a light rig that follows the subject, a camera with weight,
// motion blur chosen by how far things really travel, and sounds that come from the movement.
import { THREE, V, G, B, O, C, P, M, cl, mix, S, sin, cos, tan, abs, max, min, PI, haze, rnd, mat, showInk, createEngine } from "./engine.js";
import { track, ring, wander, EASE } from "./motion.js";

// Tiny Cinema's light set-ups, as changes to whatever light a set already has. key/hemi/env/lamp/rim multiply the set's own;
// pool is a spotlight with its own shadow that follows the focus. `cam` places it beside the camera [right, up, towards us],
// so faces are lit from any angle; `from` fixes it in the world, for a sun. edge is how bright the picture stays away from it.
export const RIGS = {
  set: { key: 1, hemi: 1, env: .35, lamp: 1, rim: 1, pool: 0, poolC: 0xffe2bd, from: [1.1, 5.2, 2.4], angle: .34, hemiC: 0xffffff, rimC: 0xffb870, edge: 1, expo: 1 },
  pool: { key: .42, hemi: .62, env: .2, lamp: .4, rim: .55, pool: 4.6, poolC: 0xffe0b4, cam: [-1.7, 3.5, 2.7], angle: .46, hemiC: 0xf2e6da, rimC: 0xffe6cc, edge: .6, expo: 1.14 },
  window: { key: .34, hemi: .72, env: .28, lamp: .5, rim: .9, pool: 4.2, poolC: 0xffd3a0, cam: [-2.8, 2.9, 3.3], angle: .42, hemiC: 0xd0d6ec, rimC: 0xffc890, edge: .62, expo: 1.05 },
  morning: { key: .5, hemi: .95, env: .32, lamp: .15, rim: 1, pool: 3.2, poolC: 0xdfeaff, cam: [1.8, 4.2, 2.6], angle: .5, hemiC: 0xc4d6ff, rimC: 0xffffff, edge: .72, expo: 1.04 },
  night: { key: .7, hemi: .95, env: .2, lamp: 1.05, rim: 1.5, pool: 3.0, poolC: 0xffd9a8, cam: [-1.9, 3.2, 3], angle: .46, hemiC: 0xaab8ff, rimC: 0x9ab8ff, edge: .62, expo: 1.12 },
  alarm: { key: .3, hemi: .5, env: .2, lamp: .4, rim: 1.6, pool: 4.6, poolC: 0xff8a70, cam: [1.8, 3, 2.6], angle: .46, hemiC: 0xe0a0b0, rimC: 0xff4a3a, edge: .5, expo: 1.08 },
  dusk: { key: .3, hemi: .7, env: .25, lamp: .7, rim: 1.5, pool: 4.2, poolC: 0xffb070, from: [3.9, 2.4, 2.4], angle: .42, hemiC: 0xa9aee6, rimC: 0xffb470, edge: .55, expo: 1.08 },
};
const col = (c) => new THREE.Color(c);
const norm = (w) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

export function stage(TL) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 16 / 9, .05, 200), lights = {}, words = TL.lines.flatMap((l) => l.words.map(([w, a, b]) => ({ w: norm(w), a, b })));
  const base = {}, views = [], kicks = [], P0 = [];
  const find = (str, nth = 0) => { const q = str.split(/\s+/).map(norm).filter(Boolean); let c = 0; for (let i = 0; i + q.length <= words.length; i++) if (q.every((x, j) => words[i + j].w === x) && c++ === nth) return [words[i].a, words[i + q.length - 1].b]; throw Error(`no words "${str}"`); };
  const k = { scene, cam, faces: [], cues: [], lamps: [], t: 0, probes: P0, views, fx: {}, focus: 4, ap: .6, duration: TL.duration,
    w: (s, n) => find(s, n)[0], we: (s, n) => find(s, n)[1],
    voice: (who) => { const e = TL.env[who]; if (!e) return 0; const f = k.frame * 24, i = Math.floor(f); return (e[i] ?? 0) * (1 - (f - i)) + (e[i + 1] ?? 0) * (f - i); },
    sound: (name, at, vol = 1, o = {}) => k.cues.push({ name, at, vol, ...o }),
    /** A knock the camera feels. */
    kick: (at, power) => kicks.push([at, power]),
    /** One view: from its first moment until the next view starts. fn(t, u, l, d): film time, share, seconds since the cut, length. */
    view: (from, name, fn) => views.push({ from, name, fn }),
    probe: (...o) => P0.push(...o),
    look: (p, a, fov = 35, o = {}) => { const t = k.t, q = o.shake ?? 1, j = ring(t, kicks, 9, 6.5);
      cam.position.set(p[0] + wander(t * 1.3, 1) * .014 * q, p[1] + wander(t * 1.5, 2) * .011 * q + j * .045, p[2] + wander(t * 1.1, 5) * .008 * q); cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); if (o.up) cam.up.set(...o.up); cam.lookAt(a[0] + wander(t * .9, 3) * .012 * q, a[1] + wander(t * 1.2, 4) * .01 * q - j * .03, a[2]); cam.rotateZ((o.roll ?? 0) + j * .008);
      const f = V(...(o.focus ?? a)); k.aim = o.light ?? o.focus ?? a; k.focus = max(.1, cam.position.distanceTo(f)); k.ap = o.ap ?? .55; },
    // a set calls this once; the rig then works on top of it
    light: ({ sky = 0x9ad0f0, key = 0xfff0d8, power = 3, from = [-4, 8, 6], hemi = 1, up = 0xffffff, down = 0xb09080, rim = 0xffffff, rimP = 1, rimFrom = [3, 5, -6], area = 7, at = [0, 0, 0] } = {}) => {
      Object.assign(lights, { key: new THREE.DirectionalLight(key), hemi: new THREE.HemisphereLight(up, down), rim: new THREE.DirectionalLight(rim), pool: new THREE.SpotLight(0xffffff, 0, 0, .34, .85, 0) }); const { key: K, rim: R, pool: Q } = lights;
      K.castShadow = Q.castShadow = true; K.shadow.mapSize.set(3072, 3072); Q.shadow.mapSize.set(2048, 2048); for (const l of [K, Q]) { l.shadow.bias = -.0003; l.shadow.normalBias = .03; l.shadow.radius = 5; } Q.shadow.camera.near = .5; Q.shadow.camera.far = 20;
      scene.background = col(sky); K.position.set(from[0] + at[0], from[1] + at[1], from[2] + at[2]); K.target.position.set(...at); R.position.set(rimFrom[0], rimFrom[1], rimFrom[2]); Object.assign(K.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: .1, far: 40 }); scene.add(K, K.target, lights.hemi, R, R.target, Q, Q.target); Object.assign(base, { power, hemi, up: col(up), rimP }); },
    /** Light for this moment: one set-up, or part of the way from one to another. */
    rig: (a, b = a, u = 0, o = {}) => { const A = RIGS[a], Z = RIGS[b], n = (q) => mix(o[q] ?? A[q], o[q] ?? Z[q], u), c = (q) => col(A[q]).lerp(col(Z[q]), u);
      lights.key.intensity = base.power * n("key"); lights.hemi.intensity = base.hemi * n("hemi"); lights.hemi.color.copy(base.up).multiply(c("hemiC")); lights.rim.intensity = base.rimP * 1.3 * n("rim"); lights.rim.color.copy(c("rimC")); for (const [l, p] of k.lamps) l.intensity = p * n("lamp");
      cam.updateMatrixWorld(); const at = k.aim, e = cam.matrixWorld.elements, h = Math.hypot(e[8], e[10]) || 1, bx = e[8] / h, bz = e[10] / h, place = (q) => (q.cam ? [bz * q.cam[0] + bx * q.cam[2], q.cam[1], -bx * q.cam[0] + bz * q.cam[2]] : q.from), fa = place(A), fz = place(Z), f = fa.map((v, i) => mix(v, fz[i], u)); lights.pool.position.set(at[0] + f[0], at[1] + f[1], at[2] + f[2]); lights.pool.target.position.set(...at); lights.pool.angle = n("angle"); lights.pool.intensity = n("pool"); lights.pool.color.copy(c("poolC")); lights.pool.castShadow = true;
      k.envI = n("env"); k.fx.edge = n("edge"); k.fx.expo = n("expo"); k.aimUV = V(...at); } };
  /** Specks hanging in the light: the miniature-set look. */
  k.dust = (n = 70, size = [5, 2.6, 4], at = [0, 1.7, .6]) => { const r = rnd(12), l = Array.from({ length: n }, (_, i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze(), blending: THREE.AdditiveBlending, color: 0xffe0b0, depthWrite: false, opacity: .3 })); o.scale.setScalar(.012 + r() * .022); scene.add(o); return { o, p: size.map((s, j) => at[j] + (r() - .5) * s), s: r() * 9 }; }); k.tick = (t) => l.forEach(({ o, p, s }) => { o.position.set(p[0] + .16 * sin(t * .33 + s * 4), p[1] + .13 * sin(t * .27 + s * 7) + .02 * t, p[2] + .16 * cos(t * .29 + s * 3)); o.material.opacity = .13 + .2 * abs(sin(t * .8 + s * 5)); }); };
  k.pose = (t) => { let i = 0; while (i + 1 < views.length && t >= views[i + 1].from - 1e-6) i++; const q = views[i], z = views[i + 1]?.from ?? k.duration, d = z - q.from; k.t = t; k.frame = Math.round(t * 24) / 24; k.fx = {}; k.view_ = q; k.span = [q.from, z]; q.fn(t, cl((t - q.from) / d), t - q.from, d); k.tick?.(t); scene.updateMatrixWorld(true); cam.updateMatrixWorld(true); return k; };
  const spots = () => { const l = [], eye = cam.position; for (const o of P0) { let on = true; for (let q = o; q; q = q.parent) if (!q.visible) on = false; const p = V().setFromMatrixPosition(o.matrixWorld), z = on ? -p.clone().applyMatrix4(cam.matrixWorldInverse).z : -1; const s = p.project(cam); l.push(z > .15 && abs(s.x) < 1.2 && abs(s.y) < 1.2 ? [s.x * 960, s.y * 540] : null); } const m = cam.matrixWorld.elements, f = tan((cam.fov * PI) / 360); l.push([Math.atan2(m[8], m[10]) / f * 540, Math.asin(m[9]) / f * 540], ); l.eye = eye.clone(); return l; };
  /** How many moments to average for this frame: as many as the fastest thing in it needs for a smooth smear. */
  k.moments = (t, open = .5) => { const h = open / 48, [a, z] = k.span ?? [0, 1e9]; k.pose(t); const lo = max(k.span[0], t - h), hi = min(k.span[1] - 1e-4, t + h); k.pose(lo); const A = spots(); k.pose(hi); const Z = spots(); let far = A.eye.distanceTo(Z.eye) / max(.3, k.focus) * 900; A.forEach((p, i) => { if (p && Z[i]) far = max(far, Math.hypot(p[0] - Z[i][0], p[1] - Z[i][1])); }); const n = far < 2.5 ? 1 : min(20, Math.ceil(far / 5) + 1); return Array.from({ length: n }, (_, i) => (n === 1 ? t : lo + (hi - lo) * (i + .5) / n)); };
  return k;
}
/** Mood keys → the mood now, with a short blink hiding each change, as people do. */
export const moods = (list) => (at0) => { const t = Math.round(at0 * 24) / 24; let i = 0; // one face per frame, so blur never shows two expressions at once
  while (i + 1 < list.length && t >= list[i + 1][0]) i++; let bl; for (const [at, , o] of list.slice(1)) if (!o?.snap) { const q = abs(t - at); if (q < .09) bl = 1 - q / .09; } return { mood: list[i][1], ...(bl ? { blink: bl } : {}) }; };

const ray = new THREE.Raycaster();
/** Faces with something solid across them. */
export function blocked(k) { const out = [], eye = k.cam.position; k.faces.forEach((f, i) => { for (let q = f.o; q; q = q.parent) if (!q.visible) return; const m = f.o.matrixWorld, c = V().setFromMatrixPosition(m), fw = V(0, 0, 1).transformDirection(m); if (fw.dot(eye.clone().sub(c).normalize()) < .15) return;
  let hit = 0, by = ""; for (const p of [[-.17, .02], [.17, .02], [0, -.2]].map(([x, y]) => V(x, y, .52).applyMatrix4(m))) { const q = p.clone().project(k.cam); if (abs(q.x) > 1 || abs(q.y) > 1 || q.z > 1) continue; const d = p.clone().sub(eye), L = d.length(); ray.set(eye, d.normalize()); ray.near = .05; ray.far = L - .06; ray.camera = k.cam; const x = ray.intersectObjects(k.scene.children, true).find((x) => { if (!x.object.isMesh || x.object.userData.ink || (x.object.material.transparent && x.object.material.opacity < .5)) return false; for (let q = x.object; q; q = q.parent) if (!q.visible || q === f.o) return false; return true; }); if (x) { hit++; by ||= x.object.geometry.type; } } if (hit) out.push({ face: i, hit, by }); }); return out; }

/** Answers the render server: contact sheets, checks, sound cues and video pieces. */
export async function main(build) {
  const J = async (u, b) => fetch(u, b === undefined ? {} : { method: "POST", body: b });
  await Promise.all([["Fredoka", "Fredoka"], ["Patrick Hand SC", "PatrickHandSC"], ["Luckiest Guy", "LuckiestGuy"]].map(async ([n, f]) => document.fonts.add(await new FontFace(n, `url(/fonts/${f}.ttf)`, n === "Fredoka" ? { weight: "300 700" } : {}).load())));
  const TL = await (await J("/timeline.json")).json(); let E, k;
  const draw = (c, t, o) => { const list = o.blur === 0 ? [t] : k.moments(t), im = E.render(list.length, (i) => { k.pose(list[i]); const a = k.aimUV?.clone().project(k.cam); return { scene: k.scene, cam: k.cam, focus: k.focus, ap: k.ap, envI: k.envI, fuv: a ? [cl(a.x / 2 + .5), cl(a.y / 2 + .5)] : [.5, .5] }; }, { ...k.fx, time: t }); c.drawImage(im, 0, 0); return list.length; };
  for (;;) {
    const job = await (await J("/job", "")).json(); if (job.stop) break;
    try {
      const W = job.W ?? 1920, H = (W * 9) / 16; if (!E || E.W !== W) E = createEngine(W, H); if (!k) { k = stage(TL); build(k); k.views.sort((a, b) => a.from - b.from); } showInk(k.scene, !!job.ink);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), done = (b, w = []) => J("/done?id=" + job.id + "&w=" + encodeURIComponent(JSON.stringify(w)), b);
      if (job.type === "sheet") { const w = job.tile, h = (w * 9) / 16, p = document.createElement("canvas"); p.width = w * job.cols; p.height = h * Math.ceil(job.at.length / job.cols); const g = p.getContext("2d"); job.at.forEach((t, i) => { const n = draw(c, t, job), x = (i % job.cols) * w, y = Math.floor(i / job.cols) * h; g.drawImage(cv, x, y, w, h); g.fillStyle = "#000a"; g.fillRect(x, y, 128, 17); g.fillStyle = "#fff"; g.font = "bold 12px sans-serif"; g.fillText(`${t.toFixed(2)} ${k.view_.name} b${n}`, x + 4, y + 12); }); await done(await new Promise((r) => p.toBlob(r, "image/jpeg", .88))); }
      if (job.type === "check") { const faces = []; for (let f = 0; f < k.duration * 24; f++) { k.pose(f / 24); for (const x of blocked(k)) faces.push({ t: +(f / 24).toFixed(2), view: k.view_.name, ...x }); } await done(JSON.stringify({ faces, cues: k.cues, views: k.views.map((v) => [v.from, v.name]) })); }
      if (job.type === "video") { const chunks = []; let err; const enc = new VideoEncoder({ output: (q) => { const b = new Uint8Array(q.byteLength); q.copyTo(b); chunks.push(b); }, error: (e) => (err = e) }); enc.configure({ codec: "avc1.640033", width: W, height: H, bitrate: 18e6, framerate: 24, hardwareAcceleration: "prefer-hardware", latencyMode: "quality", avc: { format: "annexb" } });
        for (let f = job.from; f < job.to; f++) { draw(c, f / 24, job); const vf = new VideoFrame(cv, { timestamp: Math.round((f * 1e6) / 24), duration: 41667 }); enc.encode(vf, { keyFrame: (f - job.from) % 48 === 0 }); vf.close(); while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4)); if (err) throw err; } await enc.flush(); if (err) throw err; await done(new Blob(chunks)); }
    } catch (e) { await J("/fail?id=" + job.id, String(e.stack ?? e)); }
  }
  window.close();
}
