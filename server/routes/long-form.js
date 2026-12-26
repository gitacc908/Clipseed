import { mkdirSync } from 'node:fs';
import express from 'express';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Workspace, settings, assert } from '../long-form/store.js';
import { Runner } from '../long-form/jobs.js';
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
  const jobs = () => w.state.jobs.map(({ snapshot, refs, ...j }) => j);
  route('get', '/state', () => {
    const { projects, templates, settings, renders, thumbs } = w.state;
    return {
      projects,
      templates,
      settings,
      thumbs,
      jobs: jobs(),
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
  route('post', '/settings', ({ body }) => {
    w.state.settings = settings(body);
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
  route('post', '/jobs/:id/recover', ({ params }) => {
    const job = w.state.jobs.find((j) => j.id === params.id);
    assert(
      job?.kind === 'produce' &&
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
    const file = await still(w, w.source(params.ref), Number(query.time || 0));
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
