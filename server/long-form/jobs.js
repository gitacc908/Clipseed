import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { folder } from './youtube/io.js';
import { killAll } from '../proc.js';
import { throwIfStopped } from '../operation.js';
import { assert, draft } from './store.js';
import { exportEpisode, inspect } from './media.js';
import { alignFlight } from './windows/runs.js';
import { addTeaser } from './youtube/story.js';
import { configure, produceYouTube, speechSample } from './youtube/production.js';
import { record, obsStatus, finishRecording, archivedImpact } from './beamng.js';
import { highlight, targets, takesFor, reviewEdit } from '../../ui/long-form/model.js';

const production = { beamng: { record } };
const kinds = ['check', 'edit', 'export', 'record', 'test', 'shoot', 'produce', 'youtube'];
let running = 0;
export const longFormBusy = () => running;

async function analyze(ctx, ref) {
  const { w, task } = ctx;
  const source = w.source(ref);
  const previous = w.report(ref);
  const fresh = ctx.job.pending === ref && ctx.job.flight;
  const changes = fresh ? [] : undefined;
  const report = await inspect(source.file, task, changes);
  const flight = fresh ? alignFlight(fresh, changes) : previous?.flight;
  const moment =
    flight?.at ??
    (ctx.job.pending === ref
      ? ctx.job.impact
      : previous?.event === 'Impact'
        ? previous.moment
        : archivedImpact(source));
  if (moment > 0.8 && moment < report.duration - 0.8) {
    report.moment = moment;
    report.event = 'Impact';
  }
  if (flight) report.flight = flight;
  if (flight?.setupIssue) report.issues.push(flight.setupIssue);
  w.state.reports[source.fingerprint] = report;
  w.save();
  return report;
}

function apply(ctx) {
  const { job, w } = ctx;
  const project = w.project(job.project);
  if (project.version === job.version) {
    job.version = w.update(job.project, { ...job.snapshot, version: project.version }).version;
  } else {
    // An edit made while recording must survive, including edits in a different browser.
    const copy = w.add({ ...job.snapshot, name: job.snapshot.name.slice(0, 184) + ' · auto edit' });
    job.project = copy.id;
    job.version = copy.version;
  }
  job.applied = true;
  w.save();
}

async function libraryJob(ctx) {
  const { w, job, checkpoint, task } = ctx;
  if (job.applied) return;
  const clips = [];
  let rejected = 0;
  for (const [i, ref] of job.refs.entries()) {
    throwIfStopped(task);
    checkpoint('Checking ' + (i + 1) + ' of ' + job.refs.length + ' • ' + w.source(ref).name);
    let report = w.report(ref);
    if (!report || (job.kind === 'check' && report.checked < job.created)) {
      try {
        report = await analyze(ctx, ref);
      } catch (error) {
        throwIfStopped(task);
        if (error.code === 'ENOENT') throw error;
        report = { issues: ['Unreadable recording'], checked: Date.now() };
        w.state.reports[w.source(ref).fingerprint] = report;
        w.save();
      }
    }
    if (report.issues.length || report.duration < 1.2) rejected++;
    else if (job.kind === 'edit') {
      // Old media checks predate telemetry support.
      const hit = report.event ? undefined : archivedImpact(w.source(ref));
      if (hit > 0.8 && hit < report.duration - 0.8) Object.assign(report, { moment: hit, event: 'Impact' });
      clips.push(...highlight(ref, report, 14, job.snapshot.replay));
    }
  }
  if (job.kind === 'edit') {
    assert(clips.length, 'No usable highlights. Review the sound and picture checks in Footage.');
    const chapter = job.snapshot.chapters[job.index];
    assert(chapter.clips.length + clips.length <= 120, 'Too many clips. Choose fewer recordings.');
    chapter.clips.push(...clips);
    apply(ctx);
  }
  job.message =
    (job.kind === 'edit' ? clips.length + ' clips added' : job.refs.length + ' checked') +
    (rejected ? ' • ' + rejected + ' need review' : '');
}

// Keep warnings on the raw recording. A stationary camera in unused OBS
// handles should not interrupt the shoot. All selected intervals are checked.
export function unusedFreeze(report, cuts) {
  return !!(
    report.frozen &&
    report.freezes?.length &&
    report.issues.length === 1 &&
    report.issues[0].startsWith('Frozen video') &&
    cuts.length &&
    report.freezes.every(([a, b]) => cuts.every((k) => k.end <= a - 0.05 || k.start >= b + 0.05))
  );
}

async function captureJob(ctx) {
  const { job, checkpoint, w, task } = ctx;
  const p = job.snapshot,
    series = job.kind === 'produce' || job.mode === 'produce',
    manual = ['test', 'record'].includes(job.kind);
  if (series) {
    job.goals ??= targets(p);
    job.totalTakes ??= p.chapters.reduce(
      (count, c, i) => count + takesFor(c, job.goals[i], p.replay).length,
      job.verified || 0,
    );
  }
  for (const [i, chapter] of p.chapters.entries()) {
    if (!series && (i !== job.index || job.result)) continue;
    while (true) {
      const take = series
        ? takesFor(chapter, job.goals[i], p.replay)[0]
        : { pass: 0, seconds: 14, replay: p.replay };
      if (!take) break;
      throwIfStopped(task);
      if (job.recording) await finishRecording(w, job);
      if (!job.pending) {
        checkpoint('Preparing ' + chapter.name);
        if (ctx.windows) await ctx.windows.record(ctx, chapter, take.pass);
        else await production[p.type].record(ctx, chapter, take.pass, manual);
      }
      throwIfStopped(task);
      const ref = job.pending;
      checkpoint('Checking sound and motion • ' + (manual ? w.source(ref).name : chapter.name));
      let report;
      try {
        report = await analyze(ctx, ref);
      } catch (error) {
        throwIfStopped(task);
        job.pending = null;
        job.rejected = ref;
        throw Error('Unreadable take. Verify the OBS encoder and resume to retry. ' + error.message);
      }
      delete job.flight;
      job.pending = null;
      if (
        ctx.windows &&
        (report.width !== 1920 || report.height !== 1080 || Math.abs(report.fps - 60) > 0.1)
      ) {
        report.issues.push('Check the 1080p60 filming profile');
      }
      const cuts = !manual && report.duration >= 17 ? highlight(ref, report, take.seconds, take.replay) : [];
      const outside = ctx.windows && unusedFreeze(report, cuts);
      if (report.duration < (manual ? job.seconds : 18) - 1 || (report.issues.length && !outside)) {
        job.rejected = ref;
        if (ctx.windows && report.flight?.setupIssue && !job.launchRetry) {
          job.launchRetry = true;
          job.retryCount = (job.retryCount || 0) + 1;
          checkpoint(report.flight.setupIssue + '. Retrying the approach once');
          continue;
        }
        if (ctx.windows && report.frozen && report.issues.length === 1 && !job.cameraRetry) {
          job.cameraRetry = true;
          job.retryCount = (job.retryCount || 0) + 1;
          checkpoint('Frozen picture in the edit. Retrying this pass once');
          continue;
        }
        throw Error(
          (report.issues.join(' • ') || 'Recording ended early') +
            '. Take kept in Footage. Check OBS and game sound, then resume to retry.',
        );
      }
      delete job.rejected;
      delete job.cameraRetry;
      delete job.launchRetry;
      if (outside) job.trimmedFreezes = (job.trimmedFreezes || 0) + 1;
      job.result = ref;
      if (!manual) chapter.clips.push(...cuts);
      job.verified = (job.verified || 0) + 1;
      checkpoint('Verified take ' + job.verified + ' • ' + chapter.name);
      if (!series) break;
    }
  }
  if (!manual && !job.applied && (!series || job.verified || job.result)) {
    if (job.kind === 'youtube') addTeaser(w, job);
    apply(ctx);
  }
  if (job.kind === 'test') job.message = 'Sound and motion verified • ' + w.report(job.result).peak + ' dB';
  else job.message = manual ? 'Saved in Footage' : 'Verified take added to the timeline';
}

async function execute(ctx) {
  const { job, w } = ctx;
  if (job.kind === 'youtube') return produceYouTube(ctx, captureJob);
  if (['check', 'edit'].includes(job.kind)) return libraryJob(ctx);
  if (['shoot', 'record', 'test', 'produce'].includes(job.kind) && !job.applied) await captureJob(ctx);
  if (job.kind === 'export' || job.kind === 'produce') {
    assert(!obsStatus(w).startsWith('recording'), 'Stop OBS recording before exporting.');
    await exportEpisode(ctx);
  }
}

// Only offer retakes for a paused shoot's own recordings. Keep all source files,
// older rounds and any footage the editor had imported before the job.
export function lastRound(w, job) {
  if (
    job.mode !== 'produce' ||
    job.youtube?.capture !== 'windows' ||
    job.applied ||
    job.pending ||
    job.windowsOwners ||
    !job.verified ||
    !job.snapshot ||
    !['paused', 'failed'].includes(job.status)
  )
    return;
  const dir = path.join(folder(w, job.id), 'takes');
  const belongs = (k) => /^[0-9a-f]{24}$/.test(k.ref) && fs.existsSync(path.join(dir, k.ref + '.json'));
  const c = job.snapshot.chapters.findLast((ch) => ch.clips.some(belongs));
  if (!c) return;
  const refs = [...new Set(c.clips.filter(belongs).map((k) => k.ref))];
  if (refs.length > job.verified) return;
  return { chapter: c, refs };
}

// One capture or edit at a time. Persist the edit snapshot, verified takes and encoded
// segments, never child processes or progress estimates. Recovery requires explicit resume.
export class Runner {
  constructor(w) {
    this.w = w;
  }
  async sample(id, body) {
    assert(!this.active, 'Wait for the current Long-form task to finish.', 409);
    const task = { controller: new AbortController() };
    this.active = { job: { id }, task };
    running++;
    try {
      return await speechSample(this.w, id, body, { task });
    } finally {
      this.active = null;
      running--;
    }
  }
  start(body) {
    assert(!this.active, 'A Long-form job is already running.', 409);
    const { kind, project, index = 0, seconds = 18, refs = [] } = body;
    const w = this.w,
      p = w.project(project);
    assert(kinds.includes(kind) && Number.isInteger(index) && p.chapters[index], 'Select a chapter.');
    assert(Number.isInteger(seconds) && seconds >= 3 && seconds <= 120, 'Record for 3–120 seconds.');
    if (!['record', 'test', 'shoot'].includes(kind)) w.scan();
    if (kind === 'edit' || kind === 'check') {
      assert(Array.isArray(refs) && refs.length && refs.length <= 200, 'Select up to 200 takes.');
      for (const ref of refs) w.source(ref);
    }
    if (kind === 'export' || kind === 'produce') {
      const issue = reviewEdit(p, w.library(), kind === 'produce').find((x) => !x.warning);
      if (issue) throw Error(p.chapters[issue.index].name + ' • ' + issue.message);
    }
    if (kind === 'produce' || kind === 'shoot') {
      const goals = targets(p);
      for (const [i, c] of p.chapters.entries()) {
        const takes =
          kind === 'produce' ? takesFor(c, goals[i], p.replay) : i === index ? [{ replay: p.replay }] : [];
        const cuts = takes.reduce((n, t) => n + 1 + Number(t.replay), c.clips.length);
        assert(cuts <= 120, 'Add another chapter or reduce the target length for ' + c.name + '.');
      }
    }
    const job = {
      id: randomUUID(),
      project,
      name: p.name,
      kind,
      index,
      seconds: kind === 'test' ? 5 : seconds,
      version: p.version,
      created: Date.now(),
      refs: ['edit', 'check'].includes(kind) ? refs : [],
      snapshot: draft(p),
      thumb: w.state.thumbs[p.id],
    };
    if (kind === 'youtube') configure(w, p, job, body.youtube);
    w.state.jobs.unshift(job);
    this.launch(job);
    return job.id;
  }
  retake(id, expected) {
    assert(!this.active, 'Pause the shoot before marking retakes.', 409);
    const job = this.w.state.jobs.find((j) => j.id === id);
    const round = job && lastRound(this.w, job);
    assert(
      round && expected === round.refs.at(-1),
      'This round changed or is already part of a saved edit.',
      409,
    );
    round.chapter.clips = round.chapter.clips.filter((k) => !round.refs.includes(k.ref));
    job.verified -= round.refs.length;
    job.retakeCount = (job.retakeCount || 0) + round.refs.length;
    delete job.result;
    job.status = 'paused';
    job.message = 'Ready to refilm ' + round.chapter.name + '. The first takes remain in Footage.';
    this.w.save();
  }
  resume(id) {
    assert(!this.active, 'Another job is already running.', 409);
    const job = this.w.state.jobs.find((j) => j.id === id);
    assert(job && ['paused', 'failed'].includes(job.status), 'This job cannot resume.');
    assert(!job.awaitingReview, 'Approve the narration script before resuming.', 409);
    const jobs = this.w.state.jobs;
    jobs.splice(jobs.indexOf(job), 1);
    jobs.unshift(job);
    this.launch(job);
  }
  pause(id) {
    assert(this.active?.job.id === id, 'Job is no longer running.');
    this.active.task.cancelled = true;
    killAll(this.active.task);
  }
  launch(job) {
    const w = this.w,
      task = {};
    const checkpoint = (message) => {
      job.message = message;
      w.save();
    };
    this.active = { job, task };
    running++;
    job.status = 'running';
    checkpoint('Starting');
    this.finished = execute({ w, job, task, checkpoint })
      .then(() => {
        job.status = 'done';
        job.finished = Date.now();
        delete job.snapshot;
        delete job.youtube;
      })
      .catch((error) => {
        job.status = task.cancelled || error.review ? 'paused' : 'failed';
        job.message = task.cancelled
          ? 'Paused. Verified work is saved.'
          : [error.message, ...(error.tail?.slice(-2) || [])].join(' ').slice(0, 500);
      })
      .finally(() => {
        this.active = null;
        running--;
        w.save();
      });
  }
}
