import fs from 'node:fs';
import path from 'node:path';
import { VOICE_UPLOADS } from '../../config.js';
import { lumeanTemplates, lumeanVoiceFile } from '../../lumean.js';
import { readTimingWords, spreadWords } from '../../voicefile.js';
import { run } from '../../proc.js';
import { throwIfStopped } from '../../operation.js';
import { assert, atomic } from '../store.js';
import { issue, srt } from './io.js';
import { actedText, breathWindow, checkedActing, dialogueTimings } from './acting.js';
import { checkEngine, shapeWords, wordWindow } from './intonation.js';
import { inferTone, knownTone, performance as linePerformance } from './performance.js';
import { pcm, rate, wavHeader, takeReader, quietEdges } from './takes.js';

export async function checkVoice(ctx) {
  const id = ctx.job.youtube.template;
  if (!id) return;
  ctx.checkpoint('Checking the selected Lumean voice');
  const directed = ctx.job.youtube.commentary === 'streamer';
  const list = await (ctx.templates || lumeanTemplates)({ withDelivery: directed });
  const found = list.find((t) => String(t.id) === id);
  assert(found, 'The selected Lumean template is no longer available. Select a voice in Studio.');
  ctx.job.voice = found.name;
  ctx.voiceSettings = directed ? found.delivery : undefined;
  if (ctx.job.youtube.acting) {
    assert(
      directed && found.canAct,
      'Vocal acting needs a compatible English ElevenLabs template in Lumean. Try the BeamNG Luke voice.',
    );
    ctx.voiceSettings = { model: 'eleven_v4', speed: found.delivery?.speed ?? 1, stability: 0.5 };
  }
}

export function captionLines(text) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && line.length + word.length + 1 > 40) {
      lines.push(line);
      line = '';
    }
    line = [line, word].filter(Boolean).join(' ');
  }
  if (line) lines.push(line);
  return lines;
}

export function lineCaptions(beat, sourceWords, length) {
  const stop = Math.min(beat.start + length, beat.end);
  const fallback = spreadWords(beat.line, 0, length);
  const words =
    sourceWords?.length === fallback.length &&
    sourceWords.every(
      (x, i) =>
        x.start >= 0 &&
        x.end >= x.start &&
        x.end < length + 0.25 &&
        (!i || x.start >= sourceWords[i - 1].start),
    )
      ? sourceWords
      : fallback;
  const tokens = beat.line.trim().split(/\s+/);
  const chunks = [];
  const pause = sourceWords?.length ? beat.acting?.reaction?.at : undefined;
  let idx = 0;
  while (idx < tokens.length) {
    let end = idx + 1;
    while (
      end < tokens.length &&
      end !== pause &&
      tokens.slice(idx, end + 1).join(' ').length <= 72 &&
      (words[end]?.end || length) - (words[idx]?.start || 0) < 4.9 &&
      !(end - idx >= 4 && /[.!?]$/.test(tokens[end - 1]))
    )
      end++;
    if (end !== pause && tokens.length - end === 1 && end - idx > 3) end--;
    const text = tokens.slice(idx, end).join(' ');
    let lines = captionLines(text);
    if (lines.length === 2) {
      let best = Infinity;
      for (let i = idx + 1; i < end; i++) {
        const left = tokens.slice(idx, i).join(' '),
          right = tokens.slice(i, end).join(' ');
        const score = Math.abs(left.length - right.length) - (/[.,!?]$/.test(left) ? 8 : 0);
        if (Math.max(left.length, right.length) <= 42 && score < best) {
          best = score;
          lines = [left, right];
        }
      }
    }
    const start = beat.start + (words[idx]?.start ?? (idx / tokens.length) * length);
    const until = end === pause && words[end - 1]?.end ? beat.start + words[end - 1].end + 0.12 : beat.end;
    chunks.push([Math.max(beat.start, start - 0.04), until, lines.join('\n')]);
    idx = end;
  }
  for (const [j, c] of chunks.entries()) {
    c[1] = Math.min(c[1], j + 1 < chunks.length ? chunks[j + 1][0] - 0.031 : stop + 0.23);
    if (c[1] - c[0] < 0.25) {
      if (sourceWords?.length) return lineCaptions(beat, [], length);
      return chunks.map((chunk, i) => [
        beat.start + ((stop - beat.start) * i) / chunks.length,
        beat.start + ((stop - beat.start) * (i + 1)) / chunks.length,
        chunk[2],
      ]);
    }
  }
  return chunks;
}

function normalize(buffer, emphasis) {
  let high = 0,
    power = 0,
    count = 0;
  for (let i = 0; i < buffer.length; i += 2) {
    const x = buffer.readInt16LE(i);
    if (Math.abs(x) > 300) {
      power += x * x;
      count++;
    }
    high = Math.max(high, Math.abs(x));
  }
  assert(high > 800 && count > rate * 0.05, 'A Lumean line is silent. Check the selected template.');
  const gain = Math.min(4, (5600 * emphasis) / Math.sqrt(power / count), 30000 / high);
  for (let i = 0; i < buffer.length; i += 2) {
    const fade = Math.min(1, i / 220, (buffer.length - i) / 360);
    buffer.writeInt16LE(Math.round(buffer.readInt16LE(i) * gain * fade), i);
  }
}

// A breath can fall below a revving engine even after the line is levelled.
// Give quiet ones a gentle lift before ducking. Never boost silence, louder
// readings or uncertain time ranges. The 24 ms taper avoids an audible step.
export function liftBreath(raw, window) {
  if (!window) return;
  const start = Math.max(0, Math.round(window.from * rate));
  const end = Math.min(raw.length / 2, Math.round(window.to * rate));
  if (end - start < rate * 0.12) return;
  let power = 0,
    peak = 0;
  for (let i = start; i < end; i++) {
    const sample = raw.readInt16LE(2 * i);
    peak = Math.max(peak, Math.abs(sample));
    power += sample * sample;
  }
  const rms = Math.sqrt(power / (end - start));
  if (rms < 65) return;
  const gain = Math.min(4, 1650 / rms, 15000 / peak);
  if (gain <= 1) return;
  for (let i = start; i < end; i++) {
    const fade = Math.min(1, Math.min(i - start, end - 1 - i) / (rate * 0.024));
    const sample = raw.readInt16LE(2 * i);
    raw.writeInt16LE(Math.round(sample * (1 + (gain - 1) * fade)), 2 * i);
  }
}

// Each line is an independent cache key. A paused job can reuse completed orders.
export async function narrate(ctx, script, duration) {
  const { job, task, dir, checkpoint } = ctx;
  const template = job.youtube.template;
  const directed = job.youtube.commentary === 'streamer';
  const acting = job.youtube.acting === true;
  assert(
    !acting || (directed && ctx.voiceSettings?.model === 'eleven_v4'),
    'Check the vocal acting voice before recording.',
  );
  const lines = script
    .map((b, index) => ({ ...b, number: (ctx.audition ?? index) + 1 }))
    .filter((b) => b.line);
  assert(
    lines.length && lines.length <= 200,
    'Narration requires 1 to 200 lines. Shorten the episode or keep its sound.',
  );
  let last = 0;
  for (const b of lines) {
    assert(
      b.start >= last && b.end > b.start && b.end <= duration + 0.01,
      'Narration windows overlap. Check the edit.',
    );
    assert(b.line.length <= 320 && !/[{}<>]/.test(b.line), 'Check the narration text.');
    if (directed)
      assert(
        knownTone(b.tone ?? 'natural') && !/[\[\]]/.test(b.line),
        'Use plain words and a supported delivery.',
      );
    assert(!b.acting || acting, 'Enable vocal acting for these directions.');
    if (acting) b.acting = checkedActing(b.line, b.acting, b.number - 1);
    last = b.end;
  }
  if (lines.some((b) => b.acting?.words?.length)) await checkEngine(ctx);
  const spoken = lines.map((b) => ({ ...b, line: actedText(b.line, b.acting) }));
  const speak = ctx.speak || (directed && ctx.voiceSettings ? takeReader(ctx, spoken) : lumeanVoiceFile);
  const plan = [],
    notes = [];
  let overrun = false;
  const file = path.join(dir, 'voice.wav');
  const tmp = file + '.part';
  const frames = Math.round(duration * rate);
  const output = fs.openSync(tmp, 'w');
  const cues = [];
  try {
    fs.writeSync(output, wavHeader(frames));
    fs.ftruncateSync(output, frames * 2 + 44);
    for (const [i, b] of lines.entries()) {
      throwIfStopped(task);
      checkpoint('Lumean • line ' + (i + 1) + ' of ' + lines.length);
      const tone = directed ? (b.tone ?? inferTone(b)) : 'natural';
      const read = linePerformance(tone, ctx.voiceSettings);
      const order = await speak(
        spoken[i].line,
        template,
        () => {},
        () => task.cancelled,
        { signal: task.controller?.signal, delivery: read.delivery },
      );
      throwIfStopped(task);
      const input = path.join(ctx.uploads || VOICE_UPLOADS, order.audio);
      // Give up an optional dramatic pause before speeding up any words.
      // Effects are applied to the clean recording, never to an earlier pass.
      let raw = await pcm(task, input, read.hz);
      const first = Math.round(b.start * rate);
      const room = Math.min(frames, Math.round(b.end * rate)) - first;
      const edges = acting && raw.length / 2 > room ? quietEdges(raw) : undefined;
      if (edges) raw = raw.subarray(edges.start * 2, edges.end * 2);
      const originalFrames = raw.length / 2;
      const required = originalFrames / room;
      const fitError =
        'Line ' +
        b.number +
        ' needs more time. ' +
        (b.acting?.reaction
          ? 'Try a shorter reaction, remove it or shorten the line.'
          : 'Shorten the commentary or choose a faster voice.');
      // A paid audition can still be useful when a laugh ran long. Let the
      // editor hear the whole read. Only a single-line preview can overrun.
      const preview = acting && ctx.audition != null && lines.length === 1 && first === 0;
      const fits = required <= (directed ? 1.11 : 1.21);
      assert(fits || preview, fitError);
      const tempo = fits && required > read.tempo ? required + 0.01 : read.tempo;
      if (tempo !== 1) raw = await pcm(task, input, read.hz, tempo, edges);
      // atempo may finish a few frames late. Re-read the clean take once
      // with measured padding. Never cut off the tail of a spoken word.
      if (fits && directed && raw.length / 2 > room && tempo < 1.12) {
        const retry = Math.min(1.12, (tempo * raw.length) / (2 * room) + 0.01);
        raw = await pcm(task, input, read.hz, retry, edges);
      }
      const size = raw.length / 2;
      const secs = size / rate;
      assert(secs > 0.15 && (size <= room || (preview && secs <= 30)), fitError);
      overrun = size > room;
      if (overrun) {
        notes.push(
          'Full preview takes ' +
            secs.toFixed(2) +
            ' s. The shot has ' +
            (room / rate).toFixed(2) +
            ' s. ' +
            fitError,
        );
      }
      const offset = first + Math.min(Math.max(0, room - size), Math.round(read.wait * rate));
      const scheduled = { ...b, start: offset / rate, end: overrun ? secs : b.end };
      const appliedTempo = (read.pitchRate * originalFrames) / size;
      const lead = ((edges?.start ?? 0) * read.pitchRate) / rate;
      const words = order.timing
        ? readTimingWords(path.join(ctx.uploads || VOICE_UPLOADS, order.timing)).map((w) => ({
            ...w,
            start: Math.max(0, (w.start - lead) / appliedTempo),
            end: Math.max(0, (w.end - lead) / appliedTempo),
          }))
        : [];
      const timing = acting ? dialogueTimings(b.line, words, secs) : words;
      normalize(raw, read.gain);
      if (acting) liftBreath(raw, breathWindow(b.acting, words, timing));
      fs.writeSync(output, raw, 0, raw.length, 44 + offset * 2);
      if (ctx.audition != null) {
        const length = overrun ? size : Math.min(frames, offset + size + Math.round(rate * 0.15));
        fs.ftruncateSync(output, length * 2 + 44);
        fs.writeSync(output, wavHeader(length), 0, 44, 0);
      }
      if (acting && !timing.length && b.acting?.reaction)
        notes.push(
          'Line ' + b.number + ' uses estimated subtitle timing. Check the reaction in the preview.',
        );
      const window = wordWindow(b, timing, offset, size, notes);
      if (window) plan.push(window);
      cues.push(...lineCaptions(scheduled, timing, secs));
    }
  } finally {
    fs.closeSync(output);
  }
  await shapeWords(ctx, plan, notes);
  for (const note of notes) issue(ctx, note);
  throwIfStopped(task);
  fs.renameSync(tmp, file);
  const body = srt(cues);
  atomic(path.join(dir, 'English.srt'), body);
  return { file, body, cues, notes, overrun };
}

export const duckMix =
  '[0:a:0]aresample=48000,aformat=channel_layouts=stereo,volume=0.78[game];' +
  '[2:a:0]aresample=48000,pan=stereo|c0=c0|c1=c0,asplit=2[voice][key];' +
  '[game][key]sidechaincompress=threshold=0.036:ratio=6:attack=15:release=270:link=maximum[bed];' +
  '[bed][voice]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84:level=0:latency=1[mix]';

// Run loudness measurement on the same soundtrack that will be encoded, including
// commentary ducking. Only YouTube renders request this. The source stays untouched.
export async function masterMix(ctx, inputs) {
  const mix = ctx.voiceTrack ? duckMix + ';[mix]' : '[0:a:0]';
  const goal = 'loudnorm=I=-16:TP=-1.8:LRA=11';
  ctx.checkpoint('Measuring the mix before mastering');
  const lines = await run(
    ctx.task,
    'ffmpeg',
    [
      '-hide_banner',
      '-nostdin',
      '-nostats',
      ...inputs,
      '-filter_complex',
      mix + goal + ':print_format=json[levels]',
      '-map',
      '[levels]',
      '-vn',
      '-f',
      'null',
      '-',
    ],
    undefined,
    1200000,
  );
  const block = lines.slice(lines.lastIndexOf('{')).join('\n');
  const levels = JSON.parse(block.slice(0, block.lastIndexOf('}') + 1));
  const values = ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'].map((k) =>
    Number(levels[k]),
  );
  assert(values.every(Number.isFinite), 'The mix is silent or too short to measure. Check the source audio.');
  const [i, tp, lra, threshold, offset] = values;
  const filter =
    goal +
    ':linear=true:measured_I=' +
    i +
    ':measured_TP=' +
    tp +
    ':measured_LRA=' +
    lra +
    ':measured_thresh=' +
    threshold +
    ':offset=' +
    offset;
  ctx.checkpoint('Mastering the soundtrack and writing chapter markers');
  return mix + filter + ',aresample=48000,aformat=channel_layouts=stereo[master]';
}
