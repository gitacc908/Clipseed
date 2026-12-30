// The puppets. Everyone faces right in their own space and is mirrored to face left, shading included.
import { INK, CREAM, sin, cos, PI, abs, min, max, hypot, atan2, acos, TAU, cl, mix, h1, noise, curve, ell, rbox, shape, ribbon, mark, wedge, clip, at, trace } from "./ink.js";
const ik = (S, H, a, b, bend) => { const d0 = hypot(H[0] - S[0], H[1] - S[1]), k = cl(d0 / ((a + b) * .985), 1, 1.22); a *= k; b *= k; const d = cl(d0, abs(a - b) + 3, (a + b) * .998), th = atan2(H[1] - S[1], H[0] - S[0]); const A = acos(cl((a * a + d * d - b * b) / (2 * a * d), -1, 1)); return [[S[0] + cos(th + bend * A) * a, S[1] + sin(th + bend * A) * a], [S[0] + cos(th) * d, S[1] + sin(th) * d]]; };
const bent = (A, B, C, n = 13) => { const r = .34, p = [mix(B[0], A[0], r), mix(B[1], A[1], r)], q = [mix(B[0], C[0], r), mix(B[1], C[1], r)], o = []; for (let i = 0; i < n; i++) o.push([mix(A[0], p[0], i / n), mix(A[1], p[1], i / n)]); for (let i = 0; i < 6; i++) { const u = i / 6; o.push([0, 1].map((k) => (1 - u) ** 2 * p[k] + 2 * u * (1 - u) * B[k] + u * u * q[k])); } for (let i = 0; i <= n; i++) o.push([mix(q[0], C[0], i / n), mix(q[1], C[1], i / n)]); return o; };
/** One arm or leg: ink below, colour above, then teeth of shadow on the side away from the light. */
export function limb(g, A, B, C, w, col, { ink = INK, ow = 6, seed = 1, teeth = 1, from = .2, to = .95, soft, hem = 0 } = {}) {
  if (hem) { const d = hypot(C[0] - B[0], C[1] - B[1]) || 1; C = [C[0] - (C[0] - B[0]) / d * hem, C[1] - (C[1] - B[1]) / d * hem]; }
  const c = bent(A, B, C), wf = (u) => (u < .5 ? mix(w[0], w[1], u * 2) : mix(w[1], w[2], u * 2 - 1)), n = c.length;
  if (ow) { const cc = hem ? [...c, [c[n - 1][0] + (c[n - 1][0] - c[n - 2][0]) * ow / (hypot(c[n - 1][0] - c[n - 2][0], c[n - 1][1] - c[n - 2][1]) || 1), c[n - 1][1] + (c[n - 1][1] - c[n - 2][1]) * ow / (hypot(c[n - 1][0] - c[n - 2][0], c[n - 1][1] - c[n - 2][1]) || 1)]] : c; trace(g, ribbon(cc, wf, ow, seed, ow * .2, hem ? "start" : true)); g.fillStyle = ink; g.fill(); }
  const body = ribbon(c, wf, 0, seed + 9, 1.1, hem ? "start" : true); trace(g, body); g.fillStyle = col; g.fill();
  if (!teeth) return;
  clip(g, body, () => { for (let i = 1; i < n - 1; i++) { const u = i / (n - 1); if (u < from || u > to || h1(i + seed * 13) < .22) continue; const a = c[i - 1], b = c[i + 1], d = hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; if (nx * .55 + ny * .85 < 0) { nx = -nx; ny = -ny; } const r = wf(u) / 2, near = 1 - min(1, abs(u - .5) * 2.4); wedge(g, c[i][0] + nx * (r + 2), c[i][1] + ny * (r + 2), atan2(-ny, -nx) + .35 * (h1(i + seed) - .2), wf(u) * (.24 + .3 * h1(i * 3 + seed) + near * .16) * teeth, soft ? 3 : 7.5, soft ?? INK); } });
}
// finger: [x, y, angle°, length]
const F = {
  rest: [[24, -9, 12, 21], [26, -2, 15, 23], [25, 5, 19, 21], [21, 11, 25, 16]], fist: [[24, -10, 0, 7], [26, -3, 0, 7], [25, 4, 0, 7], [22, 11, 0, 6]], point: [[25, -10, -2, 35], [25, -2, 14, 7], [24, 5, 14, 7], [21, 11, 14, 6]],
  two: [[25, -10, -10, 34], [26, -2, 8, 36], [24, 6, 14, 7], [21, 12, 14, 6]], three: [[24, -11, -16, 33], [26, -3, 0, 36], [25, 6, 15, 33], [20, 13, 20, 6]], open: [[24, -12, -26, 30], [27, -4, -7, 34], [26, 5, 11, 32], [21, 13, 30, 26]], flat: [[25, -11, -3, 28], [27, -4, 0, 31], [26, 4, 2, 29], [23, 11, 5, 23]],
}, TH = { rest: [5, -11, -14, 20], fist: [8, 6, -34, 19], point: [8, 7, -30, 18], two: [8, 8, -24, 19], three: [8, 8, -24, 17], open: [5, -13, -74, 24], flat: [5, -13, -48, 19] };
export function hand(g, x, y, a, kind, D, o = {}) {
  const ink = D.flat ? CREAM : INK, ow = D.flat ? 0 : 5, col = o.glove ?? D.skin, fs = F[kind], th = TH[kind], seg = ([fx, fy, d, l]) => { const r = d * PI / 180; return Array.from({ length: 5 }, (_, i) => [fx - 8 + cos(r) * (l + 8) * i / 4, fy + sin(r) * (l + 8) * i / 4]); };
  at(g, x, y, a, () => { const palm = rbox(-6, -16, 36, 32, 12), all = [...fs.map((f) => [seg(f), 12.4]), [seg(th), 12.4]];
    if (ow) { for (const [c, w] of all) { trace(g, ribbon(c, () => w, ow, 3, .8)); g.fillStyle = ink; g.fill(); } shape(g, palm, col, { w: ow, seed: 4, ink }); }
    trace(g, palm); g.fillStyle = col; g.fill(); const thin = D.flat ? 1.7 : 2.6;
    for (const [c, w] of all) { trace(g, ribbon(c, () => w, thin * .55, 3, .5)); g.fillStyle = D.flat ? D.line : INK; g.fill(); trace(g, ribbon(c, () => w, -thin * .45, 3, .5)); g.fillStyle = col; g.fill(); }
    g.fillStyle = col; g.fillRect(6, -10, 16, 20);
  }, o.k ?? 1, (o.k ?? 1) * (o.flip ? -1 : 1));
}
const shoe = (g, x, y, a, D, seed) => at(g, x, y, a, () => { const p = curve([[-17, -16], [12, -17], [22, -3], [48, 3], [57, 15], [54, 23], [-18, 23], [-21, 6]]); shape(g, p, D.shoe, { w: D.flat ? 3 : 6, ink: D.flat ? CREAM : INK, seed }); clip(g, p, () => { g.fillStyle = D.sole ?? INK; g.fillRect(-30, 15, 100, 20); if (!D.flat) mark(g, [[-10, -6], [14, -4]], 3, "#ffffff55"); }); });
const auto = (t, s) => { const c = 2.5 + h1(s) * 2.1, p = (t + h1(s + 4) * c) % c; return p < .042 ? .5 : p < .125 ? 0 : p < .167 ? .45 : 1; };
export function eyes(g, D, P, t, x, y, r) {
  const lid = min(P.lid ?? 1, P.noBlink ? 1 : auto(t, D.seed)), [lx, ly] = P.look ?? [0, 0], gap = D.gap ?? r * 1.12, wide = P.wide ?? 1;
  for (const s of [-1, 1]) at(g, x + s * gap, y, 0, () => { const R = r * wide * (s > 0 ? .95 : 1), O = ell(0, 0, R, R * 1.04);
    if (lid < .08) { if (!D.flat) shape(g, O, D.skin, { w: 0 }); mark(g, [[-R, R * .1], [0, R * .55], [R, R * .1]], D.flat ? 3.4 : 5, D.flat ? D.line : INK); return; }
    shape(g, O, "#fffdf4", { w: D.flat ? 0 : 4.2, seed: 7 + s, amp: .6 });
    clip(g, O, () => { const px = lx * R * .5, py = ly * R * .5, pr = r * (P.pupil ?? .43); g.fillStyle = "#17101f"; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(px - pr * .35, py - pr * .35, pr * .3, 0, TAU); g.fill();
      if (lid < .97) { const yy = -R * 1.1 + 2.2 * R * (1 - lid); g.fillStyle = D.lid ?? D.skin; g.fillRect(-R - 2, -R - 6, R * 2 + 4, yy + R + 6); g.fillStyle = D.flat ? D.line : INK; g.fillRect(-R - 2, yy - 1.6, R * 2 + 4, D.flat ? 2.6 : 3.6); } });
  });
}
const grit = (g, D) => { const p = rbox(-14, -7, 28, 14, 5); shape(g, p, "#fffdf4", { w: D.flat ? 2.4 : 3.6, seed: 3, ink: D.flat ? "#0b2c35" : INK }); for (const x of [-6, 1, 8]) mark(g, [[x, -6], [x, 6]], 2, D.flat ? "#0b2c35" : INK, "none"); mark(g, [[-13, 0], [13, 0]], 2, D.flat ? "#0b2c35" : INK, "none"); };
const mouths = { flat: [[-13, 0], [0, 1], [13, -1]], smile: [[-15, -4], [-2, 5], [14, -6]], frown: [[-13, 4], [0, -3], [13, 5]], wavy: [[-14, 1], [-7, -4], [0, 3], [7, -3], [14, 3]], smirk: [[-10, 2], [3, 3], [14, -5]] };
export const mouth = (g, x, y, kind, D) => at(g, x, y, 0, () => { const col = D.flat ? "#0b2c35" : INK; if (kind === "grit") grit(g, D); else if (kind === "laugh") { const p = curve([[-17, -8], [0, -6], [17, -10], [12, 9], [0, 15], [-11, 9]], true, 5); shape(g, p, "#5c1730", { w: D.flat ? 0 : 3.6, seed: 3 }); clip(g, p, () => { g.fillStyle = "#fffdf4"; g.fillRect(-20, -14, 40, 9); g.fillStyle = "#e0697a"; g.beginPath(); g.ellipse(0, 15, 10, 8, 0, 0, TAU); g.fill(); }); } else if (kind in mouths) mark(g, mouths[kind], D.flat ? 4.4 : 5, col); else { const o = { o: [7, 8], open: [11, 10], big: [13, 15], talk: [10, 5] }[kind]; shape(g, ell(0, 0, ...o), "#5c1730", { w: D.flat ? 0 : 3.6, seed: 3 }); clip(g, ell(0, 0, ...o), () => { g.fillStyle = "#e0697a"; g.beginPath(); g.ellipse(0, o[1] * .9, o[0] * .8, o[1] * .6, 0, 0, TAU); g.fill(); }); } });
const brow = (g, x, y, a, w, col) => at(g, x, y, a, () => { const p = curve([[-w, 3], [-w * .5, -4], [w * .3, -6], [w, 1], [w * .4, 1], [-w * .4, 3]]); trace(g, p); g.fillStyle = col; g.fill(); });
export function head(g, D, P, t) {
  const turn = P.turn ?? 1, fx = 11 * turn, [br, ba] = P.brow ?? [0, 0], H = D.head ?? [[-42, -8], [-50, -55], [-48, -104], [-26, -134], [8, -139], [36, -128], [49, -98], [50, -52], [45, -12], [22, 3], [-18, 3]], p = curve(H);
  if (P.eyesOnly) return eyes(g, { ...D, skin: "#1a1230", lid: "#1a1230", line: "#1a1230" }, P, t, fx + 3, -84, D.eye ?? 16.5);
  D.behind?.(g, P, t);
  shape(g, ell(-48 * turn, -64, 11, 17), D.skin, { w: D.flat ? 0 : 5.5, seed: D.seed }); if (!D.flat) mark(g, [[-52 * turn, -70], [-46 * turn, -64], [-50 * turn, -56]], 3);
  if (D.flat) { trace(g, p.map(([x, y]) => [x - 2.6, y - 1.6])); g.fillStyle = CREAM; g.fill(); }
  shape(g, p, D.skin, { w: D.flat ? 0 : 7, seed: D.seed + 2 });
  clip(g, p, () => {
    if (D.flat) { trace(g, curve([[24, -150], [60, -150], [60, 20], [8, 20], [34, -30], [38, -90]])); g.fillStyle = D.shade; g.fill(); for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? "#ffffff66" : D.line + "88"; g.beginPath(); g.arc(-46 + h1(i + 3) * 94, -130 + h1(i + 60) * 128, .8 + h1(i + 9) * 1.1, 0, TAU); g.fill(); } }
    else { for (let i = 0; i < 12; i++) { const y = -122 + i * 10; if (y > -96 && y < -66) continue; wedge(g, 53, y, PI + (h1(i + D.seed) - .5) * .25, 16 + h1(i * 5 + D.seed) * 24, 7.5); } for (const [y, w] of [[-17, 2.4], [-9, 3], [-1, 4]]) mark(g, [[-48, y - 5], [0, y + 4], [48, y - 3]], w); mark(g, [[-22, -40], [-25, -30], [-21, -22]], 3); if (D.old) { mark(g, [[-30, -108], [0, -112], [30, -109]], 2.6); mark(g, [[-26, -118], [4, -121], [26, -118]], 2.2); mark(g, [[34, -44], [30, -34], [34, -26]], 3); } }
  });
  mouth(g, fx + 5, D.my ?? -31, P.mouth ?? "flat", D);
  D.beard?.(g, P, t);
  eyes(g, D, P, t, fx + 3, -84, D.eye ?? 16.5);
  const nx = fx + 12 * turn;
  if (D.flat) mark(g, [[nx + 1, -76], [nx + 9, -60], [nx - 1, -57]], 3.4, D.line); else { const n = ell(nx, -61, D.nose ?? 10.5, (D.nose ?? 10.5) * .9); shape(g, n, D.skin, { w: 4, seed: 8 }); trace(g, ell(nx - 3, -66, 9, 7)); g.fillStyle = D.skin; g.fill(); }
  D.front?.(g, P, t);
  for (const s of [-1, 1]) brow(g, fx + 3 + s * 20, -108 - br * 9 + (D.browY ?? 0), s * ba * .4 - .06 * s, D.browW ?? 14, D.brow ?? INK);
  D.specs?.(g, fx + 3, D);
  D.hat?.(g, P, t);
  if (P.tears) for (const s of [-1, 1]) { const q = (t * 1.1 + (s > 0 ? .5 : 0)) % 1; at(g, fx + 3 + s * 22, -66 + q * 58, 0, () => shape(g, curve([[0, -10], [7, 3], [0, 9], [-7, 3]]), "#cfeaf5", { w: D.flat ? 0 : 2.4, seed: 2 }), sin(PI * min(1, q * 1.2 + .1))); }
}

/** A turn is two or three frames: the body narrows a little, the face comes to the front, the eyes shut. */
export const flip = (d) => (d < 0 ? -1 : 1) * max(.7, abs(d));
/** Keeps what somebody holds beside or below their own face. x and y are the hand, measured from the neck. */
const clear = ([x, y], w, h) => { let dx = 0, dy = 0; if (y < 30) dx = x < 0 ? min(0, -62 - w / 2 - x) : max(0, 72 + w / 2 - x); else dy = max(0, 20 - (y - h / 2)); return [dx, dy]; };
/** D: how somebody looks (looks.js). S: what they are doing right now (shared/inkstage.ts). */
export function person(g, D, S, t) {
  const B = S.body, facing = abs(S.dir ?? 1), F = S.face, k = S.k ?? D.k ?? 1, ink = D.flat ? CREAM : INK, ow = D.flat ? 3.4 : 6, sd = D.seed * 10;
  const P = { ...F, look: S.gaze, turn: (S.turn ?? 1) * (facing < .97 ? facing : 1), lid: facing < .75 ? 0 : F.lid, mouth: S.talk > .5 ? "talk" : S.talk > .15 ? "open" : F.mouth, eyesOnly: S.eyesOnly };
  const br = sin(t * 1.8 + sd) * 1.5, lean = B.lean + (D.stoop ?? 0), L = D.leg, T = D.torso, sw = D.sw, half = L / 2 - 6;
  g.save(); g.translate(S.x ?? 0, S.y ?? 0); g.scale(flip(S.dir ?? 1) * k, k); g.translate(B.dx + (B.rot ? 270 * abs(sin(B.rot)) : 0), -B.lift); if (B.rot) g.rotate(B.rot);
  const hip = [0, -L + B.hy + B.bob], up = (x, y) => [hip[0] + x * cos(lean) - y * sin(lean), hip[1] + x * sin(lean) + y * cos(lean)], nk = up(3, -T + br), hx = nk[0] + 2, hy = nk[1] - (D.neck ?? 16);
  if (S.eyesOnly) { at(g, hx, hy, B.tilt + lean * .35, () => head(g, D, P, t), D.hk ?? 1); g.restore(); return; }
  const arm = (a, s) => {
    const fwd = s > 0 ? cl((a.to[0] - 84) / 26) * cl((172 - a.to[1]) / 60) : 0, A = up(s * (sw - 6), -T + 20 + br), H = [nk[0] + a.to[0] * (D.reach ?? 1), nk[1] + a.to[1] * (D.reach ?? 1)], al = (D.arm ?? 104), [E, W] = ik(A, H, al, al, a.b ?? (s > 0 ? mix(-1, 1, fwd) : 1)), an = atan2(W[1] - E[1], W[0] - E[0]), col = D.sleeve ?? D.coat;
    const it = S.hold && (S.holdArm ?? 1) === s ? S.hold : null;
    if (it) { const p = [W[0] + cos(an) * 20, W[1] + sin(an) * 20], [dx, dy] = clear([p[0] - nk[0], p[1] - nk[1]], it.w, it.h); at(g, p[0] + dx, p[1] + dy, S.holdTurn ?? 0, () => { if ((S.dir ?? 1) < 0 && it.words) g.scale(-1, 1); it.draw(g, t); }); }
    hand(g, W[0], W[1], an + (a.rot ?? 0), a.hand, D, { flip: a.flip, glove: D.glove }); limb(g, A, E, W, D.aw ?? [44, 40, 32], col, { ink, ow, seed: sd + s, teeth: D.flat ? 0 : 1, hem: 13 }); if (D.flat) mark(g, bent(A, E, W).slice(3, 24).map(([x, y]) => [x + 9, y + 9]), 2.6, D.fold);
    if (D.bands && !D.flat) { const c = bent(A, E, W); for (let i = 4; i < c.length - 5; i += 6) { const d = atan2(c[i + 1][1] - c[i - 1][1], c[i + 1][0] - c[i - 1][0]) + PI / 2, q = 17; mark(g, [[c[i][0] - cos(d) * q, c[i][1] - sin(d) * q], [c[i][0] + cos(d) * q, c[i][1] + sin(d) * q]], 9, D.bands, "none"); } }
    at(g, W[0] - cos(an) * 9, W[1] - sin(an) * 9, an, () => shape(g, rbox(-6, -(D.aw?.[2] ?? 32) / 2 - 2, 13, (D.aw?.[2] ?? 32) + 4, 4), D.cuff ?? CREAM, { w: D.flat ? 0 : 4, seed: 5 }));
  };
  const leg = (i) => { const s = i ? 1 : -1, [x, y, r] = B.legs[i], A = up(s * 23, 4), C = [x, y - 24], [K, W] = ik(A, C, half, half, -1); shoe(g, C[0], C[1], r, D, sd + i); limb(g, A, K, W, D.lw ?? [52, 44, 36], i && D.flat ? D.pants2 : D.pants, { ink, ow: D.flat ? 3 : 6.5, seed: sd + 40 + i, teeth: D.flat ? 0 : .7, from: .3, hem: 11 }); if (D.flat) mark(g, bent(A, K, W).slice(8, 24).map(([a, b]) => [a - 3, b]), 2.4, D.fold2); };
  if (D.back) at(g, hip[0], hip[1], lean, () => D.back(g, T, sw, t));
  if (!S.bust) { leg(1); leg(0); }
  { const c = Array.from({ length: 6 }, (_, i) => [mix(nk[0], hx, i / 5), mix(nk[1] + 14, hy - 10, i / 5)]); if (!D.flat) { trace(g, ribbon(c, () => D.nw ?? 48, 6, 2, 1)); g.fillStyle = INK; g.fill(); } trace(g, ribbon(c, () => D.nw ?? 48, 0, 3, 1)); g.fillStyle = D.flat ? D.shade : D.skin; g.fill(); }
  at(g, hip[0], hip[1], lean, () => {
    const w = D.belly ?? 0, folded = cl(1 - B.hy / 90);
    if (D.skirt && !S.bust) { const [len, flare] = D.skirt, l = 20 + len * max(.25, folded), sway = (B.legs[0][0] + B.legs[1][0]) * .3 * folded, K = curve([[-sw - w * .3, -30], [sw + w * .7, -30], [sw * flare + sway, l - 6], [sway + 8, l + 4], [-sw * flare + sway, l - 4]], true, 5); shape(g, K, D.coat, { w: ow, ink, seed: sd + 8 }); clip(g, K, () => { for (let i = 0; i < 6; i++) mark(g, [[-sw * .7 + i * sw * .34, -24], [(-sw * .9 + i * sw * .42) * flare * .9 + sway, l + 8]], D.flat ? 2.6 : 2.4 + i * 1.3, D.flat ? D.fold : INK, "end", i); }); D.hem?.(g, l, sw * flare, sway); }
    const Q = curve([[-sw - 2, -T + 30], [-sw + 14, -T + 5 + br], [0, -T - 3 + br], [sw - 14, -T + 5 + br], [sw + 2, -T + 30], [sw + w, -78], [sw + 4 + w * .6, 20], [0, 27], [-sw - 4 - w * .3, 20], [-sw - w * .4, -78]]);
    shape(g, Q, D.coat, { w: ow, ink, seed: sd + 5 }); clip(g, Q, () => { D.front2?.(g, T, sw, br, w); if (!D.flat) for (let i = 0; i < 6; i++) { const x = sw * .32 + i * (sw * .72 + w) / 5.4; mark(g, [[x + 2, -T + 34 + h1(i + sd) * 30 - i * 5], [x + 1 + w * .1, -80], [x, 30]], 2.6 + i * 1.7, INK, "none", i); } else for (let i = 0; i < 9; i++) { g.fillStyle = "#ffffff55"; g.beginPath(); g.arc(-sw + h1(i + 80) * sw * 2, -T + h1(i + 31) * T, 1.3, 0, TAU); g.fill(); } });
  });
  D.collar?.(g, nk, S);
  at(g, hx, hy, B.tilt + lean * .35, () => head(g, D, P, t), D.hk ?? 1);
  if (S.armsUnder) { g.restore(); return; }
  arm(B.f, 1); arm(B.n, -1); g.restore();
}
