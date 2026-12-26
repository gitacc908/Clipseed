import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';
import { Workspace, draft } from '../server/long-form/store.js';
import { Runner, longFormBusy } from '../server/long-form/jobs.js';
import {
  newProject,
  defaults,
  total,
  highlight,
  youtube,
  reviewEdit,
  shootList,
  setupFor,
  audible,
} from '../ui/long-form/model.js';
import { shot, install, record, impact } from '../server/long-form/beamng.js';
import { inspect, mixedCut } from '../server/long-form/media.js';
import { longFormRoutes } from '../server/routes/long-form.js';

const media = !!process.env.CLIPSEED_MEDIA_TEST;
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-long-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const paths = Object.fromEntries(['home', 'beam', 'game', 'obs'].map((k) => [k, path.join(root, k)]));
  for (const dir of [
    paths.obs,
    path.join(paths.beam, 'Recordings'),
    path.join(paths.beam, 'Bridge/takes'),
    path.join(paths.game, 'mods'),
  ])
    fs.mkdirSync(dir, { recursive: true });
  return paths;
}
const plan = () => newProject('Pickup vs three buses', defaults);
test('Concept planning, camera variations and replay handles use the episode timeline', () => {
  const p = plan();
  assert.equal(p.target, 540);
  assert.equal(p.chapters.length, 6);
  assert.equal(p.chapters[0].vehicle, 'pickup');
  assert.equal(p.chapters[0].obstacle, 'bus');
  const first = shot(p.chapters[0]),
    last = shot(p.chapters[5], 2);
  assert.deepEqual(
    p.chapters.map((c) => c.buses),
    [1, 1, 2, 2, 3, 3],
  );
  assert.equal(shot(p.chapters[0], 2).entities.length, 3);
  assert.equal(shot({ ...p.chapters[0], buses: undefined }, 2).entities.length, 5);
  assert.equal(setupFor(p.chapters[5]).speed, 37);
  assert.equal(setupFor(p.chapters[5]).angle, p.chapters[5].angle);
  assert.deepEqual(
    newProject('Pickup clears two buses', defaults).chapters.map((c) => c.buses),
    [1, 1, 1, 2, 2, 2],
  );
  assert.throws(() => draft({ ...p, chapters: [{ ...p.chapters[0], buses: 2.5 }] }), /buses/);
  assert.notDeepEqual(first.rig.a, last.rig.a);
  assert.equal(last.entities.filter((v) => v.model === 'citybus').length, 3);
  p.chapters[0].clips = highlight('take', { duration: 20, moment: 8 }, 14, true);
  p.chapters[1].clips = highlight('next', { duration: 20, moment: 19.9 }, 14, false);
  assert.equal(total(p.chapters), 36);
  assert.match(youtube(p), /00:22 Bus jump/);
  assert.deepEqual(draft(p), p);
  p.chapters[0].vehicle = '__proto__';
  assert.throws(() => draft(p), /Unknown/);
});

test('Full shoots account for long chapters, avoid tiny tails and skip covered edits', () => {
  const p = plan();
  const planned = shootList(p);
  assert.equal(
    planned.reduce((n, t) => n + t.seconds + (t.replay ? 8 : 0), 0),
    540,
  );
  assert.ok(planned.every((t) => t.seconds >= 6 && t.seconds <= 14));
  for (const [i, c] of p.chapters.entries()) c.clips = [{ ref: 'a', start: 0, end: i ? 80 : 140, speed: 1 }];
  assert.deepEqual(shootList(p), []);
  p.chapters[0].clips[0].end = 103.4;
  assert.deepEqual(shootList(p), []);
  p.chapters[0].clips[0].end = 140;
  p.chapters[1].clips = [];
  const missing = shootList(p);
  assert.ok(missing.every((t) => t.index !== 0));
  assert.ok(missing.some((t) => t.index === 1));
  assert.ok(Math.abs(missing.reduce((n, t) => n + t.seconds + (t.replay ? 8 : 0), 0) - 80) < 0.02);
});
test('Impact selection ignores camera pans, impossible speeds and end-of-run braking', () => {
  const frame = (t, vel, x) => ({ t, vel, loc: [x, 0, 0], up: 1 });
  assert.equal(impact([frame(2, 30, -8), frame(2.2, 12, 0), frame(2.4, 12, 3)]), 2.2);
  assert.equal(impact([frame(0, 9600, -10), frame(0.2, 45, 0), frame(0.4, 0, 60)]), undefined);
});
test('Review points to exact cuts with missing media, invalid timing or unusable audio', () => {
  const p = plan();
  const clip = { ref: 'video', start: 1, end: 3, speed: 0.5, offset: 0 };
  p.chapters = [{ ...p.chapters[0], clips: [clip] }];
  const sources = [
    { ref: 'video', report: { peak: null, duration: 5, frozen: true } },
    { ref: 'audio', report: { peak: -8, duration: 4 } },
  ];
  const check = () => reviewEdit(p, sources).find((x) => !x.warning);
  assert.equal(audible(sources[0].report), false);
  assert.equal(check().cut, 0);
  assert.match(check().message, /Silent/);
  Object.assign(clip, { audioRef: 'audio', audioStart: 2.4 });
  assert.match(check().message, /ends too early/);
  Object.assign(clip, { audioStart: 2, offset: -4000 });
  assert.match(check().message, /offset/);
  clip.offset = 350;
  assert.equal(check(), undefined);
  assert.equal(reviewEdit(p, sources)[0].warning, true);
  clip.end = 6;
  assert.match(check().message, /Out point/);
  sources.pop();
  assert.match(check().message, /missing sound/);
});
test('Existing Bridge imports regain the sound credit and tags without replacing custom edits', async (t) => {
  const paths = fixture(t);
  const dir = path.join(paths.beam, 'Bridge');
  fs.writeFileSync(path.join(dir, 'BeamNG-Six-Crash-Challenges.mp4'), 'placeholder');
  fs.writeFileSync(
    path.join(dir, 'Episode-YouTube.txt'),
    'Title\r\n\r\nFirst\r\n\r\nSound credit\r\n\r\n00:00 The jump\r\n\r\n#BeamNG',
  );
  const w = new Workspace(paths);
  const p = w.add({ ...plan(), description: 'First', tags: '00:00 The jump' }, 'bridge');
  w.state.renders.push({ ref: 'bridge', imported: true, snapshot: draft(p) });
  w.update('bridge', { ...p, description: 'Custom description' });
  await w.importBridge();
  await w.importBridge();
  assert.equal(p.version, 3);
  assert.equal(p.description, 'Custom description');
  assert.equal(p.tags, '#BeamNG');
  assert.equal(w.state.renders[0].snapshot.description, 'First\n\nSound credit');
  assert.equal(w.state.renders[0].snapshot.tags, '#BeamNG');
});

test('Long-form storage deduplicates hard links, rejects stale writes and recovers interrupted jobs', (t) => {
  const paths = fixture(t);
  const take = path.join(paths.beam, 'Bridge/takes/air.mkv');
  fs.writeFileSync(take, 'untouched');
  fs.linkSync(take, path.join(paths.beam, 'Recordings/OBS.mkv'));
  const w = new Workspace(paths);
  assert.equal(w.library().length, 1);
  assert.throws(() => w.source('../../studio-private.json'), /offline/);
  const p = w.add(plan()),
    stale = structuredClone(p);
  w.update(p.id, { ...p, concept: 'edited' });
  assert.throws(() => w.update(p.id, stale), /changed/);
  w.state.jobs.push({ id: 'interrupted', status: 'running', snapshot: plan() });
  w.save();
  const reopened = new Workspace(paths);
  assert.equal(reopened.project(p.id).concept, 'edited');
  assert.equal(reopened.state.jobs[0].status, 'paused');
  assert.equal(fs.readFileSync(take, 'utf8'), 'untouched');
  assert.equal(new Workspace(fixture(t)).state.projects.length, 0);
});

test('Disconnected OBS fails honestly. Pilot setup never overwrites a different mod.', async (t) => {
  const w = new Workspace(fixture(t)),
    p = w.add(plan()),
    runner = new Runner(w);
  runner.start({ project: p.id, kind: 'shoot' });
  assert.throws(() => runner.start({ project: p.id, kind: 'shoot' }), /already/);
  await runner.finished;
  assert.equal(w.state.jobs[0].status, 'failed');
  assert.match(w.state.jobs[0].message, /OBS/);
  assert.equal(longFormBusy(), 0);
  const source = path.join(w.bridge, 'automation/clipseedunit/scripts/clipseedunit');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'film.lua'), 'test');
  fs.writeFileSync(path.join(w.bridge, 'automation/clipseed_pilot.zip'), 'fixture');
  const dest = path.join(w.paths.game, 'mods/clipseed_pilot.zip');
  fs.writeFileSync(dest, 'existing');
  assert.throws(() => install(w), /different/);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'existing');
});

test('Local HTTP endpoints isolate templates, settings, drafts and protected source paths', async (t) => {
  const app = express();
  app.use(express.json(), longFormRoutes(fixture(t)));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const post = (route, body) =>
    fetch(url + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const p = await (await post('/projects', { concept: 'A van on a bridge' })).json();
  assert.equal(p.chapters[0].obstacle, 'seesaw');
  await post('/templates', { project: p.id, name: 'Van' });
  await post('/settings', { ...defaults, fps: 30 });
  const state = await (await fetch(url + '/state')).json();
  const bridge = await (
    await post('/projects', { template: 'bridge-plan', concept: 'Return to the bridge' })
  ).json();
  assert.deepEqual(
    bridge.chapters.map((c) => c.vehicle),
    ['covet', 'van', 'pickup', 'us_semi', 'us_semi'],
  );
  assert.equal(state.settings.fps, 30);
  assert.equal(state.projects[0].fps, 60);
  const copy = await (await post('/projects', { template: state.templates[0].id, concept: 'Second run' })).json();
  assert.deepEqual(p.chapters, copy.chapters);
  assert.notEqual(p.id, copy.id);
  assert.equal((await fetch(url + '/state', { headers: { Origin: 'https://example.org' } })).status, 403);
  assert.equal((await fetch(url + '/media/private')).status, 404);
  assert.equal((await post('/jobs', { project: p.id, kind: 'export' })).status, 400);
});

test(
  'BeamNG media import, quality checks, pause, restart and synced export',
  { skip: !media, timeout: 120000 },
  async (t) => {
    const paths = fixture(t);
    const dir = path.join(paths.beam, 'Bridge');
    const take = path.join(dir, 'takes/hatch.mkv'),
      bad = path.join(dir, 'takes/freeze.mkv');
    const source = path.join(process.env.CLIPSEED_MEDIA_TEST, 'Bridge/takes/h1.mkv');
    const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', source, ...args]);
    ff('-t', '4', '-c', 'copy', take);
    ff(
      '-t',
      '3',
      '-vf',
      'tpad=start_mode=clone:start_duration=3,scale=320:-2',
      '-af',
      'volume=0',
      '-c:v',
      'libx264',
      bad,
    );
    const issues = (await inspect(bad)).issues;
    assert.ok(issues.some((s) => s.includes('Frozen')));
    assert.ok(issues.some((s) => s.includes('Silent')));
    const master = path.join(dir, 'BeamNG-Six-Crash-Challenges.mp4');
    ff('-t', '4', '-c', 'copy', master);
    const w = new Workspace(paths);
    await w.importBridge();
    await w.importBridge();
    assert.equal(w.state.renders.length, 1);
    const original = fs.statSync(master);
    const p = w.add(plan());
    p.chapters = p.chapters.slice(0, 2);
    const ref = w.library().find((r) => r.name === 'hatch').ref;
    const silent = w.library().find((r) => r.name === 'freeze').ref;
    const runner = new Runner(w);
    runner.start({ project: p.id, kind: 'edit', refs: [ref, silent] });
    await runner.finished;
    assert.equal(w.state.jobs[0].status, 'done', w.state.jobs[0].message);
    assert.equal(p.chapters[0].clips.length, 2);
    Object.assign(p.chapters[0].clips[0], { start: 2, end: 3 });
    p.chapters[0].clips.pop();
    p.chapters[1].clips = [
      { ref: silent, start: 0, end: 0.6, speed: 0.5, audioRef: ref, audioStart: 2.5, offset: 35 },
    ];
    const mix = await mixedCut(w, p.chapters[1].clips[0], p.fps);
    const preview = await inspect(mix);
    assert.equal(preview.width, 960);
    assert.ok(preview.peak > -55);
    assert.ok(Math.abs(preview.duration - 1.2) < 0.05);
    const missing = { ...p.chapters[1].clips[0] };
    delete missing.audioRef;
    p.chapters[1].clips.push(missing);
    assert.throws(() => runner.start({ project: p.id, kind: 'export' }), /Silent/);
    p.chapters[1].clips.pop();
    const id = runner.start({ project: p.id, kind: 'export' });
    const part = path.join(w.output, id, 'parts/0.mov');
    while (!fs.existsSync(part) && runner.active) await delay(30);
    assert.ok(fs.existsSync(part), w.state.jobs[0].message);
    runner.pause(id);
    await runner.finished;
    assert.equal(w.state.jobs[0].status, 'paused');
    const again = new Workspace(paths),
      resume = new Runner(again);
    resume.resume(id);
    await resume.finished;
    assert.equal(again.state.jobs[0].status, 'done', again.state.jobs[0].message);
    assert.equal(again.state.renders.length, 2);
    const result = again.source(id).file;
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_chapters', '-of', 'json', result]));
    assert.equal(info.chapters.length, 2);
    assert.equal(Number(info.chapters[1].start_time), 1);
    assert.ok(again.report(id).peak > -55);
    assert.ok(fs.statSync(again.thumbnail(id)).size);
    assert.equal(fs.statSync(master).mtimeMs, original.mtimeMs);
  },
);

test(
  'The OBS test detects silence, then recovers a completed file after restart without re-recording',
  { skip: !media, timeout: 30000 },
  async (t) => {
    const paths = fixture(t),
      w = new Workspace(paths),
      p = w.add(plan()),
      runner = new Runner(w);
    const status = path.join(paths.obs, 'status'),
      command = path.join(paths.obs, 'request');
    const take = path.join(process.env.CLIPSEED_MEDIA_TEST, 'Bridge/takes/h1.mkv');
    const bad = path.join(paths.home, 'bad.mkv'),
      good = path.join(paths.home, 'good.mkv');
    for (const file of [good, bad])
      execFileSync('ffmpeg', [
        '-v',
        'error',
        '-i',
        take,
        '-t',
        '5',
        '-c:v',
        'copy',
        ...(file === bad ? ['-af', 'volume=0'] : ['-c:a', 'copy']),
        file,
      ]);
    fs.writeFileSync(status, 'ready 1920x1080');
    const id = runner.start({ project: p.id, kind: 'test' });
    assert.equal(fs.readFileSync(command, 'utf8').trim(), 'take 5');
    fs.unlinkSync(command);
    fs.copyFileSync(bad, path.join(w.recordings, 'silent.mkv'));
    fs.writeFileSync(status, 'recording 1920x1080');
    await delay(550);
    fs.writeFileSync(status, 'ready 1920x1080');
    await runner.finished;
    const job = w.state.jobs[0];
    assert.equal(job.status, 'failed');
    assert.match(job.message, /Silent audio/);
    assert.ok(w.source(job.rejected));
    assert.equal(total(p.chapters), 0);
    // Simulate a server exit after OBS created the retry but before media inspection.
    fs.copyFileSync(good, path.join(w.recordings, 'retry.mkv'));
    Object.assign(job, { recording: 'retry.mkv', status: 'running' });
    w.state.jobs.unshift({ id: 'newer', status: 'done' });
    w.save();
    const reopened = new Workspace(paths),
      again = new Runner(reopened);
    again.resume(id);
    await again.finished;
    const resumed = reopened.state.jobs[0];
    assert.equal(resumed.id, id);
    assert.equal(resumed.status, 'done', resumed.message);
    assert.match(resumed.message, /verified/);
    assert.equal(reopened.source(resumed.result).name, 'retry');
    assert.equal(fs.existsSync(command), false);
    assert.equal(total(reopened.project(p.id).chapters), 0);
  },
);

test(
  'Local protocol stages a run, waits for OBS to finish, cleans up its own vehicles and never resizes',
  {
    skip: process.platform !== 'linux',
    timeout: 20000,
  },
  async (t) => {
    const paths = fixture(t),
      w = new Workspace(paths);
    const session = path.join(paths.game, 'temp/clipseedpilot');
    const mod = path.join(paths.game, 'mods/unpacked/clipseedunit/scripts/clipseedunit');
    for (const dir of [mod, session]) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(paths.game, 'mods/clipseed_pilot.zip'), 'test');
    fs.writeFileSync(path.join(mod, 'film.lua'), 'test');
    const previous = process.env.PATH;
    process.env.PATH = paths.home + ':' + previous;
    t.after(() => {
      process.env.PATH = previous;
    });
    fs.writeFileSync(
      path.join(paths.home, 'pw-link'),
      '#!/bin/sh\necho "OBS:input_FL OBS:input_FR FMOD Audio:output_FL FMOD Audio:output_FR"\n',
      { mode: 0o700 },
    );
    const status = path.join(paths.obs, 'status'),
      request = path.join(paths.obs, 'request');
    const cue = path.join(session, 'cue.json'),
      state = path.join(session, 'state.json');
    fs.writeFileSync(status, 'ready 1920x1080');
    let last,
      next = 100,
      action,
      finish;
    const commands = [];
    const timer = setInterval(() => {
      if (fs.existsSync(cue)) {
        const cmd = JSON.parse(fs.readFileSync(cue));
        if (last !== cmd.id) {
          commands.push(cmd);
          last = cmd.id;
          fs.writeFileSync(
            state,
            JSON.stringify({
              level: '/levels/west_coast_usa/main.level.json',
              physics: true,
              player: 1,
              ack: last,
              state: { id: cmd.op === 'spawn' ? ++next : undefined },
            }),
          );
        }
      }
      if (fs.existsSync(request)) {
        action = fs.readFileSync(request, 'utf8').trim();
        fs.unlinkSync(request);
        fs.writeFileSync(status, 'recording 1920x1080');
        fs.writeFileSync(path.join(w.recordings, 'run.mkv'), 'fixture');
        finish = Date.now() + 700;
      }
      if (finish && Date.now() >= finish) {
        fs.writeFileSync(status, 'ready 1920x1080');
        finish = null;
      }
    }, 20);
    t.after(() => clearInterval(timer));
    const job = {};
    const ref = await record(
      {
        w,
        task: {},
        job,
        checkpoint() {
          w.save();
        },
      },
      plan().chapters[5],
      2,
      false,
    );
    assert.equal(job.pending, ref);
    assert.equal(job.recording, undefined);
    assert.equal(action, 'take 18');
    assert.equal(w.source(ref).name, 'run');
    assert.deepEqual(
      commands.filter((c) => c.op === 'remove').map((c) => c.v),
      [105, 104, 103, 102, 101],
    );
    assert.equal(commands.find((c) => c.op === 'rig').v, 101);
    assert.equal(commands.at(-1).op, 'finish');
    assert.ok(!commands.some((c) => ['placement', 'screen'].includes(c.op)));
  },
);
