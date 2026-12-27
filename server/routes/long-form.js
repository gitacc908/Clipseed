import { mkdirSync, lstatSync } from 'node:fs';
import express from 'express';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Workspace, settings, assert } from '../long-form/store.js';
import { configured } from '../long-form/windows/profiles.js';
import { complete } from '../long-form/youtube/io.js';
import { saveTest } from '../long-form/youtube/experiments.js';
import { applyChoice, speechDraft, saveSpeech, acceptSpeech } from '../long-form/youtube/production.js';
import { getModelChoice } from '../claude.js';
import { lumeanKey, lumeanTemplates } from '../lumean.js';
import { lukeName } from '../../ui/long-form/commentary.js';
import { Runner, lastRound } from '../long-form/jobs.js';
import { frame, playable, still, mixedCut } from '../long-form/media.js';
import { health, install, obsStatus } from '../long-form/beamng.js';
import { bridgePlan, newProject, timeline, youtube } from '../../ui/long-form/model.js';

export function longFormRoutes(paths) {
  const router = express.Router();
  let w, runner, init, checking;
  router.use((req, res, next) => {
    const host = req.get('host');
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const origin = req.get('origin');
    if (
      !local ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
      (origin && origin !== 'http://' + host && origin !== 'https://' + host) ||
      (req.method === 'POST' && !req.is('application/json'))
    )
      return res.status(403).json({ message: 'Open Clipseed on this computer.' });
    res.set('Cache-Control', 'no-store');
    next();
  });
  function route(verb, url, handler) {
    router[verb](url, async (req, res) => {
      try {
        if (!init) {
          w = new Workspace(paths);
          runner = new Runner(w);
          init = w.importBridge().catch((e) => {
            w.warning = 'Bridge import failed • ' + e.message;
          });
        }
        await init;
        const data = await handler(req, res);
        if (data !== undefined) res.json(data);
      } catch (error) {
        if (!res.headersSent) res.status(error.status || 400).json({ message: error.message });
      }
    });
  }
  const send = (res, file) => {
    res.sendFile(path.resolve(file), { dotfiles: 'allow' });
  };
  const jobs = () =>
    w.state.jobs.map((job) => {
      const { snapshot, refs, youtube, windowsOwners, flight, ...j } = job;
      const redo = lastRound(w, job);
      if (redo) j.retake = { chapter: redo.chapter.name, count: redo.refs.length, last: redo.refs.at(-1) };
      return j;
    });
  route('get', '/state', () => {
    const { projects, templates, settings, renders, thumbs } = w.state;
    return {
      projects,
      templates,
      settings,
      thumbs,
      jobs: jobs(),
      youtube: {
        windows: configured(w),
        research: !!process.env.YOUTUBE_API_KEY,
        narration: !!lumeanKey(),
        writer: getModelChoice(),
      },
      warning: w.warning,
      library: w.library(),
      bridgeCuts: w.bridgeCuts(),
      renders: renders.map(({ snapshot, ...r }) => ({
        ...r,
        youtube: youtube(snapshot),
        fps: snapshot.fps,
        chapters: timeline(snapshot.chapters).map(({ name, start, end }) => ({ name, start, end })),
      })),
    };
  });
  route('get', '/jobs', jobs);
  route('post', '/youtube-voices', async () => {
    assert(lumeanKey(), 'Add a Lumean key in Studio first.');
    const list = await lumeanTemplates({ withDelivery: true });
    return list.map(({ id, name, canAct }) => ({ id: String(id), name, canAct: !!canAct }));
  });
  route('post', '/youtube/:id/sample', async ({ params, body }) => {
    if (checking) await checking;
    return runner.sample(params.id, body);
  });
  route('get', '/youtube/:id/lines', ({ params }) => speechDraft(w, params.id));
  route('post', '/youtube/:id/review', async ({ params, body }) => {
    if (checking) await checking;
    assert(!runner.active, 'Wait for the current job to finish.', 409);
    saveSpeech(w, params.id, body);
    return { ok: true };
  });
  route('post', '/youtube/:id/lines', async ({ params, body }) => {
    if (checking) await checking;
    assert(!runner.active, 'Wait for the current job to finish.', 409);
    acceptSpeech(w, params.id, body);
    runner.resume(params.id);
    return { ok: true };
  });
  route('get', '/youtube/:id', ({ params }) => {
    const { report, job } = complete(w, params.id);
    return { ...report, experiment: job.experiment };
  });
  route('post', '/youtube/:id/test', ({ params, body }) => saveTest(w, params.id, body));
  route('get', '/youtube/:id/files/:name', ({ params }, res) => {
    const { dir, report } = complete(w, params.id);
    const { name } = params;
    assert(
      /^[A-Za-z0-9-]+\.(txt|jpg|srt|zip|mp4)$/.test(name) && report.assets.includes(name),
      'Unknown file.',
      404,
    );
    const file = path.join(dir, name);
    assert(lstatSync(file, { throwIfNoEntry: false })?.isFile(), 'This file is offline.', 404);
    res.set('X-Content-Type-Options', 'nosniff');
    send(res, file);
  });
  route('post', '/youtube/:id/apply', ({ params, body }) => {
    assert(!runner.active, 'Finish the current job before changing the draft.', 409);
    return applyChoice(w, params.id, body);
  });
  route('post', '/projects', ({ body }) => {
    const template =
      body.template === 'bridge-plan'
        ? { chapters: bridgePlan(w.state.settings) }
        : w.state.templates.find((t) => t.id === body.template);
    if (body.template) assert(template, 'Template was not found.');
    const concept = String(body.concept || '').slice(0, 5000);
    return w.add(newProject(concept, w.state.settings, template));
  });
  route('post', '/projects/:id', ({ params, body }) => w.update(params.id, body));
  route('post', '/templates', ({ body }) => {
    const p = w.project(body.project);
    assert(typeof body.name === 'string' && body.name.trim(), 'Name your template.');
    w.state.templates.unshift({
      id: randomUUID(),
      name: body.name.trim().slice(0, 80),
      fps: p.fps,
      target: p.target,
      replay: p.replay,
      type: p.type,
      chapters: p.chapters.map((c) => ({ ...c, clips: [] })),
    });
    w.save();
    return { ok: true };
  });
  route('post', '/settings', async ({ body }) => {
    const next = settings(body);
    // Pin the exact account template once. Creating a project, opening the
    // editor and changing unrelated defaults must not contact the provider.
    let luke = w.state.settings.lukeTemplate;
    if (body.defaultLuke === true && !luke) {
      const list = await lumeanTemplates({ withDelivery: true });
      const matches = list.filter((v) => v.name === lukeName && v.canAct);
      assert(matches.length === 1, 'Choose one compatible Clipseed · BeamNG · Luke template in Lumean.');
      luke = String(matches[0].id);
    }
    if (luke && body.defaultLuke !== false) next.lukeTemplate = luke;
    w.state.settings = next;
    w.save();
    return w.state.settings;
  });
  route('post', '/scan', async () => {
    w.scan();
    await w.importBridge();
    w.warning = '';
    return { ok: true };
  });
  route('post', '/health', () => {
    assert(!runner.active, 'Finish the current job before testing the pilot.');
    // Do not let overlapping health probes replace an active pilot cue.
    checking ??= health(w).finally(() => {
      checking = null;
    });
    return checking;
  });
  route('post', '/install', () => {
    assert(!runner.active && !checking, 'Wait for the current job or setup check to finish.');
    install(w);
    return { ok: true };
  });
  route('post', '/jobs', async ({ body }) => {
    if (checking) await checking;
    return { id: runner.start(body) };
  });
  route('post', '/jobs/:id/retake', ({ params, body }) => {
    runner.retake(params.id, body.last);
    return { ok: true };
  });
  route('post', '/jobs/:id/recover', ({ params }) => {
    const job = w.state.jobs.find((j) => j.id === params.id);
    assert(
      (job?.kind === 'produce' || job?.mode === 'produce') &&
        job.snapshot &&
        job.verified &&
        !job.applied &&
        ['paused', 'failed'].includes(job.status),
      'No partial edit to recover.',
    );
    return w.add({ ...job.snapshot, name: job.name.slice(0, 180) + ' · verified takes' });
  });
  for (const action of ['pause', 'resume'])
    route('post', '/jobs/:id/' + action, async ({ params }) => {
      if (action === 'resume' && checking) await checking;
      runner[action](params.id);
      return { ok: true };
    });
  route('get', '/mix/:project/:chapter/:cut', async ({ params, query }, res) => {
    const p = w.project(params.project);
    assert(p.version === Number(query.version), 'Save the current edit and try again.', 409);
    const clip = p.chapters[Number(params.chapter)]?.clips[Number(params.cut)];
    assert(clip, 'Select a cut.');
    assert(
      !runner.active && !obsStatus(w).startsWith('recording'),
      'Finish the current job before previewing a mix.',
    );
    send(res, await mixedCut(w, clip, p.fps));
  });
  route('get', '/media/:ref', async ({ params }, res) => {
    send(res, await playable(w, w.source(params.ref)));
  });
  route('get', '/original/:ref', ({ params }, res) => {
    const { file } = w.source(params.ref);
    res.attachment(path.basename(file));
    send(res, file);
  });
  route('get', '/still/:ref', async ({ params, query }, res) => {
    const file = await still(w, w.source(params.ref), Number(query.time || 0), query.size === 'preview');
    res.set('Cache-Control', 'private, max-age=86400');
    send(res, file);
  });
  route('get', '/thumb/:id', ({ params }, res) => {
    assert(
      Object.values(w.state.thumbs).includes(params.id) || w.state.renders.some((r) => r.ref === params.id),
      'Unknown thumbnail.',
      404,
    );
    send(res, w.thumbnail(params.id));
  });
  route('post', '/thumb', async ({ body }) => {
    const p = w.project(body.project);
    const id = randomUUID();
    const file = w.thumbnail(id);
    mkdirSync(path.dirname(file), { recursive: true });
    await frame(w.source(body.ref).file, file, body.time, 1920);
    w.state.thumbs[p.id] = id;
    w.save();
    return { id };
  });
  return router;
}
