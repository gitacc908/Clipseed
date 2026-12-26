// The Atlas Toons score: the bed of the skill's own mix (prompts/atlastoons/example/score.py) written for each film's
// length. Walking bass, soft detuned chords, a plucked line and clicks; it stops for a breath before the turn of the story.
//   node server/atlastoons-score.mjs <spec.json> <out.wav>   spec: { duration, starts, impact, seed, words: [[from, to]…] }
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const SR = 48000, T = Math.PI * 2, BEAT = 0.43, BAR = BEAT * 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function compose({ duration, starts = [0], impact, seed = 1, words = [] }) {
  const N = Math.round(duration * SR), L = new Float32Array(N), R = new Float32Array(N), shift = [0, 2, -2, 3][seed % 4];
  let n = seed * 7919 + 47;
  const rand = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  const add = (at, seconds, pan, fn) => { const from = Math.round(at * SR), len = Math.round(seconds * SR); for (let i = 0; i < len; i++) { const k = from + i; if (k < 0 || k >= N) continue; const v = fn(i / SR); L[k] += v * (1 - pan); R[k] += v * (1 + pan); } };
  const env = (x, d, rise, fall) => Math.min(1, x / rise) * clamp((d - x) / fall);
  const bass = (at, note, loud, d) => { const f = hz(note), wave = [1, 2, 3, 4, 5, 6, 7].map((j) => [f * j * (1 + j * 0.00023) * T, (3 + j * 0.45) / d, j ** -1.19]); add(at, d, 0, (x) => { let v = 0; for (const [w, fade, a] of wave) v += Math.sin(x * w + 0.12 * Math.sin(x * 34)) * Math.exp(-x * fade) * a; return loud * v * env(x, d, 0.006, 0.08); }); };
  const chord = (at, d, notes, loud) => notes.forEach((note, i) => [0.998, 1.002].forEach((v, side) => { const w = hz(note) * v * T, p = Math.abs(rand()) * Math.PI; add(at, d, side ? 0.4 : -0.4, (x) => { const a = x * w + 0.22 * Math.sin(x * 28) + p; return loud * (Math.sin(a) + 0.33 * Math.sin(2 * a) + 0.19 * Math.sin(3 * a)) * env(x, d, 0.27, 0.34) * (0.8 + 0.2 * Math.cos(x * 7)); }); }));
  const click = (at, loud) => { let last = 0; add(at, 0.06, 0.25, (x) => { const v = rand(), o = v - last; last = v; return loud * o * 0.5 * Math.exp(-x * 70); }); add(at, 0.08, 0.25, (x) => loud * 0.5 * Math.sin(T * 1090 * x) * Math.exp(-x * 50)); };
  const kick = (at, loud) => add(at, 0.5, 0, (x) => loud * Math.sin(T * (62 * x + 2.2 * (1 - Math.exp(-x * 47)))) * Math.exp(-7 * x));

  // The turn of the story falls on a shot change near three fifths, as in the example film, unless the plan names a hit.
  impact ??= starts.reduce((a, b) => (Math.abs(b - duration * 0.62) < Math.abs(a - duration * 0.62) ? b : a), starts[0]);
  if (!(impact > 3 && impact < duration - 3)) impact = duration * 0.62;
  const last = duration - 1.5;
  for (let j = 0; j * BAR < last; j++) {
    const at = j * BAR, root = [38, 34, 31, 33][j % 4] + shift, lively = j > 5;
    if (at + BAR > impact - 1.1 && at < impact - 0.05) { if (at < impact - 1.1) chord(at, Math.max(0.5, impact - 0.9 - at), [root, root + 7], 0.012); continue; }
    chord(at, BAR + 0.05, [root, root + 7, root + (j % 2 ? 16 : 15)], 0.013);
    for (let k = 0; k < 4; k++) {
      const b = at + BEAT * k;
      if (b > last) break;
      bass(b, root + [0, 12, 7, 12][k], 0.081, 0.31);
      if (k % 2) click(b, 0.05); else kick(b, 0.1);
      bass(b + BEAT * 0.49, root + 24 + [3, 7, 10, 7, 12, 10, 7, 3][4 * (j % 2) + k] + (j % 2 && k === 3 ? 1 : 0), 0.036, 0.26);
      if (lively) click(b + BEAT * 0.507, 0.022);
    }
  }
  chord(impact - 0.02, 1.4, [29 + shift, 36 + shift, 47 + shift], 0.03); kick(impact, 0.2);
  [50, 53, 57, 62].forEach((note, j) => bass(duration - 1.15 + j * 0.17, note + shift, 0.074, 0.61));

  // A few early echoes give it a room; it steps back while someone speaks.
  const dry = [L.slice(), R.slice()];
  for (let j = 0; j < 10; j++) { const s = 0.025 + 0.28 * Math.abs(rand()), k = Math.round(s * SR), g = 0.07 * Math.exp(-s * 6), out = j % 2 ? L : R, from = dry[(j >> 1) % 2]; for (let i = k; i < N; i++) out[i] += from[i - k] * g; }
  const talk = new Uint8Array(Math.ceil(duration * 100) + 2);
  for (const [a, z] of words) for (let k = Math.max(0, Math.floor((a - 0.06) * 100)); k <= Math.min(talk.length - 1, Math.ceil((z + 0.12) * 100)); k++) talk[k] = 1;
  let duck = 0, sum = 0;
  for (let i = 0; i < N; i++) { const t = i / SR, on = talk[(t * 100) | 0]; duck += (on - duck) * (on > duck ? 0.0012 : 0.00006); const g = (1 - 0.3 * duck) * clamp(t / 0.05) * clamp((duration - t) / 0.4); L[i] *= g; R[i] *= g; sum += (L[i] ** 2 + R[i] ** 2) / 2; }
  const level = 0.12 / Math.sqrt(sum / N || 1), pcm = Buffer.alloc(44 + N * 4); // about -18 dBFS RMS
  pcm.write("RIFF"); pcm.writeUInt32LE(36 + N * 4, 4); pcm.write("WAVEfmt ", 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { pcm.writeInt16LE(Math.round(31000 * Math.tanh(L[i] * level)), 44 + i * 4); pcm.writeInt16LE(Math.round(31000 * Math.tanh(R[i] * level)), 46 + i * 4); }
  return pcm;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [spec, out] = process.argv.slice(2);
  fs.writeFileSync(out, compose(JSON.parse(fs.readFileSync(spec, "utf8"))));
}
