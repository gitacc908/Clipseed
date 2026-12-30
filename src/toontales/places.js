import { reusable } from "./resources.js";
// Builds a place from shared/toontales-places.ts: floor, walls that step aside for the camera, doors that open, sky, light,
// a walkable floor and a spot for every piece.
import { THREE, G, M, O, B, C, P, mat, paint, card, glow, line, haze, V, cl, mix, S, sin, cos, abs, min, max, floor, PI, tau, rnd, outline } from "./engine.js";
import { PLACES } from "../../shared/toontales-places.ts";
import { PIECES, ITEMS } from "./things.js";
import { hex } from "./people.js";
import { crust, mineral, dryLake, surfaceOf, groundDetail, finishPiece, pier } from "../lifearc/surfaces.js";
import { preparePiece, joinery, ceilingDetails } from "../lifearc/interiors.js";
import { entrance, sideWall, fitRoom } from "../lifearc/architecture.js";
import { windowField } from "../lifearc/windows.js";
import { artwork, paintedWall, panorama } from "../lifearc/scenery.js";
import { still } from "./sets.js";
import { crowd } from "./cast.js";
const css = (c) => "#" + new THREE.Color(c).getHexString(), sh = (c, k) => new THREE.Color(c).lerp(new THREE.Color(k < 0 ? 0x140a10 : 0xffffff), abs(k)).getHex();
const tex = new Map(), tx = (k, f) => { if (!tex.has(k)) tex.set(k, reusable(f())); return tex.get(k); };
const planks = (c, rep, n = 6) => tx("pl" + c + rep, () => paint(512, 512, (g) => { const r = rnd(9), a = css(c), b = css(sh(c, -.16)); for (let i = 0; i < n; i++) { const y = i * 512 / n; g.fillStyle = a; g.fillRect(0, y, 512, 512 / n); g.globalAlpha = r() * .8; g.fillStyle = b; g.fillRect(0, y, 512, 512 / n); g.globalAlpha = 1; for (let j = 0; j < 22; j++) { g.strokeStyle = `rgba(40,18,6,${.04 + r() * .08})`; g.lineWidth = 1 + r() * 2; const q = y + r() * 512 / n; g.beginPath(); g.moveTo(0, q); g.bezierCurveTo(170, q + r() * 10 - 5, 340, q + r() * 10 - 5, 512, q); g.stroke(); } g.fillStyle = "#2a120680"; g.fillRect(0, y, 512, 2.5); const x = r() * 512; g.fillRect(x, y, 2.5, 512 / n); } }, rep));
const tiled = (c, rep, k = .1) => tx("ti" + c + rep, () => paint(512, 512, (g) => { const r = rnd(4); g.fillStyle = css(sh(c, -.25)); g.fillRect(0, 0, 512, 512); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = css(sh(c, (x + y) % 2 ? k : 0)); g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124); g.fillStyle = `rgba(20,10,20,${r() * .08})`; g.fillRect(x * 128, y * 128, 128, 128); } }, rep));
const speck = (c, rep, n = 900) => tx("sp" + c + rep + n, () => paint(512, 512, (g) => { const r = rnd(6); g.fillStyle = css(c); g.fillRect(0, 0, 512, 512); for (let i = 0; i < n; i++) { g.fillStyle = css(sh(c, (r() - .5) * .35)) + "90"; const s = 2 + r() * 9; g.beginPath(); g.ellipse(r() * 512, r() * 512, s, s * (.3 + r() * .5), r() * 3, 0, tau); g.fill(); } }, rep));
const walls = { stripes: (a, b, rep) => tx("ws" + a + b + rep, () => paint(256, 256, (g) => { g.fillStyle = css(a); g.fillRect(0, 0, 256, 256); g.fillStyle = css(b); for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 28, 256); }, rep)), tiles: (a, b, rep) => tiled(a, rep, .06), planks: (a, b, rep) => planks(a, rep), plain: (a) => speck(a, [2, 1], 200), half: (a) => speck(a, [2, 1], 200) };
/** Light and sky for each time of day: [sky top, sky bottom, key colour, key power, key from, hemisphere, up, down, rim, rim power, rig indoors, rig outdoors]. */
const TIME = {
  morning: { sky: [0x8ec4ea, 0xfbe3c0], key: 0xffe2b8, power: 2.7, from: [-7, 5, 6], hemi: 1, up: 0xdce8ff, down: 0xc0a080, rim: 0xffe0b0, rimP: 1.3, rig: "window", pane: 0xfff0cc, lamp: .3 },
  day: { sky: [0x6fb7ea, 0xd6eefa], key: 0xfff2d8, power: 3.1, from: [-5, 9, 7], hemi: 1.05, up: 0xe2eeff, down: 0xc0a080, rim: 0xfff0d0, rimP: 1.1, rig: "window", pane: 0xe8f6ff, lamp: .25 },
  evening: { sky: [0x5a5aa0, 0xffb27a], key: 0xffb070, power: 2.3, from: [7, 3.6, 5], hemi: .8, up: 0xb8b4ec, down: 0x8a5a58, rim: 0xffa860, rimP: 1.9, rig: "dusk", pane: 0xffb676, lamp: .85 },
  night: { sky: [0x0e1536, 0x33406c], key: 0x9ab4ff, power: 1.05, from: [-5, 8, 5], hemi: .55, up: 0x7a90e0, down: 0x40324a, rim: 0x90acff, rimP: 1.5, rig: "pool", pane: 0x24335c, lamp: 1.1 },
};
const FLOORS = { wood: [0x9a6a42, (c) => planks(c, [3, 3])], tile: [0xd8c4a4, (c) => tiled(c, [4, 4])], stone: [0x8a8078, (c) => speck(c, [4, 4])], carpet: [0x5a6a80, (c) => speck(c, [6, 6], 2600)], planks: [0x9a7450, (c) => planks(c, [12, 12])], pavement: [0xc8b8a2, (c) => tiled(c, [22, 22], .07)], grass: [0x6fa84c, (c) => speck(c, [16, 16], 2200)], snow: [0xeef4fb, (c) => speck(c, [10, 10], 300)], sand: [0xecd29a, (c) => speck(c, [16, 16], 1400)], road: [0x8fae5a, (c) => speck(c, [16, 16], 1800)], moon: [0xb4b0c0, (c) => speck(c, [12, 12], 900)] };
export const STEP = { wood: "cine_knock_lo", tile: "cine_tap_lo", stone: "cine_tap_lo", carpet: "step2", planks: "cine_knock_lo", pavement: "cine_tap_lo", grass: "step1", snow: "step3", sand: "step3", road: "step1", moon: "step2" };

function sky(g, T, back, seed = 3) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, map: paint(16, 512, (c) => { const a = c.createLinearGradient(0, 0, 0, 512), sp = back === "space"; a.addColorStop(0, sp ? "#070818" : css(T.sky[0])); a.addColorStop(.5, sp ? "#141638" : css(T.sky[1])); a.addColorStop(1, sp ? "#141638" : css(T.sky[1])); c.fillStyle = a; c.fillRect(0, 0, 16, 512); }) });
  const d = M(g, new THREE.SphereGeometry(70, 32, 20), m); d.castShadow = d.receiveShadow = false; d.renderOrder = -5; const r = rnd(seed), night = T === TIME.night || back === "space";
  if (night) for (let i = 0; i < 110; i++) { const a = r() * tau, e = .06 + r() * 1.2, q = glow(g, cos(a) * cos(e) * 62, sin(e) * 62, sin(a) * cos(e) * 62, .5 + r() * .9, 0xdfe8ff, .9); }
  if (T === TIME.night && back !== "space") { O(g, mat(0xfdf6dc, { flat: 1 }), 16, 24, -52, 2.6); glow(g, 16, 24, -51, 17, 0xb8c8ff, .5); }
  if (back === "space") { O(g, mat(0x5a8ac8, { r: .8, glow: .3 }), -18, 15, -50, 6); O(g, mat(0xf2e6d0, { flat: 1 }), -20.5, 16.5, -45.6, 2, .5, .5); }
  const cl2 = []; if (!night) for (let i = 0; i < 9; i++) { const c = G(g, (i - 4) * 13 + r() * 6, 15 + r() * 12, -44 + r() * 8), m2 = mat(T === TIME.evening ? 0xffd2b8 : 0xffffff, { flat: 1 }); for (let j = 0; j < 5; j++) O(c, m2, (j - 2) * 1.7, r() * .8, 0, 1.5 + r() * 1.1, .9 + r() * .5, 1); c.traverse((o) => { o.castShadow = o.receiveShadow = false; }); cl2.push(c); }
  return (t) => cl2.forEach((c, i) => (c.position.x = ((i - 4) * 13 + t * .12 * (1 + i % 3)) ));
}
function backdrop(k, g, kind, T, r = rnd(12)) {
  const far = (c) => mat(new THREE.Color(c).lerp(new THREE.Color(T.sky[1]), .42).getHex(), { r: 1 }), s = G(g); let out = {};
  if (["hills", "forest", "peaks"].includes(kind)) for (let i = -7; i <= 7; i++) { const z = -26 - r() * 10; if (kind === "peaks") { const h = 9 + r() * 10, q = M(s, new THREE.ConeGeometry(h * .75, h, 7), far(0x7c8cab), i * 7 + r() * 3, h / 2 - 1, z); q.rotation.y = r() * 3; const c = M(s, new THREE.ConeGeometry(h * .75 * .42, h * .42, 7), far(0xffffff), q.position.x, h - 1 - h * .2, z); c.rotation.y = q.rotation.y; } else O(s, far(kind === "forest" ? 0x4a7a54 : [0x7fae58, 0x6a9c50, 0x93b868][(i + 9) % 3]), i * 8 + r() * 4, -2.5, z, 9 + r() * 5, 6 + r() * 5, 6); }
  if (kind === "forest") for (let i = 0; i < 34; i++) { const a = r() * 1.5 + .82 + (r() > .5 ? 0 : 0), R = 9 + r() * 9; const q = G(s, -cos(a * 1.0) * R * 1.5, 0, -sin(a) * R); PIECES.pine(q, {}); q.scale.setScalar(1.1 + r() * .8); }
  if (kind === "town" || kind === "city") for (let i = -9; i <= 9; i++) { const h = (kind === "city" ? 9 : 7) + r() * 9, z = kind === "city" ? -16 - r() * 12 : -15 - r() * 5, q = G(s, i * 5.2, kind === "city" ? -8 : 0, z), c = [0xd8a080, 0xc8b898, 0xa8b0c0, 0xc88a78, 0xb8a8c0][abs(i) % 5]; B(q, far(c), 0, h / 2, 0, 4.8, h, 3, 0); for (let y = 1; y < h / 1.8 - 1; y++) for (let x = -1; x <= 1; x++) B(q, T === TIME.night && r() > .45 || T === TIME.evening && r() > .7 ? mat(0xffd890, { flat: 1 }) : far(0x5a708a), x * 1.4, y * 1.8, 1.52, .7, 1, .04, 0); }
  if (kind === "sea") { const m = mat(new THREE.Color(0x2f86b0).lerp(new THREE.Color(T.sky[0]), .25).getHex(), { r: .18, smooth: true }), q = B(s, m, 0, -.32, -34, 130, .5, 60, 0); q.receiveShadow = true; q.castShadow = false; const w = Array.from({ length: 34 }, (_, i) => { const o = B(g, mat(0xf4fbff, { flat: 1, a: .55 }), (r() - .5) * 50, -.05, -5 - r() * 26, 1 + r() * 2.4, .02, .09, 0); o.userData.keep = true; return o; }); const b = G(s, 12, 0, -30); B(b, far(0xc8453a), 0, .4, 0, 4, 1.2, 1.6, .3); B(b, far(0xf6f2ea), .3, 1.5, 0, 1.6, 1.1, 1.2, .1); out.tick = (t) => w.forEach((o, i) => { o.position.x += 0; o.material.opacity = .55; o.scale.x = (1 + (i % 5) * .5) * (.7 + .4 * sin(t * 1.1 + i)); o.position.z = -5 - (i * 7.7 % 26) + .35 * sin(t * .8 + i); }); }
  if (kind === "crowd") { const seats = []; for (let q = 0; q < 6; q++) { const z = -7 - q * 1.05, y = .3 + q * .6; B(s, [0x35507a, 0x2c4468][q % 2], 0, y - .3, z, 34, .9, 1.05, 0); for (let i = 0; i < 30; i++) seats.push([-15.5 + i * 1.06 + (q % 2) * .4, y + .18, z, 0]); } B(s, 0x22355a, 0, 6.8, -14, 40, 7, .3, 0); for (const x of [-11, 11]) { C(s, 0xc8ccd6, x, 6, -13, .2, 12); B(s, mat(0xfffbe8, { glow: 3 }), x, 12, -12.8, 3.2, 1.6, .2, .02); glow(g, x, 12, -12.4, 9, 0xe8f0ff, .5); } out.crowd = crowd(k, g, seats, 5); }
  s.traverse((o) => { if (o.isMesh) o.castShadow = false; }); still(s); return out;
}
function weather(k, g, kind) {
  if (kind === "fog") return () => {}; const n = { rain: 700, snow: 420, leaves: 70 }[kind]; if (!n) return () => {};
  const r = rnd(21), geo = kind === "rain" ? new THREE.BoxGeometry(.008, .34, .008) : kind === "snow" ? new THREE.SphereGeometry(.026, 6, 5) : new THREE.PlaneGeometry(.13, .1), m = new THREE.MeshBasicMaterial({ color: { rain: 0xc4d8ee, snow: 0xffffff, leaves: 0xe08a34 }[kind], transparent: true, opacity: kind === "rain" ? .4 : .92, side: THREE.DoubleSide, depthWrite: false }), im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.castShadow = false; g.add(im);
  const p = Array.from({ length: n }, () => [r() * 18 - 9, r() * 9, r() * 16 - 11, r() * 9]), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(), one = V(1, 1, 1), zero = V(0, 0, 0), c = V();
  // Nothing that falls may pass in front of a face: drops closer than the farthest face in the picture are left out.
  return (t) => { const eye = k.cam.position, far = k.farFace ?? 0; p.forEach(([x, y, z, s], i) => { const fall = { rain: 11, snow: 1.1, leaves: .8 }[kind], Y = ((y - t * fall * (1 + s * .02)) % 9 + 9) % 9, X = x + (kind === "rain" ? 0 : sin(t * .9 + s) * .5) + (kind === "leaves" ? ((t * .7 + s) % 3) : 0); c.set(X, Y, z); const near = c.distanceTo(eye) < far + .5; m4.compose(c, q.setFromEuler(e.set(kind === "leaves" ? t * 2 + s : 0, s, kind === "rain" ? .05 : t + s)), near ? zero : one); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true; };
}
const fixP = (q) => ["left", "right", "back", "front"].includes(q) ? q : "right";

/** A finished place. spot(name) finds any named position; walk holds the floor and what stands on it. */
export function build(k, spec, opt = {}) {
  const room = PLACES[spec.kit] ?? PLACES.living_room;
  const base = opt.life ? fitRoom(room, spec) : room, T = TIME[opt.time ?? spec.time] ?? TIME.day, g = G(k.scene), s = G(g), ticks = [], spots = {}, tops = {}, uses = {}, boxes = [], hideable = [], indoor = !!base.indoor, back = base.back, pal = spec.colors ?? {};
  const map = artwork(spec);
  spec = { ...spec };
  const W = base.w ?? 60, D = base.d ?? 40, H = base.h ?? 3.4, fl = FLOORS[base.floor], fc = hex(pal.floor ?? base.floorColor, fl[0]), wc = hex(pal.wall ?? base.wall, 0x9aa8a0), wc2 = pal.wall ? sh(wc, -.08) : hex(base.wall2, sh(wc, -.08)), lamps = [];
  const field = indoor && map ? windowField(map, spec, W, H) : null;
  const surface = map ? surfaceOf(spec, base, fc) : base.floor;
  const surfaceKey = { pier: "planks", earth: "sand" }[surface] ?? surface;
  const crusted = map && !indoor && dryLake(spec, surface);
  const flooring = indoor ? fl : FLOORS[surfaceKey] ?? fl;
  if (indoor && back !== "space") { const c = sh(wc, -.62), d = M(g, new THREE.SphereGeometry(40, 16, 10), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, color: c })); d.castShadow = d.receiveShadow = false; d.renderOrder = -5; const apron = B(g, mat(sh(fc, -.6), { r: 1 }), 0, -.16, 0, 50, .1, 50, 0); apron.castShadow = false; apron.userData.beyond = true; } else ticks.push(sky(g, T, back));
  const pierDeck = !!map && !indoor && surface === "pier";
  // floor
  if (indoor) B(s, mat(fl[1](fc), { r: .75 }), 0, -.05, 0, W, .1, D, 0).castShadow = false;
  else if (!pierDeck) { const f = back === "sea" ? 13 : 60, o = B(s, mat(crusted ? crust(fc) : flooring[1](fc), { r: .95 }), 0, -.05, back === "sea" ? 2.6 : -4, 90, .1, f, 0); o.castShadow = false; if (surface === "road") { B(s, 0x565660, 0, .0, .4, 90, .02, 3.4, 0).castShadow = false; for (let i = -12; i < 12; i++) B(s, 0xf4ecd0, i * 2.6, .012, .4, 1.3, .01, .12, 0).castShadow = false; } if (surface === "pavement") { B(s, 0x565660, 0, .0, 6.2, 90, .02, 5.6, 0).castShadow = false; B(s, 0xb8b0a4, 0, .03, 3.35, 90, .12, .2, 0); } if (surface === "grass" || surface === "snow") { const r = rnd(5); if (surface === "grass" && back !== "crowd") for (let i = 0; i < 150; i++) { const x = (r() - .5) * 24, z = -6 + r() * 10, q = M(s, new THREE.ConeGeometry(.03, .16 + r() * .12, 4), sh(fc, r() * .3 - .15), x, .07, z); q.rotation.z = (r() - .5) * .5; q.castShadow = false; } if (surface === "snow") for (let i = 0; i < 16; i++) O(s, 0xf4f8fd, (r() - .5) * 26, -.1, -3 - r() * 9, 1.4 + r() * 1.6, .35, 1).castShadow = false; } if (surface === "moon") { const r = rnd(8); for (let i = 0; i < 15; i++) { const q = new THREE.Mesh(new THREE.TorusGeometry(.5 + r() * .7, .1, 8, 24), mat(sh(fc, -.1))); q.position.set((r() - .5) * 22, 0, -8 + r() * 11); q.rotation.x = PI / 2; q.receiveShadow = true; s.add(q); } } }
  // walls: each its own group, hidden while the camera looks through it
  const door = { side: fixP(base.door?.[0]), at: base.door?.[1] ?? 0 };
  if (indoor) {
    const side = { back: [0, -D / 2, 0, W], front: [0, D / 2, PI, W], left: [-W / 2, 0, PI / 2, D], right: [W / 2, 0, -PI / 2, D] };
    for (const [n, [x, z, yaw, len]] of Object.entries(side)) {
      const painted = map && n === "back";
      const w = G(g, x, 0, z); w.rotation.y = yaw; const holes = []; if (door.side === n) holes.push([n === "left" ? -door.at : n === "right" ? door.at : door.at, 0, 1.15, 2.3, "door"]); for (const [q, at] of base.windows ?? []) if (!painted && q === n) holes.push([n === "left" ? -at : at, 1.05, 1.7, 1.35, "win"]); holes.sort((a, b) => a[0] - b[0]);
      const m = mat(walls[base.pattern ?? "plain"](wc, wc2, [max(1, Math.round(len / 2.2)), 1]), { r: .92 }), skirt = mat(sh(wc, -.45), { r: .8 }), slab = (x0, x1, y0, y1) => { if (x1 - x0 < .02 || y1 - y0 < .02) return; const o = B(w, m, (x0 + x1) / 2, (y0 + y1) / 2, -.08, x1 - x0, y1 - y0, .16, 0); o.castShadow = false; if (painted) paintedWall(w, map, len, H, x0, x1, y0, y1); else if (base.pattern === "half" && y0 < 1.2) { const h = min(1.2, y1) - y0; B(w, mat(wc2, { r: .9 }), (x0 + x1) / 2, y0 + h / 2, .006, x1 - x0, h, .02, 0).castShadow = false; B(w, sh(wc2, -.3), (x0 + x1) / 2, min(1.2, y1), .015, x1 - x0, .06, .04, 0); } if (y0 === 0) B(w, skirt, (x0 + x1) / 2, .07, .02, x1 - x0, .14, .05, 0); };
      let px = -len / 2; for (const [hx, y0, hw, hh, kind] of holes) { slab(px, hx - hw / 2, 0, H); slab(hx - hw / 2, hx + hw / 2, 0, y0); slab(hx - hw / 2, hx + hw / 2, y0 + hh, H); px = hx + hw / 2; const fr = mat(kind === "door" ? sh(0x7a4a2c, 0) : 0xf6efe2, { r: .7 }); for (const d of [-1, 1]) B(w, fr, hx + d * (hw / 2 + .04), y0 + hh / 2, .0, .1, hh + .1, .24, .02); B(w, fr, hx, y0 + hh + .04, 0, hw + .18, .1, .24, .02);
        if (kind === "win") { B(w, fr, hx, y0 - .04, .05, hw + .24, .09, .3, .02); B(w, fr, hx, y0 + hh / 2, -.04, .05, hh, .05, 0); B(w, fr, hx, y0 + hh / 2, -.04, hw, .05, .05, 0); if (back !== "space") P(w, mat(T.pane, { flat: 1 }), hx, y0 + hh / 2, -.13, hw, hh); else P(w, mat(0x141638, { flat: 1 }), hx, y0 + hh / 2, -.13, hw, hh); if (back === "moving") { const q = Array.from({ length: 5 }, (_, i) => { const o = B(w, mat(sh(T.pane, -.25 - .06 * i), { flat: 1 }), hx, y0 + .3 + i * .1, -.11 + i * .002, .5, .5 + i * .08, .002, 0); o.userData.keep = true; return o; }); ticks.push((t) => q.forEach((o, i) => { const u = ((t * 1.6 + i * .37) % 1); o.position.x = hx - hw / 2 + .28 + u * (hw - .56); })); } else if (T !== TIME.night) glow(w, hx, y0 + hh / 2, .1, 2.6, T.pane, .22); if (["day", "evening", "morning"].includes(opt.time ?? spec.time ?? "day") && back !== "moving") for (const d of [-1, 1]) for (let i = 0; i < 3; i++) C(w, mat(hex(pal.accent, 0xf4e6cc), { r: .95 }), hx + d * (hw / 2 + .02 + i * .1), y0 + hh / 2 - .1, .1 + .02 * (i % 2), .06, hh + .5); }
        else { const leaf = G(w, hx - hw / 2, 0, .0), dc = hex(pal.door, 0x8a5230); leaf.userData.keep = true; B(leaf, mat(dc, { r: .55 }), hw / 2, y0 + hh / 2, 0, hw - .02, hh - .02, .07, .02); for (const y of [.62, 1.62]) B(leaf, sh(dc, .1), hw / 2, y, .03, hw - .34, .72, .03, .02); O(leaf, mat(0xe0a82e, { m: .5, r: .4, smooth: true }), hw - .14, 1.05, .08, .045); P(w, mat(T === TIME.night ? 0x1a2450 : 0xffecc4, { flat: 1 }), hx, y0 + hh / 2, -.5, hw + .8, hh + .4); uses.door = (u) => (leaf.rotation.y = -1.9 * u); } }
      slab(px, len / 2, 0, H); if (map && !painted) sideWall(w, spec, len, H, holes); still(w); outline(w, .3); hideable.push({ o: w, n: V(sin(yaw), 0, cos(yaw)), p: V(x, 0, z) });
    }
    const roof = G(g);
    const c = B(roof, sh(wc, map ? -.08 : .35), 0, H + .05, 0, W, .1, D, 0);
    c.castShadow = false;
    if (map) { ceilingDetails(roof, spec, W, H, D); still(roof); }
    hideable.push({ o: roof, n: V(0, -1, 0), p: V(0, H, 0) });
    const q = { back: [door.at, -D / 2 + .75, 0], front: [-door.at, D / 2 - .75, PI], left: [-W / 2 + .75, door.at, PI / 2], right: [W / 2 - .75, door.at, -PI / 2] }[door.side]; spots.door = { x: q[0], z: q[1], yaw: q[2] }; const o = { back: [0, -1.6], front: [0, 1.6], left: [-1.6, 0], right: [1.6, 0] }[door.side]; spots.outside = { x: q[0] + o[0], z: q[1] + o[1], yaw: q[2], out: 1 };
  } else { Object.assign(spots, { door: { x: 7.4, z: .6, yaw: -PI / 2, out: 1 }, outside: { x: 9, z: .6, yaw: -PI / 2, out: 1 } }); }
  if (map && !indoor) panorama(g, map, opt.time ?? spec.time);
  if (map && !indoor) ticks.push(groundDetail(s, k, map, surface, base, fc));
  const bd = (!indoor || back === "space") && !map ? backdrop(k, g, back, T) : {}; if (bd.tick) ticks.push(bd.tick);
  // furniture
  const list = [...base.pieces.filter(([n, , , , , a]) => !(spec.remove ?? []).includes(a ?? n)), ...(spec.add ?? []).map((a) => [a.piece, a.x, a.z, a.turn ?? 0, a, a.id])], frozen = G(g);
  if (pierDeck) pier(s, list, fc);
  for (const [name, x, z, yaw = 0, o0 = {}, alias = name] of list) {
    const mineralBed = crusted && name === "bush" && !o0.id && !spec.change?.[alias];
    const fn = mineralBed ? (p) => mineral(p, fc) : PIECES[name], custom = opt.custom?.[name], o = { ...o0, ...(spec.change?.[alias] ?? {}), lit: T === TIME.night || T === TIME.evening ? 1 : 0 }; if (!fn && !custom) continue;
    if (map && indoor) preparePiece(name, o, spec, alias, H);
    if (field && name === "kitchen" && Math.abs(yaw) < .16 && Math.abs(field.x - x) < field.w / 2 + 1.38 &&
      Math.abs(field.y - 1.95) < field.h / 2 + .35) o.clearWindow = true;
    if (o.goods === "*") o.goods = spec.goods ?? "jars"; if (o.text === "*") o.text = spec.sign; const draft = pierDeck && name === "rowboat" ? -.205 : 0; const live = G(null, x, (o.on ?? 0) + draft, z); live.rotation.y = yaw; frozen.add(live);
    const r = custom ? { box: [.4, .4, .8], ...custom(live, o) } : fn(live, o) ?? {}; const c = cos(yaw), n = sin(yaw), at = (lx, lz) => [x + c * lx + n * lz, z - n * lx + c * lz]; for (const q of [r.keep].flat().filter(Boolean)) q.userData.keep = true;
    const near = (r.box?.[1] ?? .2) + .52, [fx, fz] = at(0, near), [bx, bz] = at(0, -near), sp = (spots[alias] = { x: fx, z: fz, yaw: yaw + PI, piece: 1, cx: x, cz: z, h: r.box?.[2] ?? 1, w: r.box?.[0] ?? .5 }); spots["behind " + alias] = { x: bx, z: bz, yaw, piece: 1, cx: x, cz: z, h: sp.h, w: sp.w };
    if (r.box && !r.onTop) { const [hw, hd, h] = r.box, ex = abs(c) * hw + abs(n) * hd, ez = abs(n) * hw + abs(c) * hd; boxes.push({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, h, alias }); }
    const seat = (q, i) => { const [sx, sz] = at(q[0], q[2]); (sp.seats ??= []).push({ x: sx, z: sz, y: q[1] + draft, yaw: yaw + (q[4] ?? 0), legs: q[3], swivel: name === "rowboat" || name === "stool" }); }; if (r.seat) seat(r.seat); r.seats?.forEach(seat); if (r.bed) { const [sx, sz] = at(r.bed[0], r.bed[2]); sp.bed = { x: sx, z: sz, y: r.bed[1], yaw }; }
    if (opt.life && name === "desk" && !list.some(([piece, px, pz]) =>
      piece === "computer" && Math.hypot(x - px, z - pz) < 1)) r.top = [1.47, .737, .79];
    if (r.top) { const [w, d, h, ox = 0, oz = 0] = r.top, [tx2, tz] = at(ox, oz); tops[alias] = { x: tx2, z: tz, y: h + (o.on ?? 0), w, d, yaw, n: 0 }; }
    for (const [q, [lx, , lz, ly]] of Object.entries(r.place ?? {})) { const [sx, sz] = at(lx, lz); if (q === "front") Object.assign(sp, { x: sx, z: sz, yaw: yaw + ly }); else spots[q === "behind" ? "behind " + alias : q === "door" ? alias + " door" : q] = { x: sx, z: sz, yaw: yaw + ly }; }
    if (r.stand) for (const [q, p] of Object.entries(r.stand)) { const [sx, sz] = at(p[0], p[2]); spots[q] = { x: sx, z: sz, y: p[1], yaw }; }
    if (r.tick) ticks.push(r.tick); if (r.use) uses[alias] = r.use; if (r.amb) spec.amb = r.amb;
    if (r.light) { const [lx, ly, lz, col, pw] = r.light, [sx, sz] = at(lx, lz); if (lamps.length < 3) lamps.push([sx, ly + (o.on ?? 0), sz, col, pw * T.lamp]); } if (r.wheels) { const w = r.wheels, b = r.keep; uses[alias] = (u, t) => { b.position.x = u * 14; w.forEach((q) => (q.rotation.z = -u * 40)); }; sp.vehicle = b; }
    if (map) {
      const move = finishPiece(live, name, o);
      if (move) uses[alias] = move;
      if (indoor && name === "door_frame") {
        // A secondary doorway belongs to its wall. It has to leave
        // with the wall when a reverse shoots through the back of it.
        live.userData.keep = true;
        hideable.push({ o: live, n: V(n, 0, c), p: V(x, 0, z) });
      }
    }
    if (map && indoor) joinery(live, name, o, spec, Math.abs(yaw) < .12 ? D * .5 + z : 0);
    if (map && !indoor && name === "door_frame") entrance(g, hideable, spec, surface, x, z, yaw);
    outline(live, indoor ? .06 : .12);
  }
  still(frozen); still(s);
  const xw = indoor ? [-W / 2 + .5, W / 2 - .5] : [-7.5, 7.5], zw = indoor ? [-D / 2 + .5, D / 2 - .45] : back === "sea" ? [-2.4, 3] : [-2.9, 3];
  Object.assign(spots, { center: { x: 0, z: .55, yaw: 0 }, left: { x: max(xw[0] + .2, -2.2), z: .7, yaw: .5 }, right: { x: min(xw[1] - .2, 2.2), z: .7, yaw: -.5 }, front: { x: 0, z: min(zw[1] - .2, 1.8), yaw: 0 }, back: { x: .4, z: max(zw[0] + .4, -1.6), yaw: 0 }, "far left": { x: xw[0] + .2, z: .8, yaw: PI / 2 }, "far right": { x: xw[1] - .2, z: .8, yaw: -PI / 2 } });
  k.light({ sky: T.sky[1], key: T.key, power: T.power * (indoor ? .82 : 1), from: indoor ? [T.from[0] * .55, 7, 6] : T.from, hemi: T.hemi * (indoor ? .85 : 1), up: indoor ? 0xfff0dc : T.up, down: T.down, rim: T.rim, rimP: T.rimP, rimFrom: [4, 6, -6], area: indoor ? 7 : 9.5 });
  for (const [x, y, z, c, p] of lamps) { const l = new THREE.PointLight(c, p, 9, 1.4); l.position.set(x, y, z); g.add(l); k.lamps.push([l, p]); }
  const atmosphere = weather(k, g, opt.weather ?? spec.weather);
  if (map) k.atmosphere = atmosphere;
  else ticks.push(atmosphere);
  if (opt.weather === "rain" || spec.weather === "rain") spec.amb = "amb_rain";
  return { g, window: field, spots, tops, uses, boxes, hideable, indoor, bounds: [...xw, ...zw], size: [W, H, D], rig: indoor ? T.rig : "set", night: T === TIME.night, floor: FLOORS[surfaceKey] ? surfaceKey : base.floor, tone: spec.amb ?? { birds: "amb_wind", wind: "amb_wind", street: "amb_wind", sea: "if_sea", room: "if_room", train: "if_motor", hum: "if_hum", crowd: "if_gym1" }[base.tone] ?? "if_room", crowd: bd.crowd, tick: (t) => ticks.forEach((f) => f(t)), T };
}
