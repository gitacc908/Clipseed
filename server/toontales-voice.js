// The voices of a Toon Tales film: the narrator reads the story and every speaking character has a voice of their own.
// Each voice records all its lines in one take, so it stays the same person through the film; the lines are then cut apart
// by their word times and put together in story order with natural gaps.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { VOICE_UPLOADS } from "./config.js";
import { alignParagraphs, readTimingWords } from "./voicefile.js";
import { createLumeanTemplate, lumeanTemplates, lumeanVoiceFile, lumeanVoices } from "./lumean.js";
import { throwIfStopped } from "./operation.js";
import { checkPerformance } from "./performance.js";
import { turns } from "../shared/toontales.ts";

const SR = 48000, BREAK = 0.9, LEVEL = 0.085; // every voice is set to this loudness (RMS while speaking)
const tokens = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** The story as turns in order: { p: paragraph, who, text }. */
export const spokenTurns = (paras, says) => paras.flatMap((text, p) => turns(text, says[p]).map((t) => ({ p, ...t })));

/** Words of a take divided over its lines. */
export function splitTake(lines, words) {
  const counts = lines.map((l) => tokens(l).length), total = counts.reduce((a, b) => a + b, 0), real = words.filter((w) => /[\p{L}\p{N}]/u.test(w.w));
  if (real.length === total) { let i = 0; return counts.map((n) => real.slice(i, (i += n))); }
  // The breaks between lines are the longest silences of the take.
  const gaps = real.slice(1).map((w, i) => [w.start - real[i].end, i + 1]).filter(([g]) => g > BREAK * 0.75);
  if (gaps.length === lines.length - 1) { const cut = [0, ...gaps.map(([, i]) => i), real.length]; return lines.map((_, i) => real.slice(cut[i], cut[i + 1])); }
  return alignParagraphs(lines, words).map((p, i) => { if (!p.words.length) throw Error(`The line "${lines[i].slice(0, 60)}" was not found in its recording.`); return p.words; });
}
const decode = (file) => { const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 }); if (r.status) throw Error("The recording cannot be read: " + String(r.stderr).slice(0, 200)); const b = r.stdout; return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); };

let shelf;
/** The account's template for a voice with these settings; made once and then reused. */
export async function voiceTemplate(v) {
  shelf ??= lumeanTemplates().catch((e) => { shelf = undefined; throw e; });
  const list = await shelf, title = `Clipseed · Toon Tales · ${String(v.name).slice(0, 34)} ${Math.round(v.stability * 100)}/${Math.round(v.speed * 100)}`, had = list.find((t) => t.voice === v.id && t.name === title);
  if (had) return had.id; const made = await createLumeanTemplate(v.id, v.name, { stability: v.stability, speed: v.speed }, title); list.push(made); return made.id;
}

// V4 returns silent acting directions among the timed words. Keep the timing
// of every spoken word and discard the instructions before splitting the take.
export function performanceWords(words) {
  let inside = false;
  return words.filter(({ w }) => {
    if (w.startsWith("[")) inside = true;
    const tag = inside;
    if (w.endsWith("]")) inside = false;
    return !tag;
  });
}

/**
 * Records a film. cast: { id: { voice: { id, name, stability, speed } } }; narrator: a Lumean template ID.
 * → { audio, timing } in the voice folder, like any other recording.
 */
export async function toonVoiceFile({ paras, says, pauses = [], cast, narrator, performances, gaps }, log = () => {}, isCancelled = () => false, { signal } = {}) {
  const list = spokenTurns(paras, says), voices = [...new Set(list.map((t) => t.who))], ids = Object.fromEntries(await Promise.all(voices.map(async (w) => [w, w === "narrator" || !cast[w]?.voice?.id ? narrator : await voiceTemplate(cast[w].voice)])));
  const key = crypto.createHash("sha1").update(JSON.stringify(performances || gaps ? ["toon-acting-1", list, pauses, ids, performances, gaps] : ["toon-voice-3", list, pauses, ids])).digest("hex").slice(0, 16), audio = `toon_${key}.mp3`, timing = `toon_${key}.json`, A = path.join(VOICE_UPLOADS, audio), T = path.join(VOICE_UPLOADS, timing);
  if (fs.existsSync(A) && fs.existsSync(T)) { log("🔁 The film's voices from last time (same words, same voices)"); return { audio, timing }; }
  log(`🎙 ${voices.length} voices: ${voices.join(", ")}`);
  const takes = Object.fromEntries(await Promise.all(voices.map(async (who) => {
    const lines = list.filter((t) => t.who === who).map((t) => t.text), acting = performances?.[who];
    const script = acting ? lines.map((line, i) => checkPerformance(line, acting.spoken[i])) : lines;
    const text = script.map((l) => `${l.trim()} {{pause=${BREAK}}}`).join("\n\n");
    const r = await lumeanVoiceFile(text, ids[who], (l) => log(`[${who}] ${l}`), isCancelled, { signal, delivery: acting?.delivery }); if (!r.timing) throw Error(`The recording of ${who} came back without word times.`);
    const timed = readTimingWords(path.join(VOICE_UPLOADS, r.timing));
    const words = splitTake(lines, acting ? performanceWords(timed) : timed), pcm = decode(path.join(VOICE_UPLOADS, r.audio)); let sum = 0, n = 0;
    for (const w of words.flat()) for (let i = Math.round(w.start * SR); i < Math.min(pcm.length, w.end * SR); i += 3) { sum += pcm[i] ** 2; n++; }
    return [who, { words, pcm, gain: LEVEL / Math.sqrt(sum / (n || 1) || 1), next: 0 }];
  })));
  if (isCancelled()) throw Error("Cancelled");
  // in story order
  const parts = [], out = []; let at = 0.04;
  list.forEach((t, i) => {
    const k = takes[t.who], words = k.words[k.next], after = k.words[k.next + 1]?.[0]?.start ?? Infinity, before = k.next ? k.words[k.next - 1].at(-1).end : -1; k.next++;
    const a = Math.max(0, words[0].start - 0.07, before + 0.02), b = Math.min(k.pcm.length / SR, words.at(-1).end + 0.2, after - 0.05), prev = list[i - 1];
    // A supplied gap is the extra space after this turn's audio tail.
    if (prev && Number.isFinite(gaps?.[i - 1])) at += Math.min(2.4, Math.max(0, gaps[i - 1]));
    else if (prev) at += prev.p === t.p ? (/[?？]["”»]?$/.test(prev.text) ? 0.3 : 0.17) : 0.3 + Math.min(2.4, Math.max(0, pauses[prev.p] ?? 0));
    parts.push([at, k, a, b]); for (const w of words) out.push({ word: w.w, start: +(at + w.start - a).toFixed(3), end: +(at + Math.min(w.end, b) - a).toFixed(3) }); at += b - a;
  });
  const N = Math.ceil((at + 0.1) * SR), mix = new Float32Array(N);
  for (const [t, k, a, b] of parts) { const from = Math.round(t * SR), s = Math.round(a * SR), n = Math.round((b - a) * SR); for (let i = 0; i < n && from + i < N; i++) mix[from + i] += Math.tanh((k.pcm[s + i] ?? 0) * k.gain * Math.min(1, i / 300, (n - i) / 2400) * 1.02); }
  const tmp = A + "." + process.pid + ".mp3", r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "f32le", "-ar", String(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "192k", tmp], { input: Buffer.from(mix.buffer) });
  if (r.status) throw Error("The voices could not be joined: " + String(r.stderr).slice(0, 200)); fs.renameSync(tmp, A); fs.writeFileSync(T, JSON.stringify({ words: out })); return { audio, timing };
}

/** Voices of the catalogue that could play a character. */
export async function voiceCandidates(voice, language = "en", find = lumeanVoices) {
  const lang = language.split("-")[0], child = voice.age === "child", terms = [...new Set([...(voice.search ?? []), ...(child ? ["kid character", "cartoon", "cute"] : voice.age === "old" ? [voice.gender === "female" ? "grandma" : "grandfather"] : ["character", ""])])].slice(0, 5), seen = new Map();
  for (const l of [...new Set([lang, "en"])]) {
    const pages = await Promise.all(terms.map((search) => find({ search, lang: l, gender: child ? "" : voice.gender }).catch(() => ({ voices: [] }))));
    for (const v of pages.flatMap((p) => p.voices.slice(0, 12))) if (!seen.has(v.id) && (child ? v.age === "young" : true)) seen.set(v.id, v); if (seen.size >= 8) break;
  }
  const fit = (v) => (v.age === voice.age || (child && v.age === "young") ? 0 : 1) + (child && /kid|child|cute|little|cartoon|high.?pitch/i.test(v.name + v.desc) ? -1 : 0) + (/seductive|sensual|asmr|villain/i.test(v.name + v.desc) && !/villain/.test(String(voice.search)) ? 3 : 0);
  return [...seen.values()].sort((a, b) => fit(a) - fit(b)).slice(0, 16);
}
/** Gives every speaking character a voice nobody else has. choose(list) → { id: { voice, stability, speed } } is Claude. */
export async function castVoices(cast, speakers, language, choose, task) {
  const list = await Promise.all(speakers.map(async (who) => ({ who, want: cast[who].voice, age: cast[who].age, options: await voiceCandidates(cast[who].voice, language) }))); throwIfStopped(task);
  const open = list.filter((l) => l.options.length), picked = open.length ? await choose(open) : {}, used = new Set(), out = {};
  for (const l of open) { const p = picked[l.who] ?? {}, v = l.options.find((o) => o.id === p.voice && !used.has(o.id)) ?? l.options.find((o) => !used.has(o.id)); if (!v) continue; used.add(v.id); const n = (x, a, b, d) => Math.round(Math.min(b, Math.max(a, Number.isFinite(x) ? x : d)) * 20) / 20; out[l.who] = { id: v.id, name: v.name, stability: n(p.stability, 0.25, 0.8, 0.4), speed: n(p.speed, 0.85, 1.15, l.want.age === "old" ? 0.95 : 1) }; }
  return out;
}
