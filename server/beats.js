// The beat grid of a music track, for reels cut to the music (GainScan Variation 0). The track is decoded with ffmpeg
// and read as two onset curves (a low band for the kick, the rest for snares and hats); the tempo comes from their
// autocorrelation, then a fine search fits tempo and phase together over the whole track. The downbeat is the beat of
// the bar where the kick hits hardest, and the reel starts on the first downbeat after any quiet intro, so the
// first frame lands on a hit. Results are cached per file (name, size and modification time).
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { mk } from "./config.js";

const RATE = 11025, HOP = 128, FPS = RATE / HOP; // about 86 onset frames a second
const CACHE = mk(".cache", "beats");
/** The grid used when a reel has no music (or the track cannot be read): a steady 150 BPM from zero. */
export const DEFAULT_GRID = { bpm: 150, offset: 0, confidence: 0 };

function decode(file) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"]);
    const parts = [];
    p.stdout.on("data", (d) => parts.push(d));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code) return reject(Error(`ffmpeg could not read ${path.basename(file)}`));
      const buf = Buffer.concat(parts);
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)));
    });
  });
}

/** Onset curves: the rise in log energy per hop, below about 150 Hz (kick) and above it (the rest), plus loudness. */
export function onsets(x) {
  const n = Math.floor(x.length / HOP), low = new Float32Array(n), high = new Float32Array(n), rms = new Float32Array(n);
  const a = 1 - Math.exp((-2 * Math.PI * 150) / RATE);
  let lp = 0, prevL = 0, prevH = 0;
  for (let f = 0; f < n; f++) {
    let el = 0, eh = 0;
    for (let k = f * HOP; k < (f + 1) * HOP; k++) {
      lp += a * (x[k] - lp);
      const h = x[k] - lp;
      el += lp * lp; eh += h * h;
    }
    const l = Math.log1p(1000 * el / HOP), hh = Math.log1p(1000 * eh / HOP);
    low[f] = Math.max(0, l - prevL); high[f] = Math.max(0, hh - prevH);
    rms[f] = Math.sqrt((el + eh) / HOP);
    prevL = l; prevH = hh;
  }
  return { low, high, rms };
}

/** Mean of curve `c` at times t0, t0 + period, … (linear interpolation), from frame `from` to `to`. */
function comb(c, t0, period, from = 0, to = c.length - 1) {
  let s = 0, k = 0;
  for (let t = t0; t < to; t += period) {
    if (t < from) continue;
    const i = Math.floor(t), w = t - i;
    s += c[i] * (1 - w) + (c[i + 1] ?? 0) * w; k++;
  }
  return k ? s / k : 0;
}

/**
 * The beat grid of decoded samples: { bpm, offset (seconds of the first downbeat after any quiet intro), confidence }.
 * `hint` is the track's tempo when it is known (made at that tempo): only the exact tempo and phase are then fitted.
 * Detection without one can mistake trap's triplet hats for the beat, so a reel's own track carries its tempo.
 */
export function gridOf(x, hint = 0) {
  const { low, high, rms } = onsets(x);
  const n = low.length;
  if (n < FPS * 4) return { ...DEFAULT_GRID };
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) env[i] = low[i] + 0.6 * high[i];
  const mean = env.reduce((s, v) => s + v, 0) / n;
  // Coarse tempo: autocorrelation over 70–190 BPM, leaning gently toward a lively 120–160.
  let best = hint, bestScore = -Infinity;
  for (let bpm = 70; bpm <= 190 && !hint; bpm += 0.5) {
    const lag = (60 / bpm) * FPS;
    let s = 0;
    for (let m = 1; m <= 4; m++) {
      const L = Math.round(lag * m);
      let acc = 0;
      for (let i = 0; i + L < n; i++) acc += (env[i] - mean) * (env[i + L] - mean);
      s += acc / (n - L) / m;
    }
    const lean = Math.exp(-0.5 * (Math.log2(bpm / 140) / 0.6) ** 2);
    if (s * (0.85 + 0.15 * lean) > bestScore) { bestScore = s * (0.85 + 0.15 * lean); best = bpm; }
  }
  // Fine fit of tempo and phase together over the whole track.
  let fit = { score: -Infinity, bpm: best, phase: 0 };
  for (let bpm = best - 1.5; bpm <= best + 1.5; bpm += 0.02) {
    const period = (60 / bpm) * FPS;
    for (let ph = 0; ph < period; ph += 0.5) {
      const s = comb(env, ph, period);
      if (s > fit.score) fit = { score: s, bpm, phase: ph };
    }
  }
  const period = (60 / fit.bpm) * FPS;
  // The downbeat: the beat of four where the kick is strongest.
  let down = 0, downScore = -Infinity;
  for (let b = 0; b < 4; b++) {
    const s = comb(low, fit.phase + b * period, period * 4);
    if (s > downScore) { downScore = s; down = b; }
  }
  // Skip a quiet intro: the first downbeat whose bar is at least half as loud as the track's typical bar.
  const barLoud = (start) => { let s = 0, k = 0; for (let i = Math.round(start); i < Math.min(n, start + period * 4); i++) { s += rms[i]; k++; } return k ? s / k : 0; };
  const bars = [];
  for (let t = fit.phase + down * period; t + period * 4 < n; t += period * 4) bars.push({ t, loud: barLoud(t) });
  const typical = bars.map((b) => b.loud).sort((p, q) => p - q)[Math.floor(bars.length / 2)] ?? 0;
  const start = bars.find((b) => b.loud >= 0.5 * typical)?.t ?? fit.phase + down * period;
  // How much stronger the onsets are on the beats than half a beat away (0 = no beat, 1 = twice as strong or more).
  const off = comb(env, fit.phase + period / 2, period);
  const confidence = off > 0 ? Math.max(0, Math.min(1, fit.score / off - 1)) : 1;
  return { bpm: +fit.bpm.toFixed(2), offset: +(start / FPS).toFixed(3), confidence: +confidence.toFixed(2) };
}

/**
 * A track's known tempo: "bpm" in a sidecar JSON beside it (music/<name>.json), or a tempo in its name ("… 150 BPM.mp3").
 * The sidecar may also set "offset", the second the reel starts from.
 */
export function trackHint(file) {
  try {
    const side = JSON.parse(fs.readFileSync(file.replace(/\.[^./\\]+$/, "") + ".json", "utf8"));
    if (Number(side?.bpm) > 0) return { bpm: Number(side.bpm), offset: Number.isFinite(Number(side.offset)) ? Number(side.offset) : undefined };
  } catch { /* no sidecar */ }
  const m = /(\d{2,3}(?:\.\d+)?)\s*bpm/i.exec(path.basename(file));
  return m ? { bpm: Number(m[1]) } : {};
}

/** The beat grid of a music file, cached; DEFAULT_GRID when there is no file or it cannot be read. */
export async function beatGrid(file) {
  if (!file) return { ...DEFAULT_GRID };
  let stat;
  try { stat = fs.statSync(file); } catch { return { ...DEFAULT_GRID }; }
  const hint = trackHint(file);
  const key = path.join(CACHE, `${path.basename(file).replace(/[^\w.-]+/g, "_")}-${stat.size}-${Math.round(stat.mtimeMs)}-${hint.bpm ?? 0}-${hint.offset ?? ""}.json`);
  try { return JSON.parse(fs.readFileSync(key, "utf8")); } catch { /* not analysed yet */ }
  try {
    const grid = gridOf(await decode(file), hint.bpm);
    if (hint.offset !== undefined) grid.offset = hint.offset;
    fs.writeFileSync(key, JSON.stringify(grid));
    return grid;
  } catch { return { ...DEFAULT_GRID }; }
}

/**
 * The unit a reel is cut on: one beat, halved or doubled until it lasts 0.3–0.5 s, so slow tracks are cut on eighth
 * notes and very fast ones on half notes.
 */
export function cutUnit(bpm) {
  let u = 60 / (bpm > 0 ? bpm : DEFAULT_GRID.bpm);
  while (u > 0.5) u /= 2;
  while (u < 0.3) u *= 2;
  return u;
}
