// An original score for one video, made from the kutzergast skill's score (its mix.cjs): the chord changes land on the
// cuts, the rhythm wakes up at the biggest moment, thins out for the ending and swells on the last picture. The music
// ducks under the spoken words. It is synthesised here, so there is no licence to clear.
//   node server/score.mjs <spec.json> <out.wav>   spec: { duration, starts, hits, seed, words: [[from, to]…] }
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const SR = 48000, T = Math.PI * 2;
// The skill's seven chords (D minor); a second set in D major for lighter films. The last one closes the film.
const KEYS = [
  [[50, 57, 65, 69], [46, 53, 62, 65], [48, 55, 63, 67], [45, 52, 60, 64], [46, 53, 60, 65], [43, 50, 58, 62], [50, 57, 64, 69]],
  [[50, 57, 66, 69], [47, 54, 62, 66], [43, 50, 59, 66], [45, 52, 61, 64], [47, 54, 62, 69], [43, 50, 59, 62], [50, 57, 66, 73]],
];
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** One cycle of a soft saw: enough overtones to feel warm, few enough to stay behind a voice. */
const table = (harmonics, slope) => { const w = new Float32Array(2049); for (let i = 0; i <= 2048; i++) for (let h = 1; h <= harmonics; h++) w[i] += Math.sin((T * h * i) / 2048) / h ** slope; const top = Math.max(...w); return w.map((v) => v / top); };
const PAD = table(7, 1.7), BASS = table(4, 2.2);
const osc = (w, phase) => { const p = (phase - Math.floor(phase)) * 2048, i = p | 0; return w[i] + (w[i + 1] - w[i]) * (p - i); };

/** The turn (the hit or cut nearest 37%), the ending (the second last shot, but after the last hit) and the final swell. */
export function moments({ duration, starts, hits = [], impact, resolve, swell }) {
  impact ??= hits.filter((t) => t > duration * 0.2 && t < duration * 0.6).sort((a, b) => Math.abs(a - duration * 0.38) - Math.abs(b - duration * 0.38))[0];
  const near = (t) => starts.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), starts[0] ?? 0);
  impact ??= near(duration * 0.37); if (!(impact > 2)) impact = duration * 0.37;
  resolve ??= starts.length > 3 ? Math.min(starts[starts.length - 1], Math.max(starts[starts.length - 2], ...hits.map((t) => t + 0.6))) : duration * 0.82; if (!(resolve > impact + 1)) resolve = Math.min(duration - 1, impact + (duration - impact) * 0.7);
  swell ??= Math.max(resolve + 0.5, starts[starts.length - 1] + 0.75); if (!(swell < duration - 0.5)) swell = duration - 1;
  return { impact, resolve, swell };
}

export function compose(spec) {
  const { duration, starts, words = [], hits = [], seed = 1 } = spec, N = Math.round(duration * SR), { impact, resolve, swell } = moments(spec);
  const chords = KEYS[seed % 2], bpm = [104, 108, 112, 116][(seed >> 1) % 4], beat = 60 / bpm, bar = beat * 4;
  const L = new Float32Array(N), R = new Float32Array(N), wetL = new Float32Array(N), wetR = new Float32Array(N);
  // A chord per shot; a long shot moves on every two bars.
  const parts = [];
  starts.forEach((a, j) => { const z = starts[j + 1] ?? duration, n = Math.max(1, Math.round((z - a) / (bar * 2))); for (let k = 0; k < n; k++) parts.push([a + ((z - a) * k) / n, a + ((z - a) * (k + 1)) / n]); });
  parts.forEach(([a, z], j) => {
    const chord = a >= swell - 1 || j === parts.length - 1 ? chords[6] : chords[(j + (seed >> 3)) % 6], notes = chord.map(hz), calm = a >= resolve - 0.05;
    const from = Math.round(Math.max(0, a - 0.12) * SR), to = Math.min(N, Math.round((z + 0.35) * SR)), last = z >= duration - 0.05;
    for (let i = from; i < to; i++) {
      const t = i / SR, u = t - a + 0.12, env = Math.min(1, u * 3.2) * (last ? 1 : clamp((z + 0.35 - t) * 2.6)), rise = t < impact ? 0.55 + 0.45 * (t / impact) : calm ? 0.8 : 1;
      let l = 0, r = 0;
      notes.forEach((f, k) => { l += osc(PAD, f * 0.9975 * t + k * 0.13); r += osc(PAD, f * 1.0025 * t + k * 0.29); });
      const breath = 0.85 + 0.15 * Math.sin(T * t * 0.19 + j);
      wetL[i] += l * 0.05 * env * rise * breath; wetR[i] += r * 0.05 * env * rise * breath;
      const sub = osc(BASS, (notes[0] / 2) * t) * 0.13 * env * rise;
      L[i] += sub; R[i] += sub;
    }
    // Plucked notes walk the chord: eighths before the turn, sixteenths after it, quarters at the end.
    const step = calm ? beat : a < impact - 0.05 ? beat / 2 : beat / 4;
    for (let k = Math.ceil(a / step), n = 0; k * step < z; k++, n++) {
      const at = Math.round(k * step * SR), f = notes[[1, 2, 3, 2, 1, 3, 2, 0][k % 8]] * (k % 16 === 6 ? 4 : 2), loud = (0.075 + 0.02 * ((k * 7) % 3)) * (k * step < impact ? 0.8 : 1), pan = 0.35 * Math.sin(k * 1.7);
      for (let i = 0; i < 0.9 * SR && at + i < N; i++) {
        const x = i / SR, v = loud * (Math.sin(T * f * x) + 0.32 * Math.sin(T * f * 2.01 * x) * Math.exp(-9 * x) + 0.12 * Math.sin(T * f * 3.98 * x) * Math.exp(-24 * x)) * Math.exp(-6.5 * x) * Math.min(1, x * 260);
        L[at + i] += v * 0.7 * (1 + pan); R[at + i] += v * 0.7 * (1 - pan); wetL[at + i] += v * 0.5 * (1 - pan); wetR[at + i] += v * 0.5 * (1 + pan);
      }
    }
  });
  // Drums between the turn and the ending.
  let noise = 47;
  const rand = () => (noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  for (let k = Math.ceil(impact / (beat / 2)); (k * beat) / 2 < resolve; k++) {
    const at = Math.round(((k * beat) / 2) * SR), kick = k % 2 === 0, size = kick ? 0.32 : 0.09;
    let hold = 0;
    for (let i = 0; i < size * SR && at + i < N; i++) {
      const x = i / SR, n = rand(), v = kick ? 0.2 * Math.sin(T * (47 * x + 2.6 * (1 - Math.exp(-26 * x)))) * Math.exp(-9 * x) : 0.035 * (n - hold) * Math.exp(-60 * x);
      hold += 0.4 * (n - hold); L[at + i] += v; R[at + i] += v;
    }
  }
  // A breath in before the turn, a deep hit on it.
  let low = 0;
  for (let i = Math.round(Math.max(0, impact - 2.6) * SR); i < Math.min(N, Math.round((impact - 0.14) * SR)); i++) {
    const x = clamp((i / SR - impact + 2.6) / 2.46), n = rand();
    low += (0.02 + 0.3 * x * x) * (n - low);
    const v = 0.11 * low * x ** 2.4; wetL[i] += v * (1.2 - x * 0.4); wetR[i] += v * (0.8 + x * 0.4);
  }
  const deep = [impact, ...hits.filter((t) => Math.abs(t - impact) > 1.5 && t > 1 && t < duration - 0.5)]; // every big event in the picture gets one
  deep.forEach((when, k) => { for (let i = 0; i < 2.6 * SR && Math.round(when * SR) + i < N; i++) { const x = i / SR, v = (k ? 0.26 : 0.34) * Math.sin(T * (36 * x + 3.4 * (1 - Math.exp(-18 * x)))) * Math.exp(-1.7 * x), at = Math.round(when * SR) + i; L[at] += v; R[at] += v; } });
  // A small hall: four combs and two all-passes a side.
  const hall = (x, spread) => {
    const out = new Float32Array(N);
    for (const [ms, fb] of [[29.7, 0.78], [37.1, 0.76], [41.1, 0.74], [43.7, 0.72]]) { const d = Math.round(((ms + spread) / 1000) * SR), line = new Float32Array(d); let damp = 0; for (let i = 0; i < N; i++) { const v = line[i % d]; damp += 0.35 * (v - damp); line[i % d] = x[i] + damp * fb; out[i] += v * 0.25; } }
    for (const ms of [5, 1.7]) { const d = Math.round(((ms + spread * 0.2) / 1000) * SR), line = new Float32Array(d); for (let i = 0; i < N; i++) { const v = line[i % d], y = v - 0.7 * out[i]; line[i % d] = out[i] + 0.7 * y; out[i] = y; } }
    return out;
  };
  const hl = hall(wetL, 0), hr = hall(wetR, 1.3);
  // Under speech the music steps back; just before the turn it almost stops ("silence is a sound", says the skill).
  const talk = new Float32Array(Math.ceil(duration * 100) + 2);
  for (const [a, z] of words) for (let k = Math.max(0, Math.floor((a - 0.06) * 100)); k <= Math.min(talk.length - 1, Math.ceil((z + 0.12) * 100)); k++) talk[k] = 1;
  let duck = 0, sum = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR, on = talk[(t * 100) | 0];
    duck += (on - duck) * (on > duck ? 0.0012 : 0.00006);
    const gain = (1 - 0.42 * duck) * (deep.some((when) => t > when - 0.16 && t < when - 0.02) ? 0.25 : 1) * (t > swell ? 1 + 0.4 * clamp((t - swell) / 1.2) : 1) * clamp(t / 0.35) * clamp((duration - t) / 1.4);
    L[i] = (L[i] + wetL[i] * 0.75 + hl[i] * 0.8) * gain; R[i] = (R[i] + wetR[i] * 0.75 + hr[i] * 0.8) * gain;
    sum += (L[i] + R[i]) ** 2 / 4;
  }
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
