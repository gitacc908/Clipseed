// The Toon Tales score. One small melody is made for each film and dressed for every chapter: it skips, creeps, runs, falls
// silent, and comes home warm at the end.
//   node server/toontales-score.mjs <spec.json> <out.wav>
//   spec: { duration, seed, chapters: [{ at, mood }], cuts: [seconds], hush: [[from, to]], words: [[from, to]] }
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const SR = 48000, T = Math.PI * 2, hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
// bpm, scale, chord roots as scale steps, how loud each player is: bass, plucks, pad, bells, brushes; melody: every how many bars
const MOODS = {
  playful: [116, MAJ, [0, 5, 3, 4], [1, 1, .25, .35, .55], 2], warm: [82, MAJ, [0, 4, 5, 3], [.7, .45, 1, .6, 0], 2], tense: [96, MIN, [0, 0, 5, 4], [1, .5, .7, 0, .35], 0], sad: [66, MIN, [0, 5, 2, 4], [.5, .3, 1, .5, 0], 2],
  mystery: [84, MIN, [0, 1, 0, 6], [.8, .55, .55, .7, .15], 3], chase: [148, MIN, [0, 5, 6, 4], [1.1, 1, .3, 0, 1], 4], triumph: [112, MAJ, [0, 3, 4, 0], [1.1, .8, 1, .9, .7], 1], quiet: [62, MAJ, [0, 3], [0, .15, .7, .5, 0], 2],
};
export function compose({ duration, seed = 1, chapters = [], hush = [], words = [] }) {
  const N = Math.round(duration * SR), L = new Float32Array(N), R = new Float32Array(N); let s = seed * 7919 + 47; const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const quiet = (t) => hush.some(([a, z]) => t > a - .05 && t < z), key = 57 + Math.floor(rand() * 6);
  const add = (at, d, pan, fn) => { if (quiet(at) || at > duration - .1) return; const from = Math.round(at * SR), n = Math.round(d * SR); for (let i = Math.max(0, -from); i < n && from + i < N; i++) { const v = fn(i / SR, i / n); L[from + i] += v * (1 - pan); R[from + i] += v * (1 + pan); } };
  const pluck = (t, m, g, pan = 0) => { const w = T * hz(m); add(t, .8, pan, (x) => g * (Math.sin(w * x) + .45 * Math.sin(2 * w * x) * Math.exp(-9 * x) + .2 * Math.sin(3.01 * w * x) * Math.exp(-18 * x)) * Math.exp(-6.5 * x) * Math.min(1, x * 400)); };
  const bass = (t, m, g) => { const w = T * hz(m); add(t, .6, 0, (x) => g * (Math.sin(w * x) + .4 * Math.sin(2 * w * x) + .15 * Math.sin(3 * w * x)) * Math.exp(-4.2 * x) * Math.min(1, x * 200)); };
  const bell = (t, m, g, pan = 0) => { const w = T * hz(m); add(t, 2.4, pan, (x) => g * (Math.sin(w * x) + .3 * Math.sin(2.76 * w * x) * Math.exp(-6 * x)) * Math.exp(-2.1 * x) * Math.min(1, x * 300)); };
  const reed = (t, d, m, g, pan = 0) => { const w = T * hz(m); add(t, d + .12, pan, (x) => { const v = w * x + .05 * Math.sin(T * 5.2 * x) * clamp(x * 3); return g * (Math.sin(v) + .28 * Math.sin(3 * v) + .1 * Math.sin(5 * v)) * clamp(x / .05) * clamp((d + .12 - x) / .14); }); };
  const pad = (t, d, m, g, pan) => { for (const q of [.997, 1.003]) { const w = T * hz(m) * q, p = rand() * T; add(t, d + .5, pan * (q > 1 ? 1 : -1), (x) => g * (Math.sin(w * x + p) + .3 * Math.sin(2 * w * x + p) + .1 * Math.sin(3 * w * x)) * clamp(x / .5) * clamp((d + .5 - x) / .6)); } };
  const brush = (t, g) => { let a = 0; add(t, .09, .2, (x) => { const v = rand() * 2 - 1, o = v - a; a = v; return g * o * Math.exp(-x * 45); }); }, drum = (t, g) => add(t, .4, 0, (x) => g * Math.sin(T * (58 * x + 1.8 * (1 - Math.exp(-x * 42)))) * Math.exp(-8 * x));
  // the film's own melody: six notes with a leap up and a way home
  const leap = 2 + Math.floor(rand() * 3), tune = [[0, 1], [leap, 1], [leap + (rand() > .5 ? 1 : -1), .5], [leap, .5], [Math.floor(rand() * 2) + 1, 1], [0, 2]], at = (scale, n) => scale[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7);
  const list = (chapters.length ? chapters : [{ at: 0, mood: "playful" }]).map((c) => ({ ...c, mood: MOODS[c.mood] ? c.mood : "playful" })); if (list[0].at > .5) list.unshift({ at: 0, mood: list[0].mood });
  list.forEach((c, ci) => {
    const [bpm, scale, roots, [gb, gp, gd, gl, gr], every] = MOODS[c.mood], end = list[ci + 1]?.at ?? duration - 1.2, span = end - c.at, bars = Math.max(1, Math.round(span / (240 / bpm))), bar = span / bars, beat = bar / 4, grow = c.mood === "tense" || c.mood === "chase";
    for (let b = 0; b < bars; b++) {
      const t = c.at + b * bar, r = roots[b % roots.length], ch = [0, 2, 4].map((q) => key + at(scale, r + q)), low = key - 24 + at(scale, r), up = grow ? .6 + .6 * b / bars : 1, tail = b === bars - 1 && bars > 2;
      if (gd) ch.forEach((m, i) => pad(t, bar, m - (i ? 0 : 12), .016 * gd * up, .4)); if (tail) { if (gb) bass(t, low + 12, .09 * gb); continue; } // the last bar breathes before the next chapter
      for (let q = 0; q < 8; q++) { const h = t + q * beat / 2 + (q % 2 ? beat * .06 : 0); if (gp && (q % 2 === 0 ? gp > .4 || q % 4 === 0 : gp > .7 && (b * 3 + q * 5) % 4)) pluck(h, ch[(q * 2 + b) % 3] + (q % 3 === 2 ? 12 : 0), .05 * gp * up * (q % 2 ? .65 : 1), .4 * Math.sin(q * 1.7 + b)); if (gb && q % 4 === 0) bass(h, low + (q === 4 && b % 2 ? 7 : 0) + 12, .1 * gb * up); if (gb > 1 && q % 4 === 2) bass(h, low + 24, .045 * gb * up); if (gr && q % 2) brush(h, .05 * gr * up); if (gr > .5 && q % 4 === 0) drum(h, .1 * gr * up); }
      if (every && b % (every * 2) === 0 && b + 1 < bars) { let h = t; for (const [n, d] of tune) { const m = key + 12 + at(scale, n + (c.mood === "triumph" ? 2 : 0)), g = .042 * (b ? .8 : 1); if (c.mood === "sad" || c.mood === "warm") reed(h, d * beat * 1.2, m, g * .8, .12); else if (gl > .5) bell(h, m + 12, g * .8, .2); else reed(h, d * beat * .75, m, g * .7, .15); h += d * beat * (bar / beat > 5 ? 1 : 1.33); } }
      else if (gl && b % 2) bell(t + beat * 2, ch[2] + 12, .02 * gl, -.3);
    }
  });
  // home: the melody once more, slow, as the last picture holds
  { let h = Math.max(0, duration - 3.4); const scale = MOODS[list.at(-1).mood][1]; for (const [n, d] of [tune[0], tune[1], tune[5]]) { bell(h, key + 12 + at(scale, n), .045, .1); h += .55 * d; } pad(duration - 3.2, 2.4, key - 12, .02, .3); pad(duration - 3.2, 2.4, key + at(scale, 4), .016, .3); }
  const dry = [L.slice(), R.slice()]; for (let j = 0; j < 9; j++) { const q = .023 + .24 * rand(), k = Math.round(q * SR), g = .09 * Math.exp(-q * 6), o = j % 2 ? L : R, f = dry[(j >> 1) % 2]; for (let i = k; i < N; i++) o[i] += f[i - k] * g; }
  const talk = new Uint8Array(Math.ceil(duration * 100) + 2); for (const [a, z] of words) for (let k = Math.max(0, Math.floor((a - .1) * 100)); k <= Math.min(talk.length - 1, Math.ceil((z + .16) * 100)); k++) talk[k] = 1;
  let duck = 0, hold = 1, sum = 0; for (let i = 0; i < N; i++) { const t = i / SR, on = talk[(t * 100) | 0]; duck += (on - duck) * (on > duck ? .0006 : .00004); if (i % 48 === 0) hold += ((quiet(t) ? 0 : 1) - hold) * (quiet(t) ? .02 : .006); const g = (1 - .45 * duck) * hold * clamp(t / .08) * clamp((duration - t) / .7); L[i] *= g; R[i] *= g; sum += (L[i] ** 2 + R[i] ** 2) / 2; }
  const level = .12 / Math.sqrt(sum / N || 1), pcm = Buffer.alloc(44 + N * 4); pcm.write("RIFF"); pcm.writeUInt32LE(36 + N * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { pcm.writeInt16LE(Math.round(31000 * Math.tanh(L[i] * level)), 44 + i * 4); pcm.writeInt16LE(Math.round(31000 * Math.tanh(R[i] * level)), 46 + i * 4); } return pcm;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [spec, out] = process.argv.slice(2); fs.writeFileSync(out, compose(JSON.parse(fs.readFileSync(spec, "utf8")))); }
