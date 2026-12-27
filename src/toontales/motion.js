// Movement as maths, ported from Tiny Cinema (prompts/director/lib/motion.js). Every value is a pure function of time,
// so a frame looks the same whether the film is played, scrubbed or drawn alone.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const EASE = {
  soft: (p) => p * p * p * (p * (p * 6 - 15) + 10),
  io: (p) => (p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  snap: (p) => (p < .5 ? 16 * p ** 5 : 1 - (-2 * p + 2) ** 5 / 2),
  in: (p) => p * p * p,
  out: (p) => 1 - (1 - p) ** 4,
  launch: (p) => { const a = .26, n = 2.1, v = n / ((1 - a) + n * a / 3); return p < a ? v * p ** 3 / (3 * a * a) : cl(v * a / 3 + (1 - v * a / 3) * (1 - (1 - (p - a) / (1 - a)) ** n)); },
  fall: (p) => p * p,
  settle: (p) => 1 - Math.exp(-6.2 * p) * Math.cos(p * 9) * (1 - p),
  hold: (p) => (p >= 1 ? 1 : 0),
  steady: (p) => p,
  flow: null, // passes through the key without stopping
};
const mixv = (a, b, k) => (typeof a === "number" ? lerp(a, b, k) : a.map((x, i) => lerp(x, b[i], k)));
/** Keys [time, value, ease?, {pull, wind}?] → a function of time. `pull` winds back first by that share of the distance. */
export function track(keys, def = "io") {
  const K = keys.map(([t, v, ease, o]) => ({ t, v, ...o, ease: ease ?? (o?.pull ? "launch" : def) })), num = (v) => (typeof v === "number" ? [v] : v);
  K.forEach((k, i) => { if (!(k.ease in EASE)) throw Error("unknown ease " + k.ease); if (i && k.t < K[i - 1].t) throw Error("keys out of order at " + k.t); });
  const tan = K.map((k, i) => { const a = K[i - 1], b = K[i + 1]; if (!a || !b || k.ease !== "flow" || b.ease !== "flow") return null;
    return num(k.v).map((v, j) => { const s0 = (v - num(a.v)[j]) / (k.t - a.t || 1), s1 = (num(b.v)[j] - v) / (b.t - k.t || 1); if (s0 * s1 <= 0) return 0; const m = ((b.t - k.t) * s0 + (k.t - a.t) * s1) / (b.t - a.t); return Math.sign(m) * Math.min(Math.abs(m), 3 * Math.abs(s0), 3 * Math.abs(s1)); }); });
  return (t) => {
    const n = K.length - 1; if (t <= K[0].t) return K[0].v; if (t >= K[n].t) return K[n].v;
    let i = 1; while (t >= K[i].t) i++; const a = K[i - 1], b = K[i], d = b.t - a.t, p = cl((t - a.t) / d);
    if (b.ease === "flow") { const p2 = p * p, p3 = p2 * p, r = num(a.v).map((v, j) => (2 * p3 - 3 * p2 + 1) * v + (p3 - 2 * p2 + p) * d * (tan[i - 1]?.[j] || 0) + (-2 * p3 + 3 * p2) * num(b.v)[j] + (p3 - p2) * d * (tan[i]?.[j] || 0)); return typeof a.v === "number" ? r[0] : r; }
    if (b.pull) { const w = b.wind ?? .36; return p < w ? mixv(a.v, b.v, -b.pull * EASE.soft(p / w)) : mixv(a.v, b.v, lerp(-b.pull, 1, EASE[b.ease]((p - w) / (1 - w)))); }
    return mixv(a.v, b.v, EASE[b.ease](p));
  };
}
/** How a loose part answers what it hangs from: a damped pendulum fed with the parent's recent past. 0 at rest. */
export function follow(f, { swing = 1.6, damp = .22, gain = 1, lag = 0 } = {}) {
  const w = 2 * Math.PI * swing, wd = w * Math.sqrt(1 - damp * damp), T = Math.min(4, 4.2 / (damp * w)), N = 72, h = []; let s = 0;
  for (let i = 0; i < N; i++) { const x = (i + .5) / N * T, y = Math.exp(-damp * w * x) * Math.sin(wd * x); h.push([x, y]); s += y; }
  return (t) => { const now = f(t); let a = 0; for (const [x, y] of h) a += f(t - lag - x) * y / s; return (a - now) * gain; };
}
/** Smooth wander for idle life and hand-held cameras, −1..1. */
export const wander = (t, seed = 0) => (Math.sin(t * 1.07 + seed * 5.1) + Math.sin(t * 1.83 + seed * 2.3) * .6 + Math.sin(t * .61 + seed * 9.7) * .8) / 2.4;
/** A knock that dies away: camera kicks, ringing metal. hits = [[time, strength]…] */
export const ring = (t, hits, hz = 11, fade = 7) => hits.reduce((a, [at, k]) => (t < at ? a : a + k * Math.sin((t - at) * hz * Math.PI * 2) * Math.exp(-(t - at) * fade)), 0);
/**
 * One coin (or any small disc) thrown at time `at`: it flies, bounces, then rolls or spins down flat. Worked out once,
 * so it can be drawn at any time. `hits` holds each landing and how hard it was, for the sound.
 */
export function toss({ at, from, v = [0, 0, 0], r = .1, floor = 0, spin = 14, seed = 1, roll = 0, bounce = .42, wall, end = 6 }) {
  const dt = 1 / 240, P = [...from], q = [...v], out = [], hits = []; let th = .2 + seed * .7, psi = 0, phi = Math.atan2(v[0], v[2]) + (roll ? Math.PI / 2 : seed), w = spin, state = "air", since = 0, th0 = 0, sp = Math.hypot(v[0], v[2]), dir = Math.atan2(v[0], v[2]), n = 0;
  const rest = (a) => { const m = ((a % Math.PI) + Math.PI) % Math.PI; return m > Math.PI / 2 ? Math.PI - m : m; };
  for (let t = 0; t < end; t += dt) {
    if (state === "air") {
      q[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) P[i] += q[i] * dt; th += w * dt;
      if (wall) { const d = Math.hypot(P[0] - wall.x, P[2] - wall.z), R = wall.r - r; if (d > R && P[1] < wall.top) { const nx = (P[0] - wall.x) / d, nz = (P[2] - wall.z) / d, k = q[0] * nx + q[2] * nz; if (k > 0) { q[0] -= 1.5 * k * nx; q[2] -= 1.5 * k * nz; } P[0] = wall.x + nx * R; P[2] = wall.z + nz * R; } }
      const low = floor + r * Math.abs(Math.sin(th)) * .8 + .012;
      if (P[1] < low && q[1] < 0) { const s = -q[1]; hits.push([at + t, s, [...P]]); P[1] = low; n++; q[1] = s * bounce; q[0] *= .82; q[2] *= .82; w *= -.55; if (s * bounce < .55 || n > 4) { state = roll ? "roll" : "spin"; since = 0; th0 = rest(th); sp = roll || Math.hypot(q[0], q[2]); dir = Math.atan2(q[0], q[2]); } }
    } else {
      since += dt;
      if (state === "roll") { sp *= 1 - .5 * dt; dir += (.25 + .5 * Math.max(0, .9 - sp)) * (seed % 2 ? 1 : -1) * dt; P[0] += Math.sin(dir) * sp * dt; P[2] += Math.cos(dir) * sp * dt; psi += (sp / r) * dt; phi += (dir + Math.PI / 2 - phi) * Math.min(1, dt * 24); th = lerp(th0, Math.PI / 2, EASE.soft(cl(since / .12))); if (sp < .42) { state = "spin"; since = 0; th0 = Math.PI / 2 - .02; sp = .2; } }
      else { sp *= 1 - 3 * dt; P[0] += Math.sin(dir) * sp * dt; P[2] += Math.cos(dir) * sp * dt; th = Math.max(0, th0) * Math.exp(-since * 3.2) * (1 - cl((since - 1.1) / .5)); phi += (5 + since * 26) * dt * (1 - cl((since - 1.2) / .4)); }
      P[1] = floor + r * Math.sin(Math.abs(th)) + .012;
    }
    out.push([P[0], P[1], P[2], th, phi, psi]);
  }
  return { at, hits, pose(o, t) { const k = cl((t - at) / dt, 0, out.length - 1.001), i = Math.floor(k), a = out[i], b = out[i + 1], u = k - i, m = (j) => lerp(a[j], b[j], u); o.position.set(m(0), m(1), m(2)); o.rotation.order = "YXZ"; o.rotation.set(m(3) - Math.PI / 2, m(4), m(5)); } };
}
