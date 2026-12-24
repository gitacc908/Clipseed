import { randomUUID } from 'node:crypto';
import { killAll } from '../proc.js';
import { throwIfStopped } from '../operation.js';
import { assert, draft } from './store.js';
import { exportEpisode, inspect } from './media.js';
import { record, obsStatus, finishRecording, archivedImpact } from './beamng.js';
import { highlight, targets, takesFor, reviewEdit } from '../../ui/long-form/model.js';

const production = { beamng: { record } };
const kinds = ['check', 'edit', 'export', 'record', 'test', 'shoot', 'produce'];
let running = 0;
export const longFormBusy = () => running;

async function analyze(ctx, ref) {
  const { w, task } = ctx;
  const source = w.source(ref);
  const report = await inspect(source.file, task);
  const previous = w.report(ref);
  const moment =
    ctx.job.pending === ref
      ? ctx.job.impact
      : previous?.event === 'Impact'
        ? previous.moment
        : archivedImpact(source);
  if (moment > 0.8 && moment < report.duration - 0.8) {
    report.moment = moment;
    report.event = 'Impact';
  }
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

async function captureJob(ctx) {
  const { job, checkpoint, w, task } = ctx;
  const p = job.snapshot,
    series = job.kind === 'produce',
    manual = ['test', 'record'].includes(job.kind);
  if (series) job.goals ??= targets(p);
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
        await production[p.type].record(ctx, chapter, take.pass, manual);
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
      job.pending = null;
      if (report.duration < (manual ? job.seconds : 18) - 1 || report.issues.length) {
        job.rejected = ref;
        throw Error(
          (report.issues.join(' • ') || 'Recording ended early') +
            '. Take kept in Footage. Check OBS and game sound, then resume to retry.',
        );
      }
      delete job.rejected;
      job.result = ref;
      if (!manual) {
        chapter.clips.push(...highlight(ref, report, take.seconds, take.replay));
      }
      job.verified = (job.verified || 0) + 1;
      checkpoint('Verified take ' + job.verified + ' • ' + chapter.name);
      if (!series) break;
    }
  }
  if (!manual && !job.applied && (!series || job.verified || job.result)) apply(ctx);
  if (job.kind === 'test') job.message = 'Sound and motion verified • ' + w.report(job.result).peak + ' dB';
  else job.message = manual ? 'Saved in Footage' : 'Verified take added to the timeline';
}

async function execute(ctx) {
  const { job, w } = ctx;
  if (['check', 'edit'].includes(job.kind)) return libraryJob(ctx);
  if (['shoot', 'record', 'test', 'produce'].includes(job.kind) && !job.applied) await captureJob(ctx);
  if (job.kind === 'export' || job.kind === 'produce') {
    assert(!obsStatus(w).startsWith('recording'), 'Stop OBS recording before exporting.');
    await exportEpisode(ctx);
  }
}

// One capture or edit at a time. Persist the edit snapshot, verified takes and encoded
// segments, never child processes or progress estimates. Recovery requires explicit resume.
export class Runner {
  constructor(w) {
    this.w = w;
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
    w.state.jobs.unshift(job);
    this.launch(job);
    return job.id;
  }
  resume(id) {
    assert(!this.active, 'Another job is already running.', 409);
    const job = this.w.state.jobs.find((j) => j.id === id);
    assert(job && ['paused', 'failed'].includes(job.status), 'This job cannot resume.');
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
      })
      .catch((error) => {
        job.status = task.cancelled ? 'paused' : 'failed';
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
