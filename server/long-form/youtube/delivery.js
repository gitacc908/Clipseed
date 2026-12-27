import path from 'node:path';
import fs from 'node:fs';
import { assert, atomic, read } from '../store.js';
import { inspect } from '../media.js';
import { run } from '../../proc.js';
import { probeVideo } from '../../montage.js';
import { throwIfStopped } from '../../operation.js';
import { bowlingRules } from './bowling.js';
import { shortOverlay } from './graphics.js';
import { deliveries, directionNote } from '../../../ui/long-form/commentary.js';
import { captionLines } from './narration.js';
import { chaptersFor, descriptionText, chapterText } from './timing.js';
import {
  python,
  issue,
  fixedFiles,
  clean,
  agent,
  complete,
  srt,
  writeJSON,
  timecode,
  REVISION,
} from './io.js';

const regular = (file) => fs.lstatSync(file, { throwIfNoEntry: false })?.isFile();
export function attachedCaptions(w, ref) {
  const source = w.source(ref).file;
  const stem = source.slice(0, -path.extname(source).length);
  const file = ['.en.srt', '.srt', '.en.vtt', '.vtt'].map((ext) => stem + ext).find(regular);
  if (!file) return '';
  assert(fs.statSync(file).size <= 1000000, 'Captions exceed the 1 MB limit.');
  return fs.readFileSync(file, 'utf8');
}

export async function readCaptions(ctx, file) {
  const { job, task, dir } = ctx;
  const opt = job.youtube;
  if (opt.transcript) return { body: opt.transcript, source: 'supplied' };
  if (opt.source) {
    const content = attachedCaptions(ctx.w, opt.source);
    if (content) return { body: content, source: 'sidecar' };
  }
  if (!opt.source && !opt.template && opt.mode === 'finish') {
    const edit = JSON.stringify(job.snapshot.chapters.flatMap((c) => c.clips));
    const prior = ctx.w.state.renders.find(
      (r) =>
        r.project === job.project &&
        !r.addedVoice &&
        r.snapshot.fps === job.snapshot.fps &&
        ctx.w.refs.has(r.ref) &&
        edit === JSON.stringify(r.snapshot.chapters.flatMap((c) => c.clips)) &&
        r.snapshot.chapters.every((c) =>
          c.clips.every((k) =>
            [k.ref, k.audioRef]
              .filter(Boolean)
              .every((ref) => (ctx.w.refs.get(ref)?.modified || 0) <= r.created),
          ),
        ),
    );
    if (prior) {
      const content = attachedCaptions(ctx.w, prior.ref);
      if (content) return { body: content, source: 'matching edit' };
    }
  }
  if (!opt.transcribe || !file) return { body: '', source: 'none' };
  ctx.checkpoint('Listening to the finished cut with local Whisper');
  const detected = await python(task, 'transcribe.py', dir, [file]);
  if (!detected.length) {
    issue(ctx, 'Whisper did not detect any dialogue. Review this as a game-sound edit.');
    return { body: '', source: 'none' };
  }
  issue(ctx, 'Check machine captions, especially vehicle names and spoken scores.');
  return {
    body: srt(detected.map(([a, b, text]) => [a, b, captionLines(text).join('\n')])),
    source: 'whisper',
  };
}

async function loudness(task, file) {
  let summary = false,
    integrated,
    peak;
  await run(
    task,
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-nostats',
      '-i',
      file,
      '-vn',
      '-map',
      '0:a:0',
      '-af',
      'ebur128=peak=true:framelog=verbose',
      '-f',
      'null',
      '-',
    ],
    (line) => {
      if (line.includes('Summary:')) summary = true;
      if (!summary) return;
      const i = line.match(/^\s*I:\s+([-\d.]+) LUFS/);
      const p = line.match(/^\s*Peak:\s+([-\d.]+) dBFS/);
      if (i) integrated = Number(i[1]);
      if (p) peak = Number(p[1]);
    },
    1200000,
  );
  return { integrated, peak };
}
async function verify(ctx, source, s) {
  const { w, task, checkpoint } = ctx;
  const file = w.source(source).file;
  checkpoint('Checking the finished video, chapter timing and audio levels');
  const info = await probeVideo(file, task);
  assert(
    info.audio && info.width && info.height && info.duration > 0,
    'The selected video has no picture or audio track.',
  );
  const stored = w.report(source);
  const check =
    stored?.checked && stored.checked >= fs.statSync(file).mtimeMs - 1000
      ? stored
      : await inspect(file, task);
  if (check.issues?.length) issue(ctx, check.issues.join(' • '));
  if (Math.abs(info.duration - s.duration) > 0.12)
    throw Error('The video length differs from the saved edit. Choose the matching export.');
  if (
    info.width !== 1920 ||
    info.height !== 1080 ||
    (info.fps && Math.abs(info.fps - ctx.job.snapshot.fps) > 0.05)
  )
    issue(ctx, 'Check resolution and frame rate against the episode settings.');
  if (info.duration < 480 && ctx.job.snapshot.target >= 480)
    issue(ctx, 'This cut runs under the eight-minute target.');
  const sound = await loudness(task, file);
  if (!Number.isFinite(sound.integrated) || !Number.isFinite(sound.peak))
    issue(ctx, 'Loudness could not be measured.');
  else {
    if (sound.peak > -0.5) issue(ctx, 'The audio is close to clipping. Check the loudest impact.');
    if (sound.integrated < -21 || sound.integrated > -11)
      issue(ctx, 'Review the overall sound level before uploading.');
  }
  return {
    duration: info.duration,
    width: info.width,
    height: info.height,
    fps: info.fps,
    issues: check.issues,
    frozen: check.frozen,
    silence: check.silence,
    ...sound,
  };
}

function productionNotes(r) {
  const lines = [
    r.name,
    '',
    r.concept,
    '',
    r.planned ? 'Planned shot times' : 'Times from the edit',
    r.creative.script.length
      ? (r.planned
          ? 'Proposed script'
          : r.voice
            ? 'Recorded commentary'
            : 'Suggested commentary only • original audio retained') +
        ' • estimated voice time ' +
        timecode(r.creative.speakingSeconds)
      : r.captions.count
        ? 'Source dialogue retained • ' + r.captions.count + ' timed captions'
        : 'Original soundtrack retained',
    '',
    'Openings',
    '',
  ];
  for (const h of r.creative.hooks) lines.push(h.score + '/100    ' + h.text, h.formula, '');
  if (r.planned) {
    lines.push(
      'Planned rounds and first approach targets',
      '',
      ...r.setups.map((c, i) =>
        [
          timecode(c.start),
          c.name,
          c.vehicle,
          c.obstacle,
          c.buses ? c.buses + (c.buses === 1 ? ' bus' : ' buses') : '',
          c.angle,
          Math.round(c.speed * 3.6) + ' km/h target',
        ]
          .filter(Boolean)
          .join('    '),
      ),
      '',
    );
  }
  lines.push('Title and thumbnail choices', '');
  for (const [i, v] of r.creative.variants.entries())
    lines.push('ABC'[i] + '    ' + v.title, v.thumb, v.brief, '');
  lines.push('The checks describe wording. They cannot predict views.', '', 'All title candidates', '');
  for (const row of r.creative.candidates)
    lines.push(
      row.score + '/100    ' + row.title + '    /    ' + row.thumb,
      ...row.issues.map((item) => item[1]),
      '',
    );
  for (const b of r.creative.script)
    lines.push(
      timecode(b.start) +
        '    ' +
        b.role.toUpperCase() +
        (b.line && b.tone ? '    ' + deliveries[b.tone] : ''),
      ...(b.acting ? ['Vocal direction — ' + directionNote(b.line, b.acting)] : []),
      'On screen — ' + b.visual,
      b.line || '[game audio]',
      '',
    );
  return lines.join('\n');
}
function shortNotes(rows) {
  return rows
    .map((x, i) =>
      [
        'Clip ' + (i + 1) + '    ' + timecode(x.start) + ' – ' + timecode(x.end),
        'Original opening — ' + x.first,
        'Optional new voice line — ' + x.hook,
        'Opening text — ' + x.overlay,
        ...(x.leadAt
          ? [
              'Opening picture uses ' +
                (x.leadLength ?? 2.4) +
                ' seconds from ' +
                x.leadAt +
                ' seconds into this cut. Audio stays in place.',
            ]
          : []),
        x.last,
        x.loop,
        x.framing,
      ].join('\n'),
    )
    .join('\n\n');
}
function audit(r) {
  const lines = [
    r.name,
    '',
    r.qa ? 'Media check' : 'Planning review',
    ...r.warnings.map((w) => 'Review — ' + w),
  ];
  if (r.qa)
    lines.push(
      r.qa.width + ' × ' + r.qa.height + ' at ' + r.qa.fps + ' fps',
      timecode(r.qa.duration),
      (r.qa.integrated ?? 'Unknown') + ' LUFS    ' + (r.qa.peak ?? 'Unknown') + ' dB true peak',
    );
  if (r.retention)
    lines.push(
      '',
      'Audience retention',
      r.retention.change,
      ...r.retention.cliffs.map(
        (c) => timecode(c.at) + '    ' + c.lost + ' point drop    ' + c.chapter + '    ' + c.text,
      ),
    );
  lines.push(
    '',
    'Speech review',
    'An engine, jump or crash can fill a break in speech. No automatic cuts were made.',
    ...r.cuts.map(
      (c) =>
        timecode(c.start, true) +
        ' – ' +
        timecode(c.end, true) +
        '    ' +
        (c.kind === 'DEAD' ? 'GAP' : c.kind) +
        '    ' +
        c.why,
    ),
  );
  return lines.join('\n');
}

export async function deliver(ctx, s, creative, found, captions, source, lessons) {
  const { job, task, dir, w, checkpoint } = ctx;
  const file = source ? w.source(source).file : null;
  const chapters = chaptersFor(s, found);
  const meta = descriptionText(creative, chapters);
  if (!chapters.marks.length)
    issue(ctx, 'No valid set of three chapters of at least ten seconds. The description omits timestamps.');
  if (chapters.source === 'speech')
    issue(ctx, 'Chapter boundaries came from speech. Check the proposed section names.');
  if (meta.text.length > 5000)
    throw Error('The description and chapters exceed 5,000 characters. Shorten the chapter names.');
  const assets = [];
  if (file) {
    checkpoint('Choosing gameplay frames and rendering three covers');
    writeJSON(path.join(dir, 'art.json'), {
      file,
      chapters: s.chapters,
      pairs: creative.variants,
      cues: found.cues,
      mode: 'covers',
    });
    const result = await python(task, 'artwork.py', dir);
    for (const [i, row] of result.entries()) {
      Object.assign(creative.variants[i], row);
      assets.push(row.file);
      if (row.review) issue(ctx, 'Check thumbnail ' + 'ABC'[i] + ' for a dark or repeated frame.');
    }
    if (found.cues.length) {
      const body =
        captions.source === 'whisper' ||
        captions.source === 'lumean' ||
        (['sidecar', 'matching edit'].includes(captions.source) && /^\s*1\s*\r?\n/.test(captions.body))
          ? captions.body
          : srt(found.cues.map(([a, b, t]) => [a, b, captionLines(t).join('\n')]));
      atomic(path.join(dir, 'English.srt'), body);
      assets.push('English.srt');
    }
    if (!found.cues.length)
      issue(ctx, 'No transcript supplied. Speech review is unavailable. Highlight times follow the edit.');
  }
  const qa = file ? await verify(ctx, source, s) : undefined;
  let vertical;
  if (job.youtube.highlight && file) {
    if (!creative.shorts.length)
      issue(ctx, 'No standalone 20–55 second highlight was found. The full video is ready.');
    else {
      vertical = await renderVertical(ctx, creative.shorts[0], file, dir);
      assets.push('Short.mp4');
    }
  }
  const runs =
    ctx.previousCut?.runs ||
    s.chapters.flatMap((c) =>
      c.events
        .filter((e) => !e.replay && e.facts)
        .map((e) => ({
          at: e.at,
          show: e.show,
          chapter: c.name,
          vehicle: e.facts.car,
          entry: e.facts.entry,
          result: e.facts.result,
          ...(e.facts.bowling ? { bowling: e.facts.bowling } : {}),
          aligned: e.facts.aligned,
        })),
    );
  const report = {
    id: job.id,
    name: job.snapshot.name,
    concept: s.concept,
    mode: job.mode,
    source,
    planned: s.planned,
    duration: s.duration,
    vertical,
    runs,
    ...(ctx.previousCut ? { originalCut: ctx.previousCut.id } : {}),
    results: ctx.previousCut?.results || s.results,
    ...(s.bowling ? { standings: s.table } : {}),
    setups: s.planned
      ? s.chapters.map((c, i) => ({ ...c, speed: job.snapshot.chapters[i].speed }))
      : undefined,
    revision: REVISION,
    created: Date.now(),
    creative,
    chapters,
    meta,
    qa,
    cuts: found.cuts || [],
    cutCount: found.cutCount || 0,
    speechChapters: found.sections,
    captions: { count: found.cues.length, source: captions.source },
    research: found.research,
    retention: lessons,
    warnings: job.warnings || [],
    ideas: job.alternatives || [],
    voice: job.voice || null,
  };
  checkpoint('Saving the YouTube files');
  const write = (name, body) => {
    atomic(path.join(dir, name), body.trim() + '\n');
    assets.push(name);
  };
  for (const [i, v] of creative.variants.entries()) {
    write('YouTube-' + 'ABC'[i] + '.txt', v.title + '\n\n' + meta.text);
  }
  write('Description.txt', meta.text);
  write('Search.txt', creative.queries.join('\n') + '\n\n' + creative.tags.join(', '));
  write('Production.txt', productionNotes(report));
  if (runs.length)
    write(
      'Runs.txt',
      [
        'Game telemetry • measured speed on approach',
        '',
        ...(report.standings
          ? [
              'Final car bowling standings',
              bowlingRules,
              ...report.standings.map(
                (t) =>
                  t.vehicle +
                  '    ' +
                  t.points +
                  ' / ' +
                  t.turns * 10 +
                  ' points    ' +
                  t.strikes +
                  ' strikes',
              ),
              '',
              'Scores by round',
            ]
          : ['Successful attempts and their lowest observed approach speed']),
        ...report.results.map((r) =>
          [
            s.chapters[r.chapter].name,
            r.vehicle,
            r.bowling?.name || (r.buses ? r.buses + ' bus jump' : 'Block wall'),
            r.bowling
              ? r.bowling.points + ' / ' + r.attempts * 10 + ' points'
              : r.passed + ' of ' + r.attempts,
            r.bowling
              ? r.bowling.strikes + ' strikes'
              : r.passed
                ? r.minSuccessfulKmh + ' km/h'
                : 'No confirmed pass',
            r.uncertain ? r.uncertain + ' to review' : '',
          ]
            .filter(Boolean)
            .join('    '),
        ),
        '',
        'Individual passes',
        ...(runs.some((r) => r.bowling)
          ? [
              'Bowling times in seconds from impact to the first meter of movement. Dashes mark pins that did not score. Pins are numbered front to back, left to right.',
            ]
          : []),
        '',
        ...runs.map((f, i) =>
          [
            i + 1,
            timecode(f.at, true),
            f.chapter,
            f.vehicle,
            f.entry + ' km/h',
            f.result,
            f.aligned ? 'Camera cuts matched' : 'Timing estimated',
            ...(f.bowling ? [f.bowling.times.map((v) => (v === null ? '-' : v.toFixed(3))).join(' ')] : []),
          ].join('    '),
        ),
      ].join('\n'),
    );
  write('Review.txt', audit(report));
  if (creative.shorts.length) write('Highlights.txt', shortNotes(creative.shorts));
  if (chapters.marks.length) write('Chapters.txt', chapterText(chapters.marks));
  if (found.research)
    write(
      'Research.txt',
      [
        'Public video examples • ' + found.research.size + ' videos',
        'Each multiple compares a video with the median of the supplied videos on that channel.',
        ...found.research.outliers.map(
          (v) => v.multiple + '×    ' + v.channel + ' — ' + v.title + '\n' + v.formula + '\n' + v.url,
        ),
        ...found.research.thin.map(([ch, n]) => ch + '    ' + n + ' videos, too few to rank.'),
      ].join('\n\n'),
    );
  writeJSON(path.join(dir, 'files.json'), assets);
  await python(task, 'bundle.py', dir);
  assets.push('YouTube-kit.zip');
  report.assets = fixedFiles(dir, assets);
  throwIfStopped(task);
  return report;
}

export async function makeShort(ctx) {
  const { job, w, dir } = ctx;
  const parent = complete(w, job.youtube.parent);
  const index = job.youtube.index;
  const choice = parent.report.creative?.shorts[index];
  assert(
    choice && parent.report.source === job.youtube.source && parent.job.project === job.project,
    'Pick a highlight from this export.',
  );
  if (job.youtube.headline) choice.overlay = job.youtube.headline;
  if (job.youtube.leadAt != null) choice.leadAt = job.youtube.leadAt;
  const qa = await renderVertical(ctx, choice, w.source(parent.report.source).file, parent.dir);
  atomic(path.join(dir, 'Highlights.txt'), shortNotes([choice]));
  writeJSON(path.join(dir, 'report.json'), {
    id: job.id,
    mode: 'short',
    name: choice.first,
    choice,
    qa,
    duration: qa.duration,
    source: parent.report.source,
    assets: ['Short.mp4', 'Highlights.txt'],
    warnings: [],
    parent: parent.report.id,
  });
  job.message = 'Vertical clip verified';
}

// Avoid flashing one or two frames from the previous shot after the opening
// cutaway. Measure the first three seconds on the same frame grid as the output.
async function openingFrames(task, file, start, available) {
  const changes = [];
  await run(
    task,
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-nostats',
      '-ss',
      String(start),
      '-t',
      '3.1',
      '-i',
      file,
      '-an',
      '-vf',
      "setpts=PTS-STARTPTS,fps=30,scale=320:180,select='gt(scene,0.22)',showinfo",
      '-f',
      'null',
      '-',
    ],
    (line) => {
      const pos = line.match(/\bpts_time:([\d.]+)/);
      if (!pos) return;
      const frame = Math.round(Number(pos[1]) * 30);
      if (Math.abs(frame - 72) <= 9 && frame <= available) changes.push(frame);
    },
    30000,
  );
  return changes.sort((a, b) => Math.abs(a - 72) - Math.abs(b - 72))[0] || 72;
}

async function renderVertical(ctx, choice, file, sourceDir) {
  const { dir, task, checkpoint } = ctx;
  const { start, end, overlay } = choice,
    duration = end - start;
  assert(duration >= 19.99 && duration <= 55.01, 'The proposed clip must be between 20 and 55 seconds.');
  const cues = read(path.join(sourceDir, 'cues.json')) || [];
  checkpoint('Framing a vertical cut with the whole track visible');
  writeJSON(path.join(dir, 'art.json'), { mode: 'short', overlay });
  await python(task, 'artwork.py', dir);
  const tmp = path.join(dir, 'short.part.mp4');
  // Seeking can leave the first video PTS one fraction of a frame after the
  // background. Start at zero and use the nearest cut when one is available.
  const startFrame = Math.round((choice.leadAt || 0) * 30);
  const lead = startFrame
    ? await openingFrames(task, file, start, Math.round(duration * 30) - startFrame)
    : 0;
  if (lead) choice.leadLength = Number((lead / 30).toFixed(3));
  const ass = shortOverlay(dir, cues, choice);
  const picture = startFrame
    ? 'split[lead][tail];[lead]trim=start_frame=' +
      startFrame +
      ':end_frame=' +
      (startFrame + lead) +
      ',setpts=PTS-STARTPTS[action];[tail]trim=start_frame=' +
      lead +
      ',setpts=PTS-STARTPTS[rest];[action][rest]concat=n=2:v=1:a=0,'
    : '';
  const vf =
    '[0:v]setpts=PTS-STARTPTS,fps=30,' +
    picture +
    'scale=1080:608:force_original_aspect_ratio=decrease,pad=1080:608:(ow-iw)/2:(oh-ih)/2,setsar=1[film];' +
    '[1:v][film]overlay=x=0:y=648:shortest=1[picture];' +
    'color=c=0xe2ff32:s=1080x12:r=30[bar];[picture][bar]overlay=x=-1080+1080*t/' +
    duration.toFixed(4) +
    ':y=1270:shortest=1,' +
    ass +
    ',format=yuv420p[out]';
  await run(
    task,
    'ffmpeg',
    [
      '-nostdin',
      '-y',
      '-v',
      'error',
      '-ss',
      String(start),
      '-t',
      String(duration),
      '-i',
      file,
      '-loop',
      '1',
      '-framerate',
      '30',
      '-i',
      path.join(dir, 'frame.png'),
      '-filter_complex',
      vf,
      '-map',
      '[out]',
      '-map',
      '0:a:0',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-t',
      String(duration),
      '-af',
      'asetpts=PTS-STARTPTS,afade=t=in:d=0.035,afade=t=out:st=' + (duration - 0.1).toFixed(3) + ':d=0.10',
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      tmp,
    ],
    undefined,
    900000,
  );
  const qa = await inspect(tmp, task);
  assert(
    qa.width === 1080 && qa.height === 1920 && Math.abs(qa.duration - duration) < 0.15 && !qa.issues.length,
    'Vertical cut failed inspection. ' + qa.issues.join(', '),
  );
  fs.renameSync(tmp, path.join(dir, 'Short.mp4'));
  for (const name of ['frame.png', 'captions.ass', 'art.json'])
    fs.rmSync(path.join(dir, name), { force: true });
  return qa;
}
