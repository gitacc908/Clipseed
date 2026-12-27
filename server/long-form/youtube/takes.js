import fs from 'node:fs';
import path from 'node:path';
import { VOICE_UPLOADS } from '../../config.js';
import { lumeanTakeId, lumeanVoiceFile } from '../../lumean.js';
import { readTimingWords } from '../../voicefile.js';
import { runBinary } from '../../proc.js';
import { throwIfStopped } from '../../operation.js';
import { atomic } from '../store.js';
import { inferTone, performance } from './performance.js';
import { issue } from './io.js';

export const rate = 24000;

// In a tight acting window the provider can leave a little digital silence
// before or after the performance. Keep a guard on both sides, including
// breaths. Never remove an internal pause, a syllable or the reaction.
export function quietEdges(raw) {
  let first = 0,
    last = raw.length / 2;
  const limit = 28;
  while (first < last && Math.abs(raw.readInt16LE(first * 2)) < limit) first++;
  while (last > first && Math.abs(raw.readInt16LE((last - 1) * 2)) < limit) last--;
  if (first === last) return;
  const start = Math.max(0, first - Math.round(0.025 * rate));
  const end = Math.min(raw.length / 2, last + Math.round(0.045 * rate));
  if (end - start + 0.025 * rate < raw.length / 2) return { start, end };
}

export async function pcm(task, file, hz, tempo = 1, edges) {
  const chunks = [];
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-i',
    file,
    '-map',
    '0:a:0',
    '-vn',
    '-ac',
    '1',
    '-ar',
    String(rate),
  ];
  const filters = [];
  if (hz !== rate) filters.push('aresample=' + rate, 'asetrate=' + hz, 'aresample=' + rate);
  // The boundary samples were measured at the mix rate, not the MP3 rate.
  else if (edges) filters.push('aresample=' + rate);
  if (edges)
    filters.push('atrim=start_sample=' + edges.start + ':end_sample=' + edges.end, 'asetpts=PTS-STARTPTS');
  if (tempo !== 1) filters.push('atempo=' + tempo.toFixed(5));
  if (filters.length) args.push('-af', filters.join(','));
  await runBinary(task, 'ffmpeg', [...args, '-f', 's16le', '-'], (buf) => chunks.push(buf));
  return Buffer.concat(chunks);
}

export function wavHeader(frames) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + frames * 2, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(frames * 2, 40);
  return head;
}

// Separate lines with provider-inserted silence. Different deliveries never
// share a synthesis request. Single-line samples always win over grouping.
const separator = ' {{pause=1.25}}\n\n';
const normalize = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const segment = (id) => ({ audio: id + '.beamng.wav', timing: id + '.beamng.json' });

export function packs(rows) {
  const current = new Map();
  const result = [];
  for (const row of rows) {
    let group = current.get(row.tone);
    if (
      !group ||
      group.length === 10 ||
      group.map((x) => x.line).join('\n\n').length + row.line.length + 2 > 540
    ) {
      group = [];
      current.set(row.tone, group);
      result.push(group);
    }
    group.push(row);
  }
  return result;
}

// Find actual digital silence between two *timed* words. The timestamps
// alone can be several frames off on a plosive or a held final consonant.
function between(raw, left, right) {
  if (right - left < 0.52 || right - left > 3) return;
  const first = Math.max(0, Math.round((left - 0.24) * rate));
  const end = Math.min(raw.length / 2, Math.round((right + 0.24) * rate));
  let start = first,
    best;
  for (let i = first; i <= end; i++) {
    if (i !== end && Math.abs(raw.readInt16LE(i * 2)) < 24) continue;
    if ((!best || i - start > best[1] - best[0]) && i - start > rate * 0.32) best = [start, i];
    start = i + 1;
  }
  // Either side can cross the pause. A late start can strand "fifty"
  // before "eight", and an early one can put the end of "works" on the
  // next line. Reject both when the sound and word timing disagree.
  if (
    !best ||
    best[0] > (left + 0.48) * rate ||
    best[1] < (right - 0.125) * rate ||
    best[1] > (right + 0.09) * rate
  )
    return;
  return [best[0] + 0.12 * rate, best[1] - 0.07 * rate];
}

// A voice can restart the last phrase in a group after the timing file ends.
// Leave room for consonants and room tone. A full voiced frame after the
// tail is grounds for another take, never for trimming the recording.
function extraSpeech(raw, end, stop) {
  const width = Math.round(rate * 0.03);
  for (let frame = Math.round(end + rate * 0.26); frame + width <= stop; frame += width) {
    let power = 0;
    for (let i = frame; i < frame + width; i++) power += raw.readInt16LE(i * 2) ** 2;
    if (power > width * 450 ** 2) return true;
  }
  return false;
}

// A clipped or uncertain boundary is never used. Preserve only takes with
// verified words on both sides and send any remaining line individually.
export function splitPerformance(raw, words, lines) {
  const parts = [];
  let at = 0;
  for (const line of lines) {
    const wanted = normalize(line);
    let spoken = '',
      start = at;
    while (at < words.length && spoken.length < wanted.length) spoken += normalize(words[at++].w);
    if (!wanted || spoken !== wanted) return [];
    parts.push(words.slice(start, at));
  }
  if (words.slice(at).some((w) => normalize(w.w))) return [];
  const edges = parts.slice(1).map((part, i) => between(raw, parts[i].at(-1).end, part[0].start));
  return parts.map((part, i) => {
    const begin = i ? edges[i - 1]?.[1] : 0;
    const stop = i === parts.length - 1 ? raw.length / 2 : edges[i]?.[0];
    if (!(stop - begin > 0.15 * rate)) return;
    const duration = (stop - begin) / rate;
    const local = (t) => Math.min(duration, Math.max(0, t - begin / rate));
    const timing = part.map((w) => ({ w: w.w, start: local(w.start), end: local(w.end) }));
    if (timing.some((w) => w.start >= w.end)) return;
    if (extraSpeech(raw, begin + timing.at(-1).end * rate, stop)) return;
    const audio = Buffer.concat([wavHeader(stop - begin), raw.subarray(begin * 2, stop * 2)]);
    return { audio, timing };
  });
}

export function takeReader(ctx, lines, order = lumeanVoiceFile) {
  const root = ctx.uploads || VOICE_UPLOADS;
  const template = ctx.job.youtube.template;
  const exists = (file) => fs.existsSync(path.join(root, file));
  const cached = (id) => {
    const clip = segment(id);
    if (exists(clip.audio) && exists(clip.timing)) return clip;
  };
  const fresh = new Map();
  for (const b of lines) {
    const tone = b.tone ?? inferTone(b);
    const { delivery } = performance(tone, ctx.voiceSettings);
    const id = lumeanTakeId(b.line, template, delivery);
    if (!cached(id) && !exists(id + '.mp3')) fresh.set(id, { line: b.line, tone, id });
  }
  const planned = new Map();
  for (const group of packs([...fresh.values()])) {
    if (group.length > 1) for (const b of group) planned.set(b.id, group);
  }
  return async (text, voice, log, cancelled, settings) => {
    const id = lumeanTakeId(text, voice, settings.delivery);
    if (exists(id + '.mp3')) return order(text, voice, log, cancelled, settings);
    const match = cached(id);
    if (match) return match;
    const group = planned.get(id);
    if (group) {
      const texts = group.map((b) => b.line);
      const pack = await order(texts.join(separator), voice, log, cancelled, settings);
      throwIfStopped(ctx.task);
      const parts = pack.timing
        ? splitPerformance(
            await pcm(ctx.task, path.join(root, pack.audio), rate),
            readTimingWords(path.join(root, pack.timing)),
            texts,
          )
        : [];
      for (const [i, b] of group.entries()) {
        planned.delete(b.id);
        if (!parts[i]) continue;
        const file = segment(b.id);
        atomic(path.join(root, file.timing), JSON.stringify({ words: parts[i].timing }));
        atomic(path.join(root, file.audio), parts[i].audio);
      }
      if (parts.filter(Boolean).length !== group.length)
        issue(
          ctx,
          'Some grouped speech had uncertain word boundaries. Those lines were requested separately.',
        );
      const ready = cached(id);
      if (ready) return ready;
    }
    return order(text, voice, log, cancelled, settings);
  };
}
