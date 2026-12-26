import fs from 'node:fs';
import path from 'node:path';
import { VOICE_UPLOADS } from '../../config.js';
import { lumeanTemplates, lumeanVoiceFile } from '../../lumean.js';
import { readTimingWords, spreadWords } from '../../voicefile.js';
import { runBinary, run } from '../../proc.js';
import { throwIfStopped } from '../../operation.js';
import { assert, atomic } from '../store.js';
import { srt } from './io.js';

const rate = 24000;
export async function checkVoice(ctx) {
  const id = ctx.job.youtube.template;
  if (!id) return;
  ctx.checkpoint('Checking the selected Lumean voice');
  const list = await (ctx.templates || lumeanTemplates)();
  const found = list.find((t) => String(t.id) === id);
  assert(found, 'The selected Lumean template is no longer available. Select a voice in Studio.');
  ctx.job.voice = found.name;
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
  let idx = 0;
  while (idx < tokens.length) {
    let end = idx + 1;
    while (
      end < tokens.length &&
      tokens.slice(idx, end + 1).join(' ').length <= 72 &&
      (words[end]?.end || length) - (words[idx]?.start || 0) < 4.9 &&
      !(end - idx >= 4 && /[.!?]$/.test(tokens[end - 1]))
    )
      end++;
    if (tokens.length - end === 1 && end - idx > 3) end--;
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
    chunks.push([Math.max(beat.start, start - 0.04), 0, lines.join('\n')]);
    idx = end;
  }
  for (const [j, c] of chunks.entries()) {
    c[1] = j + 1 < chunks.length ? chunks[j + 1][0] - 0.031 : Math.min(stop + 0.23, beat.end);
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

async function pcm(task, file, tempo = 1) {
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
  if (tempo !== 1) args.push('-af', 'atempo=' + tempo.toFixed(5));
  await runBinary(task, 'ffmpeg', [...args, '-f', 's16le', '-'], (buf) => chunks.push(buf));
  return Buffer.concat(chunks);
}

function wavHeader(frames) {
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

function normalize(buffer) {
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
  const gain = Math.min(4, 5600 / Math.sqrt(power / count), 30000 / high);
  for (let i = 0; i < buffer.length; i += 2) {
    const fade = Math.min(1, i / 220, (buffer.length - i) / 360);
    buffer.writeInt16LE(Math.round(buffer.readInt16LE(i) * gain * fade), i);
  }
}

// Each line is an independent cache key. A paused job can reuse completed orders.
export async function narrate(ctx, script, duration) {
  const { job, task, dir, checkpoint } = ctx;
  const template = job.youtube.template;
  const lines = script.map((b, index) => ({ ...b, number: index + 1 })).filter((b) => b.line);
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
    last = b.end;
  }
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
      const order = await (ctx.speak || lumeanVoiceFile)(
        b.line,
        template,
        () => {},
        () => task.cancelled,
        { signal: task.controller?.signal },
      );
      throwIfStopped(task);
      const input = path.join(ctx.uploads || VOICE_UPLOADS, order.audio);
      let raw = await pcm(task, input);
      const wanted = b.end - b.start;
      const tempo = Math.max(1, raw.length / (2 * rate) / wanted);
      assert(
        tempo <= 1.21,
        'Line ' + b.number + ' needs more time. Shorten the commentary or choose a faster voice.',
      );
      const appliedTempo = tempo > 1 ? tempo + 0.01 : 1;
      if (appliedTempo > 1) raw = await pcm(task, input, appliedTempo);
      const secs = raw.length / (2 * rate);
      assert(secs > 0.15 && secs <= wanted + 0.035, 'Voice line ' + b.number + ' does not fit its shot.');
      normalize(raw);
      fs.writeSync(output, raw, 0, raw.length, 44 + Math.round(b.start * rate) * 2);
      const words = order.timing
        ? readTimingWords(path.join(ctx.uploads || VOICE_UPLOADS, order.timing)).map((w) => ({
            ...w,
            start: w.start / appliedTempo,
            end: w.end / appliedTempo,
          }))
        : [];
      cues.push(...lineCaptions(b, words, secs));
    }
  } finally {
    fs.closeSync(output);
  }
  fs.renameSync(tmp, file);
  const body = srt(cues);
  atomic(path.join(dir, 'English.srt'), body);
  return { file, body, cues };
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
