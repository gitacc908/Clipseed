import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { X264_PRESET } from '../config.js';
import { run } from '../proc.js';
import { throwIfStopped } from '../operation.js';
import { montageCuts, probeVideo } from '../montage.js';
import { timeline, youtube, length, total, round, reviewEdit } from '../../ui/long-form/model.js';
import { assert } from './store.js';
import { raceOverlay, racePlan } from './youtube/graphics.js';
import { masterMix } from './youtube/narration.js';

const encode = (task, args, onLine) =>
  run(task, 'ffmpeg', ['-hide_banner', '-nostdin', '-nostats', '-threads', '3', ...args], onLine, 3600000);
const scale = (w) =>
  'scale=' +
  w +
  ':' +
  (w * 9) / 16 +
  ':force_original_aspect_ratio=decrease,pad=' +
  w +
  ':' +
  (w * 9) / 16 +
  ':(ow-iw)/2:(oh-ih)/2,setsar=1';

export async function inspect(file, task = {}, changes) {
  const info = await probeVideo(file, task);
  assert(info.width && info.height && info.duration > 0, 'This recording is incomplete.');
  let peak = null,
    frozen = false,
    moment,
    t = 0,
    best = -1,
    silence = 0;
  const freezes = [];
  // Measure decoded sound, freezes and inter-frame motion in a single pass.
  const filters =
    (changes ? 'fps=30' : 'fps=8') +
    ',scale=256:-2,freezedetect=n=-50dB:d=2,tblend=all_mode=difference,' +
    'signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG';
  await encode(
    task,
    [
      '-xerror',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-vf',
      filters,
      ...(info.audio ? ['-af', 'silencedetect=n=-55dB:d=3,volumedetect'] : []),
      '-f',
      'null',
      '-',
    ],
    (line) => {
      const time = line.match(/pts_time:([\d.]+)/);
      if (time) t = Number(time[1]);
      const diff = line.match(/signalstats.YAVG=([\d.]+)/);
      if (changes && diff) changes.push([t, Number(diff[1])]);
      if (diff && t > 0.8 && t < info.duration - 0.8 && Number(diff[1]) > best) {
        best = Number(diff[1]);
        moment = t;
      }
      const freeze = line.match(/freeze_(start|end):\s*([\d.]+)/);
      if (freeze?.[1] === 'start') {
        frozen = true;
        freezes.push([Number(freeze[2]), info.duration]);
      } else if (freeze?.[1] === 'end' && freezes.length) freezes.at(-1)[1] = Number(freeze[2]);
      const volume = line.match(/max_volume: ([-.\d]+) dB/);
      if (volume) peak = Number(volume[1]);
      const gap = line.match(/silence_duration: ([.\d]+)/);
      if (gap) silence = Math.max(silence, Number(gap[1]));
    },
  );
  const issues = [];
  if (!info.audio) issues.push('No audio stream');
  else if (peak == null || peak < -55) issues.push('Silent audio');
  else if (silence >= 5) issues.push('Silence for ' + Math.round(silence) + 's');
  if (frozen) issues.push('Frozen video ≥2s');
  return {
    ...info,
    peak,
    frozen,
    ...(frozen ? { freezes } : {}),
    silence,
    moment,
    issues,
    checked: Date.now(),
  };
}

export async function frame(source, file, at, width, task = {}) {
  assert(Number.isFinite(at) && at >= 0 && at <= 86400, 'Invalid frame time.');
  await encode(task, [
    '-ss',
    String(at),
    '-i',
    source,
    '-frames:v',
    '1',
    '-an',
    '-vf',
    scale(width),
    '-q:v',
    '2',
    '-update',
    '1',
    '-atomic_writing',
    '1',
    '-y',
    file,
  ]);
  assert(fs.existsSync(file), 'No frame found at this position.');
}

// Chrome cannot reliably seek in OBS MKVs. Remux the original H.264 or transcode other codecs.
const pending = new Map();
let active = 0;
const waiters = [];
async function cached(file, build) {
  if (fs.existsSync(file)) return file;
  if (!pending.has(file)) {
    const result = (async () => {
      if (active >= 2) await new Promise((resolve) => waiters.push(resolve));
      active++;
      const temp = file + '.' + randomUUID() + path.extname(file);
      try {
        await build(temp);
        fs.renameSync(temp, file);
        return file;
      } finally {
        fs.rmSync(temp, { force: true });
        active--;
        waiters.shift()?.();
        pending.delete(file);
      }
    })();
    pending.set(file, result);
  }
  return pending.get(file);
}
export function still(w, item, at, preview = false) {
  assert(Number.isFinite(at) && at >= 0 && at < 86400, 'Invalid frame time.');
  const suffix = preview ? '-preview.jpg' : '.jpg';
  return cached(path.join(w.cache, item.fingerprint + '-' + at.toFixed(1) + suffix), (tmp) =>
    frame(item.file, tmp, at, preview ? 960 : 320),
  );
}
export function playable(w, item) {
  if (/\.mp4$/i.test(item.file)) return item.file;
  return cached(path.join(w.cache, item.fingerprint + '.mp4'), async (tmp) => {
    let codec;
    await run(
      {},
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=codec_name',
        '-of',
        'csv=p=0',
        item.file,
      ],
      (line) => (codec = line),
    );
    await encode({}, [
      '-v',
      'error',
      '-i',
      item.file,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      ...(['h264', 'av1'].includes(codec)
        ? ['-c:v', 'copy']
        : ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p']),
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      tmp,
    ]);
  });
}

const escapeMeta = (text) => text.replaceAll(/[\r\n]/g, ' ').replace(/[\\;=#]/g, (x) => '\\' + x);
export function metadata(p) {
  return (
    ';FFMETADATA1\ntitle=' +
    escapeMeta(p.title) +
    '\n' +
    timeline(p.chapters)
      .map(
        (c) =>
          '[CHAPTER]\nTIMEBASE=1/1000\nSTART=' +
          Math.round(c.start * 1000) +
          '\nEND=' +
          Math.round(c.end * 1000) +
          '\ntitle=' +
          escapeMeta(c.name) +
          '\n',
      )
      .join('')
  );
}
// Mix the chosen take and offset with the export filters so a repair can be
// heard immediately. Fingerprint both sources to invalidate stale previews.
export function mixedCut(w, clip, fps) {
  const keys = [clip, fps, w.source(clip.ref).fingerprint, w.source(clip.audioRef || clip.ref).fingerprint];
  const id = createHash('sha256').update(JSON.stringify(keys)).digest('hex');
  return cached(path.join(w.cache, 'mix-' + id + '.mp4'), (file) =>
    segment({}, w, clip, fps, Math.round(length(clip) * fps), file, true),
  );
}

async function segment(task, w, clip, fps, frames, file, preview = false, shot) {
  const source = w.source(clip.ref),
    audio = clip.audioRef ? w.source(clip.audioRef) : source;
  const sound = clip.audioRef ? clip.audioStart : clip.start;
  const span = round(clip.end - clip.start);
  const info = await probeVideo(source.file, task);
  montageCuts([clip], [info]);
  const track = audio === source ? info : await probeVideo(audio.file, task);
  assert(
    track.audio && sound + span <= track.duration + 0.05,
    'Select a sound take long enough for ' + source.name + '.',
  );
  const duration = (frames / fps).toFixed(8);
  const overlay = shot && raceOverlay(shot.file, clip, shot, frames / fps, w.report(clip.ref)?.flight);
  const video =
    'setpts=(PTS-STARTPTS)/' +
    clip.speed +
    ',' +
    scale(preview ? 960 : 1920) +
    ',fps=' +
    fps +
    ',format=yuv420p,tpad=stop_mode=clone:stop_duration=0.2,trim=end_frame=' +
    frames +
    (overlay ? ',' + overlay : '');
  const sync =
    clip.offset < 0
      ? ',atrim=start=' + -clip.offset / 1000 + ',asetpts=PTS-STARTPTS'
      : clip.offset > 0
        ? ',adelay=' + clip.offset + ':all=1'
        : '';
  const soundFilter =
    'asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo' +
    (clip.speed === 0.5 ? ',atempo=0.5' : '') +
    sync +
    ',apad,atrim=duration=' +
    duration;
  const input = (start, f) => ['-ss', String(start), '-t', String(span), '-i', f];
  await encode(task, [
    '-v',
    'error',
    ...input(clip.start, source.file),
    ...(clip.audioRef ? input(sound, audio.file) : []),
    '-map',
    '0:v:0',
    '-map',
    clip.audioRef ? '1:a:0' : '0:a:0',
    '-vf',
    video,
    '-af',
    soundFilter,
    '-c:v',
    'libx264',
    '-preset',
    preview ? 'veryfast' : X264_PRESET,
    '-crf',
    preview ? '23' : '18',
    '-threads',
    '4',
    '-c:a',
    ...(preview ? ['aac', '-movflags', '+faststart'] : ['pcm_s16le']),
    '-y',
    file,
  ]);
  const part = await probeVideo(file, task);
  assert(
    part.audio && part.width === (preview ? 960 : 1920) && Math.abs(part.duration - frames / fps) < 0.05,
    'Incomplete segment from ' + source.name + '.',
  );
}

export async function exportEpisode(ctx) {
  const { w, job, task, checkpoint } = ctx;
  const p = job.snapshot;
  assert(
    p.chapters.every((c) => c.clips.length && c.name.trim()),
    'Give each chapter a name and at least one clip.',
  );
  w.scan();
  const checked = new Set();
  // Narrating a saved cut uses the existing MP4 even when the raw footage has been archived.
  for (const c of ctx.previousCut ? [] : p.chapters) {
    for (const k of c.clips) {
      for (const ref of [k.ref, k.audioRef].filter(Boolean)) {
        if (checked.has(ref)) continue;
        checked.add(ref);
        throwIfStopped(task);
        const source = w.source(ref);
        if (source.group !== 'master' && !w.report(ref)) {
          checkpoint('Checking source • ' + source.name);
          w.state.reports[source.fingerprint] = await inspect(source.file, task);
          w.save();
        }
      }
    }
  }
  const issue = !ctx.previousCut && reviewEdit(p, w.library()).find((x) => !x.warning);
  if (issue) throw Error(p.chapters[issue.index].name + ' • Cut ' + (issue.cut + 1) + ' • ' + issue.message);
  const dir = path.join(w.output, job.id),
    parts = path.join(dir, 'parts');
  fs.mkdirSync(parts, { recursive: true });
  const clips = p.chapters.flatMap((c) => c.clips);
  // Unchanged imported pictures and audio can be repackaged with new chapter metadata losslessly.
  const original = ctx.previousCut || w.state.renders.find((r) => r.imported);
  const passthrough =
    ctx.previousCut ||
    (!ctx.graphics &&
      !ctx.voiceTrack &&
      original &&
      p.fps === original.snapshot.fps &&
      JSON.stringify(clips) === JSON.stringify(original.snapshot.chapters.flatMap((c) => c.clips)));
  const shots = ctx.graphics && racePlan(p, ctx.story, job.teaser);
  let elapsed = 0,
    list = 'ffconcat version 1.0\n';
  for (const [i, clip] of (passthrough ? [] : clips).entries()) {
    throwIfStopped(task);
    const before = Math.round(elapsed * p.fps);
    elapsed = round(elapsed + length(clip));
    const frames = Math.round(elapsed * p.fps) - before;
    const file = path.join(parts, i + '.mov');
    list += 'file parts/' + i + '.mov\nduration ' + (frames / p.fps).toFixed(8) + '\n';
    if (fs.existsSync(file)) continue;
    checkpoint('Encoding clip ' + (i + 1) + ' of ' + clips.length);
    const temp = file + '.' + randomUUID() + '.mov';
    try {
      const shot = shots && { ...shots[i], file: path.join(parts, i + '.ass') };
      await segment(task, w, clip, p.fps, frames, temp, false, shot);
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  }
  checkpoint('Synchronizing sound and chapter markers');
  const concat = path.join(dir, 'cuts.ffconcat'),
    meta = path.join(dir, 'chapters.txt');
  if (!passthrough) fs.writeFileSync(concat, list);
  fs.writeFileSync(meta, metadata(p));
  fs.writeFileSync(path.join(dir, 'YouTube.txt'), youtube(p));
  const temp = path.join(dir, randomUUID() + '.mp4');
  try {
    const input = passthrough
      ? ['-i', w.source(ctx.previousCut?.source || original.ref).file]
      : ['-f', 'concat', '-safe', '1', '-i', concat];
    const inputs = [...input, '-i', meta, ...(ctx.voiceTrack ? ['-i', ctx.voiceTrack] : [])];
    const mix = ctx.master ? await masterMix(ctx, inputs) : null;
    await encode(task, [
      '-v',
      'error',
      ...inputs,
      ...(mix ? ['-filter_complex', mix] : []),
      '-map',
      '0:v:0',
      '-map',
      mix ? '[master]' : '0:a:0',
      '-map_metadata',
      '1',
      '-map_chapters',
      '1',
      '-c:v',
      'copy',
      ...(passthrough && !mix ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '224k']),
      '-movflags',
      '+faststart',
      temp,
    ]);
    checkpoint('Checking final picture and audio');
    const report = await inspect(temp, task);
    assert(
      report.width === 1920 && report.height === 1080 && Math.abs(report.duration - total(p.chapters)) < 0.1,
      'Output duration or resolution did not match the edit.',
    );
    assert(report.peak != null && report.peak >= -55, 'The export is silent. Select an audible sound take.');
    const thumb = w.thumbnail(job.id);
    if (job.thumb && fs.existsSync(w.thumbnail(job.thumb))) fs.copyFileSync(w.thumbnail(job.thumb), thumb);
    else await frame(temp, thumb, report.moment ?? report.duration / 2, 1920, task);
    throwIfStopped(task);
    fs.renameSync(temp, path.join(dir, 'episode.mp4'));
    w.state.reports[job.id] = report;
    if (ctx.voiceTrack) fs.copyFileSync(path.join(ctx.dir, 'English.srt'), path.join(dir, 'episode.en.srt'));
    w.state.renders.unshift({
      ref: job.id,
      project: job.project,
      name: p.name,
      created: Date.now(),
      width: 1920,
      height: 1080,
      duration: report.duration,
      snapshot: p,
      ...(ctx.voiceTrack ? { addedVoice: true } : {}),
    });
    w.state.thumbs[job.project] = job.id;
    w.scan();
    job.result = job.id;
    job.message = report.issues.length ? 'Review • ' + report.issues.join(', ') : 'Export verified';
    fs.rmSync(parts, { recursive: true, force: true });
  } finally {
    fs.rmSync(temp, { force: true });
  }
}
