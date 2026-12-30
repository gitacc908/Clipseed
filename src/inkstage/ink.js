// Ink Stage drawing kit: rough ink outlines, tapered hatching, engraved line shading and a light pass.
import { scaleAt, project } from "../../shared/inkstage.ts";
export const { sin, cos, PI, abs, min, max, hypot, atan2, sqrt, floor, round, acos, sign } = Math, TAU = PI * 2;
export const INK = "#1e1229", CREAM = "#fdf3dc";
export const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, u) => a + (b - a) * u, lin = (a, b, x) => cl((x - a) / (b - a || 1e-6));
export const h1 = (n) => { let x = Math.imul((n | 0) ^ 0x5bd1e995, 0x27d4eb2d); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
export const noise = (x, s = 0) => { const i = floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(h1(i * 131 + s * 7919), h1((i + 1) * 131 + s * 7919), u) * 2 - 1; };
// ───── timing
export const E = { io: (u) => (u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2), out: (u) => 1 - (1 - u) ** 3, in: (u) => u * u, lin: (u) => u, soft: (u) => u * u * (3 - 2 * u), back: (u) => { const k = u - 1; return 1 + 2.6 * k ** 3 + 1.6 * k * k; }, hold: () => 0 };
/** keys: [time, value, ease into it, seconds the move takes]. The value rests until its move begins, so poses snap and hold. */
export function key(t, ks) {
  let v = ks[0][1];
  for (let i = 1; i < ks.length; i++) { const [at, to, e = "io", d = .2] = ks[i]; if (t <= at) break; const u = E[e](cl((t - at) / d)); v = Array.isArray(to) ? to.map((b, j) => mix(v[j], b, u)) : typeof to === "number" ? mix(v, to, u) : to; }
  return v;
}
// ───── shapes are lists of points
export const curve = (p, closed = true, n = 7) => { const o = [], L = p.length, at = (i) => (closed ? p[(i + L) % L] : p[cl(i, 0, L - 1)]); for (let i = 0; i < (closed ? L : L - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < n; j++) { const u = j / n, u2 = u * u, u3 = u2 * u; o.push([0, 1].map((k) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u3))); } } if (!closed) o.push(p[L - 1]); return o; };
export const ell = (x, y, a, b = a, s = 0, e = TAU, n = 30) => Array.from({ length: n + (e - s < TAU - .01 ? 1 : 0) }, (_, i) => [x + cos(s + (e - s) * i / n) * a, y + sin(s + (e - s) * i / n) * b]);
export const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const rbox = (x, y, w, h, r) => [...ell(x + r, y + r, r, r, PI, PI * 1.5, 6), ...ell(x + w - r, y + r, r, r, PI * 1.5, TAU, 6), ...ell(x + w - r, y + h - r, r, r, 0, PI / 2, 6), ...ell(x + r, y + h - r, r, r, PI / 2, PI, 6)];
const sub = (p, closed, step = 8) => { const o = [], L = p.length; for (let i = 0; i < (closed ? L : L - 1); i++) { const a = p[i], b = p[(i + 1) % L], n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 0; j < n; j++) o.push([mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); } if (!closed) o.push(p[L - 1]); return o; };
export const rough = (p, amp, seed, closed = true, wl = 15) => { const q = sub(p, closed), n = q.length; let l = 0; return q.map((a, i) => { const b = q[(i + 1) % n], z = q[(i - 1 + n) % n]; let dx = b[0] - z[0], dy = b[1] - z[1]; const d = hypot(dx, dy) || 1; l += hypot(a[0] - z[0], a[1] - z[1]) % 60; const k = amp * (noise(l / wl, seed) + .5 * noise(l / (wl * .4), seed + 5)); return [a[0] - dy / d * k, a[1] + dx / d * k]; }); };
export const trace = (g, p, closed = true) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (closed) g.closePath(); };
/** Colour with a hand-cut ink edge. The edge and the colour wobble separately, so the line swells and thins. */
export function shape(g, p, fill, { w = 6, seed = 1, ink = INK, closed = true, amp } = {}) {
  const a = amp ?? min(1.7, w * .22); g.lineJoin = g.lineCap = "round";
  if (w) { trace(g, rough(p, a, seed, closed), closed); g.strokeStyle = ink; g.lineWidth = w * 2; g.stroke(); }
  if (fill) { trace(g, rough(p, a, seed + 31, closed), closed); g.fillStyle = fill; g.fill(); }
}
/** A strip with its own width along a centre line. Wobble follows the point number, so it stays put while a limb bends. */
export function ribbon(c, wf, grow = 0, seed = 1, amp = 1, caps = true) {
  const n = c.length, L = [], R = [], nr = c.map((_, i) => { const a = c[max(0, i - 1)], b = c[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy) || 1; return [-dy / d, dx / d]; });
  c.forEach(([x, y], i) => { const w = wf(i / (n - 1)) / 2 + grow; L.push([x - nr[i][0] * (w + noise(i * .9, seed) * amp), y - nr[i][1] * (w + noise(i * .9, seed) * amp)]); R.push([x + nr[i][0] * (w + noise(i * .9, seed + 3) * amp), y + nr[i][1] * (w + noise(i * .9, seed + 3) * amp)]); });
  const cap = (i, w, dir) => { const [nx, ny] = nr[i], o = []; for (let k = 1; k < 8; k++) { const a = PI * k / 8, s = dir; o.push([c[i][0] - s * nx * w * cos(a) + s * ny * w * sin(a), c[i][1] - s * ny * w * cos(a) - s * nx * w * sin(a)]); } return o; };
  return caps ? [...L, ...(caps === "start" ? [] : cap(n - 1, wf(1) / 2 + grow, 1)), ...R.reverse(), ...cap(0, wf(0) / 2 + grow, -1)] : [...L, ...R.reverse()];
}
/** An ink mark: thick in the middle or at one end, never a plain stroke. */
export const mark = (g, p, w, col = INK, taper = "both", seed = 1) => { const c = p.length < 6 ? curve(p, false, 6) : p, f = { both: (u) => w * (.35 + .65 * sin(PI * cl(u, .04, .96)) ** .6), end: (u) => w * (1 - u) ** .7 + .4, start: (u) => w * u ** .7 + .4, none: () => w }[taper]; trace(g, ribbon(c, f, 0, seed, w * .1, taper === "none")); g.fillStyle = col; g.fill(); };
/** A shadow tooth: wide on the edge of a form, sharp inside it. */
export const wedge = (g, x, y, a, len, w, col = INK) => { const c = cos(a), s = sin(a); g.beginPath(); g.moveTo(x - s * w / 2, y + c * w / 2); g.quadraticCurveTo(x + c * len * .5 - s * w * .18, y + s * len * .5 + c * w * .18, x + c * len, y + s * len); g.quadraticCurveTo(x + c * len * .5 + s * w * .3, y + s * len * .5 - c * w * .3, x + s * w / 2, y - c * w / 2); g.fillStyle = col; g.fill(); };
export const clip = (g, p, fn) => { g.save(); trace(g, p); g.clip(); fn(); g.restore(); };
export const at = (g, x, y, a, fn, sx = 1, sy = sx) => { g.save(); g.translate(x, y); if (a) g.rotate(a); if (sx !== 1 || sy !== 1) g.scale(sx, sy); fn(g); g.restore(); };
// ───── canvases that are drawn once
/** The sets of a long film would fill the memory, so only the latest big drawings are kept. */
const store = new Map(), KEEP = 60e6, blank = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
export function card(name, w, h, res, fn) { let c = store.get(name); if (c) { store.delete(name); store.set(name, c); return c; } const cv = blank(w * res, h * res), g = cv.getContext("2d"); g.scale(res, res); fn(g, w, h); store.set(name, (c = { cv, w, h, n: cv.width * cv.height })); let sum = 0; for (const [k, v] of [...store].reverse()) { sum += v.n; if (sum > KEEP && k !== name) { v.cv.width = v.cv.height = 1; store.delete(k); } } return c; }
export const put = (g, c, x = 0, y = 0) => g.drawImage(c.cv, x, y, c.w, c.h);
/** Engraver's lines: broken, uneven, running across. They are part of the set and move with it. */
export function engrave(g, x, y, w, h, { gap = 7, col = INK, a = .3, seed = 1, thick = 2.2, breaks = .25, shade } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = col;
  for (let j = 0, yy = y + gap / 2; yy < y + h; yy += gap, j++) for (let xx = x - h1(j * 7 + seed) * 160; xx < x + w;) {
    const id = j * 911 + floor(xx) + seed * 77, len = 70 + h1(id) * 330, on = h1(id + 1) > breaks, cx = cl(xx + len / 2, x, x + w), k = shade ? shade((cx - x) / w, (yy - y) / h) : 1;
    if (on && k > .03) { g.globalAlpha = a * min(1, .55 + k * .5); const th = thick * k * (.5 + h1(id + 2) * .7), sag = (h1(id + 3) - .5) * 2; g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + len * .5, yy - th + sag, xx + len, yy + sag * .5); g.quadraticCurveTo(xx + len * .5, yy + th + sag, xx, yy); g.fill(); }
    xx += len * (on ? .96 : .4);
  } g.restore();
}
// ───── the stage: flat cards and floors in real space. y goes down, the ground is 0, z goes away from us.
export class Cam {
  constructor(c) { Object.assign(this, c); }
  s(z) { return scaleAt(this, z); }
  p(x, y, z) { return project(this, x, y, z); }
  put(g, x, y, z, fn, k = 1) { if (z - this.z < 90) return; const s = this.s(z), [a, b] = this.p(x, y, z); g.save(); g.translate(a, b); g.scale(s * k, s * k); fn(g); g.restore(); }
  quad(g, pts, fill) { trace(g, pts.map((q) => this.p(...q))); if (fill) { g.fillStyle = fill; g.fill(); } }
}
const layers = {}; export const layer = (n, w, h) => { const c = (layers[n] ??= blank(w, h)), g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, w, h); return g; };
/** Light: a dark sheet with bright shapes added, multiplied over the picture. */
const lightMap = (ambient, fn) => { const L = layer("light", 960, 540); L.fillStyle = ambient; L.fillRect(0, 0, 960, 540); L.scale(.5, .5); L.globalCompositeOperation = "lighter"; fn(L); return L.canvas; };
export function light(g, ambient, fn) { const m = lightMap(ambient, fn); g.save(); g.globalCompositeOperation = "multiply"; g.drawImage(m, 0, 0, 1920, 1080); g.restore(); }
/** Actors get their own sheet and their own light, so a beam on the wall never cuts across a face. */
export function troupe(g, ambient, lit, fn) {
  const W = g.canvas.width, H = g.canvas.height, k = W / 1920, A = layer("cast", W, H); A.setTransform(k, 0, 0, k, 0, 0); fn(A);
  const m = lightMap(ambient, lit), B = layer("mask", W, H); B.drawImage(m, 0, 0, W, H); B.globalCompositeOperation = "destination-in"; B.drawImage(A.canvas, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(A.canvas, 0, 0); g.globalCompositeOperation = "multiply"; g.drawImage(B.canvas, 0, 0); g.restore();
}
export const pool = (g, x, y, rx, ry, col, a = 1, hard = .3) => { g.save(); g.translate(x, y); g.scale(rx, ry); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, col); r.addColorStop(hard, col); r.addColorStop(1, col.slice(0, 7) + "00"); g.globalAlpha *= a; g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); };
export const beam = (g, [x0, y0], w0, [x1, y1], w1, col, a0 = .5, a1 = .05) => { const d = hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d, r = g.createLinearGradient(x0, y0, x1, y1), hx = (v) => round(cl(v) * 255).toString(16).padStart(2, "0"); r.addColorStop(0, col + hx(a0)); r.addColorStop(1, col + hx(a1)); trace(g, [[x0 - nx * w0, y0 - ny * w0], [x1 - nx * w1, y1 - ny * w1], [x1 + nx * w1, y1 + ny * w1], [x0 + nx * w0, y0 + ny * w0]]); g.fillStyle = r; g.fill(); };
export const dust = (g, t, n = 26, a = .35, col = "#fff2cf") => { for (let i = 0; i < n; i++) { const x = (h1(i) * 2100 + t * (6 + h1(i + 50) * 14)) % 2000 - 40, y = h1(i + 99) * 1080 + sin(t * .6 + i) * 22; g.globalAlpha = a * (.4 + .6 * sin(t * 1.1 + i * 2) ** 2); g.fillStyle = col; g.beginPath(); g.arc(x, y, 1.4 + h1(i + 7) * 2, 0, TAU); g.fill(); } g.globalAlpha = 1; };
export const vignette = (g, a = .5, col = "#160a22") => { const r = g.createRadialGradient(960, 520, 520, 960, 540, 1180); r.addColorStop(0, col + "00"); r.addColorStop(1, col + round(a * 255).toString(16).padStart(2, "0")); g.fillStyle = r; g.fillRect(0, 0, 1920, 1080); };
/** Hand lettering. Scripts the hand font lacks fall back to a rounded face. */
export const FONT = `"Patrick Hand SC", "Nunito", "Zen Kaku Gothic New", "Noto Sans CJK JP", "Noto Sans CJK SC", sans-serif`;
export const say = (g, s, x, y, size, col = INK, align = "center") => { g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = col; g.fillText(s, x, y); };

/** Shrinks lettering until it fits its box. */
export const fit = (g, s, width, size) => { g.font = `${size}px ${FONT}`; const w = g.measureText(s).width; return w > width ? size * width / w : size; };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = (v) => "#" + v.map((n) => round(cl(n, 0, 255)).toString(16).padStart(2, "0")).join("");
/** Mixes two colours: tint("#a2334b", "#1e1229", .3) is a shadow of the first. */
export const tint = (a, b, u) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => mix(v, y[i], u))); };
/** "M0 0L10 0Q…Z" as points, so a written shape gets the same hand-cut edge as everything else. */
export function points(d) {
  const o = [], n = d.match(/[MLQCZ]|-?\d*\.?\d+/g) ?? []; let i = 0, c = "", p = [0, 0], closed = false; const num = () => Number(n[i++]);
  while (i < n.length) {
    if (/[MLQCZ]/.test(n[i])) c = n[i++];
    if (c === "Z") { closed = true; continue; }
    if (c === "M" || c === "L") { p = [num(), num()]; o.push(p); if (c === "M") c = "L"; }
    else if (c === "Q") { const a = [num(), num()], b = [num(), num()]; for (let k = 1; k <= 8; k++) { const u = k / 8; o.push([0, 1].map((j) => (1 - u) ** 2 * p[j] + 2 * u * (1 - u) * a[j] + u * u * b[j])); } p = b; }
    else if (c === "C") { const a = [num(), num()], b = [num(), num()], e = [num(), num()]; for (let k = 1; k <= 12; k++) { const u = k / 12, v = 1 - u; o.push([0, 1].map((j) => v ** 3 * p[j] + 3 * v * v * u * a[j] + 3 * v * u * u * b[j] + u ** 3 * e[j])); } p = e; }
    else break;
  }
  return { p: o, closed };
}
