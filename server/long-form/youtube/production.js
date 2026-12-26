import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { assert, read, draft, atomic } from '../store.js';
import { shootWindows } from '../windows/pilot.js';
import { profiles } from '../windows/profiles.js';
import { validateSetup } from '../windows/runs.js';
import { exportEpisode } from '../media.js';
import { obsStatus } from '../beamng.js';
import { throwIfStopped } from '../../operation.js';
import { reviewEdit, shootList, shotKey } from '../../../ui/long-form/model.js';
import { options, publicExamples, examples } from './research.js';
import { selectPitch } from './pitch.js';
import { previousTests } from './experiments.js';
import { story } from './story.js';
import { checkVoice, narrate } from './narration.js';
import { describeShorts, editorial } from './writer.js';
import { feedback, highlights } from './timing.js';
import { deliver, makeShort, readCaptions } from './delivery.js';
import { agent, folder, complete, writeJSON, clean, issue, countWords, plain } from './io.js';

const isCut = (mode) => mode === 'finish' || mode === 'produce' || mode === 'voice';

// Reuse the exact picture, sound and timed dialogue of a game-sound release.
// A changed draft or a different export is never substituted for the selection.
function voiceSource(w, job) {
  const opt = job.youtube;
  const { report, job: parent } = complete(w, opt.source);
  assert(
    parent.project === job.project &&
      ['finish', 'produce'].includes(parent.mode) &&
      report.source === opt.source &&
      !report.voice &&
      !report.captions.count &&
      report.creative.script?.some((b) => b.line),
    'Choose a release with a timed script and no existing narration or captions.',
  );
  const { size, mtimeMs } = fs.statSync(w.source(opt.source).file);
  const key = size + '/' + mtimeMs;
  assert(
    !opt.sourceKey || opt.sourceKey === key,
    'The selected movie changed. Review the new cut first.',
    409,
  );
  opt.sourceKey = key;
  return report;
}

export function configure(w, p, job, request) {
  const opt = options(request, w, p);
  job.youtube = opt;
  job.mode = opt.mode;
  if (opt.source) {
    const render = w.state.renders.find((r) => r.ref === opt.source);
    job.snapshot = draft(render.snapshot);
    w.source(opt.source);
  }
  if (opt.mode === 'voice') {
    voiceSource(w, job);
    return job;
  }
  if (opt.plan) {
    const plan = complete(w, opt.plan);
    if (p.youtubePlan?.id === opt.plan) opt.opening = p.youtubePlan.opening;
    assert(
      plan.job.project === p.id &&
        plan.job.mode === 'plan' &&
        isCut(opt.mode) &&
        plan.report.signature === shotKey(p),
      'The shot plan changed. Generate a matching plan or start a fresh production.',
    );
  }
  if (opt.mode === 'short') {
    const parent = complete(w, opt.parent);
    assert(
      parent.job.project === p.id &&
        parent.report.source === opt.source &&
        parent.report.creative?.shorts[opt.index],
      'Choose an existing highlight for this episode.',
    );
    const span = parent.report.creative.shorts[opt.index];
    assert(
      opt.leadAt == null || opt.leadAt + 2.4 <= span.end - span.start,
      'The opening shot extends past the end of this Short.',
    );
  }
  if (isCut(opt.mode)) {
    const issue = reviewEdit(p, w.library(), opt.mode === 'produce').find((r) => !r.warning);
    assert(!issue, issue?.message);
    if (opt.mode === 'produce') {
      const takes = shootList(p);
      if (opt.capture === 'windows' && (takes.length || opt.idea)) {
        profiles(w);
        if (!opt.idea) validateSetup(p);
      }
      assert(takes.length <= 260, 'Split this production into fewer than 261 takes.');
      for (const [i, c] of p.chapters.entries()) {
        const n = takes
          .filter((t) => t.index === i)
          .reduce((s, t) => s + 1 + Number(t.replay), c.clips.length);
        assert(n <= 120, 'There are too many cuts in ' + c.name + '.');
      }
    }
  }
  return job;
}

function contextFor(w, job) {
  if (!job.youtube.history) return { recent: [] };
  const recent = [
    ...new Set([
      ...w.state.jobs
        .filter((j) => j.picked && j.id !== job.id && j.status === 'done')
        .slice(0, 12)
        .map((j) => j.name),
      ...w.state.projects
        .filter((p) => p.id !== job.project)
        .slice(0, 12)
        .map((p) => clean(p.concept || p.name, 150)),
    ]),
  ];
  let change;
  for (const j of w.state.jobs) {
    if (j.kind !== 'youtube' || j.status !== 'done' || j.mode !== 'package' || !j.hasRetention) continue;
    const r = read(path.join(folder(w, j.id), 'report.json'));
    if (r?.retention?.change) {
      change = r.retention.change;
      break;
    }
  }
  return { recent, change, tests: previousTests(w) };
}
async function research(ctx) {
  const opt = ctx.job.youtube;
  if (!opt.handles.length) return opt.videos;
  ctx.checkpoint('Reading public YouTube channel metadata');
  const data = await publicExamples(opt.handles, ctx.task);
  if (!data.length)
    issue(
      ctx,
      'No comparable public videos were available. The brief uses the project and supplied examples.',
    );
  return examples([...opt.videos, ...data]);
}
function restorePlan(ctx) {
  const opt = ctx.job.youtube;
  if (!opt.plan) return;
  const plan = complete(ctx.w, opt.plan);
  const take = plan.report.creative;
  // Reuse the approved hook, copy and title pair. Commentary follows the actual action windows.
  return {
    ...take,
    hook: take.hooks[opt.opening] || take.hook,
    variants: [...take.variants].sort(
      (a, b) => Number(b.title === ctx.job.snapshot.title) - Number(a.title === ctx.job.snapshot.title),
    ),
  };
}

async function build(ctx, capture) {
  const { w, job, dir, task, checkpoint } = ctx,
    opt = job.youtube;
  const p = job.snapshot;
  const cache = path.join(dir, 'draft.json');
  const lessons = contextFor(w, job);
  const saved = read(cache);
  if (opt.mode === 'voice') {
    ctx.previousCut = voiceSource(w, job);
  }
  let videos = [];
  if (!saved && !ctx.previousCut) videos = await research(ctx);
  if (opt.idea && !job.picked) {
    const info = await agent(ctx, { action: 'collect', videos, duration: p.target, target: 6 });
    const choice = await selectPitch(ctx, lessons, info.research);
    const next = draft({
      ...p,
      name: choice.name,
      concept: choice.concept,
      title: choice.name,
      chapters: choice.chapters,
    });
    if (opt.mode === 'produce')
      assert(shootList(next).length <= 260, 'Choose a shorter target for this concept.');
    Object.assign(p, next);
    job.alternatives = choice.alternatives;
    job.name = p.name;
    job.picked = true;
    checkpoint('Selected a new challenge');
  }
  if (opt.template && !job.exported) await checkVoice(ctx);
  // A resumed nine-minute shoot can be inside the editor's eight-minute
  // tolerance. Keep the original goals and apply even the last saved pass.
  if (opt.mode === 'produce' && !job.applied && !job.exported && (job.goals || shootList(p).length)) {
    if (opt.capture === 'windows') await shootWindows(ctx, capture);
    else await capture(ctx);
    throwIfStopped(task);
  }
  if (isCut(opt.mode)) {
    assert(!obsStatus(w).startsWith('recording'), 'Stop recording before exporting.');
    assert(
      p.chapters.every((c) => c.clips.length && c.name.trim()),
      'Give every chapter a name and at least one clip.',
    );
  }
  const s = story(p, w, opt.mode === 'plan');
  assert(s.duration > 0, 'This edit has no duration.');
  const source = opt.source || (job.exported ? job.id : undefined);
  let record = saved;
  if (!record && ctx.previousCut) {
    record = {
      captions: { body: '', source: '' },
      found: { cues: [], research: ctx.previousCut.research },
      creative: ctx.previousCut.creative,
    };
    writeJSON(cache, record);
  }
  if (!record) {
    const captions = await readCaptions(ctx, source && w.source(source).file);
    checkpoint('Checking speech, edit points and public examples');
    const found = await agent(ctx, {
      action: 'collect',
      transcript: captions.body,
      duration: s.duration,
      target: s.n,
      videos,
      csv: opt.csv,
      axis: opt.axis,
    });
    const retention = feedback(found.retention, s);
    if (retention) lessons.change = retention.change;
    const approved = restorePlan(ctx);
    const creative = await editorial(
      ctx,
      s,
      found,
      lessons,
      opt.mode === 'plan' ? [] : highlights(s, found.cues),
      approved,
    );
    if (approved) {
      for (const key of ['variants', 'candidates', 'description', 'tags', 'queries'])
        creative[key] = approved[key];
      if (approved.hook.text === creative.hook.text) creative.hooks = approved.hooks;
    }
    if (!creative.variants.length) throw Error('No usable title and cover pairing.');
    record = { captions, found, retention, creative };
    writeJSON(cache, record);
  }
  let { captions, found, retention, creative } = record;
  const preferred = creative.variants[0];
  if (isCut(opt.mode) && !job.exported) {
    if (opt.template) {
      job.voiceReady = true;
      if (opt.reviewVoice && !job.approved) {
        job.awaitingReview = true;
        throw Object.assign(Error('Review the English script before ordering Lumean speech.'), {
          review: true,
        });
      }
      const voice = await narrate(ctx, creative.script, s.duration);
      ctx.voiceTrack = voice.file;
      captions = { body: voice.body, source: 'lumean' };
      record.captions = captions;
      writeJSON(cache, record);
    }
    ctx.graphics = opt.graphics;
    ctx.story = s;
    ctx.master = true;
    p.title = preferred.title;
    p.description = creative.description;
    p.tags = '#BeamNGdrive #BeamNG';
    job.result = undefined;
    await exportEpisode(ctx);
    job.exported = true;
    delete job.voiceReady;
    checkpoint('Video export saved. Building the release files');
  }
  const master = isCut(opt.mode) ? job.id : opt.source;
  if (isCut(opt.mode) && (opt.template || (opt.transcribe && !captions.body))) {
    if (!captions.body) captions = await readCaptions(ctx, w.source(master).file);
    if (captions.body) {
      const analysis = await agent(ctx, {
        action: 'collect',
        transcript: captions.body,
        duration: s.duration,
        target: s.n,
      });
      found = { ...found, ...analysis };
      const shorts = describeShorts(
        highlights(s, found.cues),
        creative.hooks.map((h) => h.text),
        s,
      );
      const intro = creative.script.find((b) => b.line)?.line;
      const scores = await agent(ctx, {
        action: 'score',
        hooks: [...shorts.map((span) => span.hook), ...(intro ? [intro] : [])],
        pairs: [],
      });
      if (intro) creative.original.hook = scores.hooks.pop();
      creative.shorts = shorts.map((span, i) => ({ ...span, opening: scores.hooks[i] }));
    }
  }
  if (found.cues.length) writeJSON(path.join(dir, 'cues.json'), found.cues);
  const result = await deliver(ctx, s, creative, found, captions, master, retention);
  if (isCut(opt.mode) && result.assets.includes('English.srt')) {
    atomic(path.join(w.output, master, 'episode.en.srt'), fs.readFileSync(path.join(dir, 'English.srt')));
  }
  if (isCut(opt.mode) && preferred.file) {
    const cover = path.join(dir, preferred.file);
    atomic(w.thumbnail(master), fs.readFileSync(cover));
  }
  result.signature = shotKey(p);
  if (opt.mode === 'plan')
    result.plan = { name: p.name, concept: p.concept, chapters: p.chapters.map(({ clips, ...ch }) => ch) };
  writeJSON(path.join(dir, 'report.json'), result);
  job.hasRetention = !!retention;
  job.message =
    (opt.mode === 'plan' ? 'Production plan ready' : 'YouTube files ready') +
    (result.warnings.length
      ? ' • ' +
        result.warnings.length +
        (result.warnings.length === 1 ? ' check to review' : ' checks to review')
      : '');
  if (isCut(opt.mode)) job.result = master;
  for (const file of ['voice.wav', 'art.json', 'draft.json', 'files.json', 'voice.wav.part']) {
    fs.rmSync(path.join(dir, file), { force: true });
  }
}

export async function produceYouTube(ctx, capture) {
  ctx.dir = folder(ctx.w, ctx.job.id);
  fs.mkdirSync(ctx.dir, { recursive: true });
  ctx.task.controller = new AbortController();
  if (ctx.job.mode === 'short') await makeShort(ctx);
  else await build(ctx, capture);
  ctx.job.kit = ctx.job.id;
}

export function applyChoice(w, id, body) {
  const { job, dir, report } = complete(w, id);
  const p = w.project(job.project);
  assert(Number.isInteger(body.index) && body.index >= 0 && body.index < 3, 'Choose A, B or C.');
  const choice = report.creative?.variants[body.index];
  assert(choice, 'This title option is missing.');
  assert(body.version === p.version, 'The draft changed. Reload first.', 409);
  const replan = report.plan && report.signature !== shotKey(p);
  if (replan)
    assert(
      job.version === p.version && !p.chapters.some((c) => c.clips.length),
      'A new shot plan needs an empty, unchanged draft.',
      409,
    );
  const changes = replan
    ? { ...report.plan, chapters: report.plan.chapters.map((c) => ({ ...c, clips: [] })) }
    : {};
  const opening =
    body.opening ?? report.creative.hooks.findIndex((x) => x.text === report.creative.hook.text);
  if (report.plan)
    assert(Number.isInteger(opening) && report.creative.hooks[opening], 'Select an opening line.');
  const updated = {
    ...p,
    ...changes,
    title: choice.title,
    description: report.creative.description,
    tags: '#BeamNGdrive #BeamNG',
  };
  draft(updated);
  if (choice.file) {
    assert(/^Thumbnail-[ABC]\.jpg$/.test(choice.file), 'Invalid thumbnail.');
    const thumb = randomUUID(),
      dest = w.thumbnail(thumb);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(dir, choice.file), dest);
    w.state.thumbs[p.id] = thumb;
  }
  const saved = w.update(p.id, updated);
  if (report.plan) {
    saved.youtubePlan = { id, opening };
    w.save();
  }
  return saved;
}

// These endpoints return only editable dialogue. Timing, prompt inputs, claims and
// file paths remain in the local job. Editing a line never changes a previous export.
function editable(w, id) {
  const job = w.state.jobs.find((j) => j.id === id && j.kind === 'youtube');
  assert(
    job?.voiceReady && !job.exported && ['failed', 'paused'].includes(job.status),
    'This script is not waiting for review.',
    409,
  );
  const file = path.join(folder(w, id), 'draft.json');
  const data = read(file);
  assert(Array.isArray(data?.creative?.script), 'The saved script is offline.', 404);
  return { data, job, file };
}
export function speechDraft(w, id) {
  const { job, data } = editable(w, id);
  return {
    voice: job.voice,
    revision: job.revision || 0,
    lines: data.creative.script.map(({ start, end, cap, role, line, visual }) => ({
      start,
      end,
      cap,
      role,
      line,
      visual,
    })),
  };
}
export function acceptSpeech(w, id, body) {
  const { data, job, file } = editable(w, id);
  const source = data.creative.script;
  assert((job.revision || 0) === body.revision, 'Another window edited this script. Reopen the review.', 409);
  assert(Array.isArray(body.lines) && body.lines.length === source.length, 'The number of shots changed.');
  const lines = source.map((b, i) => {
    const line = plain(body.lines[i], 320, 'line ' + (i + 1)).replace(/\s+/g, ' ');
    assert(
      !/[{}<>]/.test(line) && countWords(line) <= b.cap,
      'Use up to ' + b.cap + ' plain words in line ' + (i + 1) + '.',
    );
    return { ...b, line };
  });
  const n = lines.filter((b) => b.line).length;
  assert(n >= 1 && n <= 200, 'Choose 1 to 200 spoken lines. Leave other lines empty.');
  const words = lines.reduce((sum, b) => sum + countWords(b.line), 0);
  data.creative = { ...data.creative, script: lines, words, speakingSeconds: Math.round(words / 2.5) };
  writeJSON(file, data);
  job.revision = body.revision + 1;
  job.approved = true;
  delete job.awaitingReview;
  w.save();
}
