import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { throwIfStopped } from '../../operation.js';
import { assert, read, atomic } from '../store.js';
import { issue, writeJSON } from '../youtube/io.js';
import { stagePins } from './bowling.js';
import { profiles, control } from './profiles.js';
import { cars, measured, rig, validateSetup, approachIssue } from './runs.js';

const busColors = [
  [1, 0.023, 0.013],
  [0.023, 0.18, 1],
  [0.99, 0.609, 0.006],
];
const status = (setup) => {
  try {
    return fs.readFileSync(path.join(setup.control, 'status'), 'utf8').trim();
  } catch {
    return '';
  }
};
function state(setup, file = 'state.json') {
  try {
    return read(path.join(setup.tmp, file)) || {};
  } catch {
    return {};
  } // BeamNG overwrites the live state once a frame.
}
async function waitFor(task, ms, what, test, step = 80) {
  const limit = Date.now() + ms;
  do {
    throwIfStopped(task);
    const value = test();
    if (value) return value;
    await delay(step);
  } while (Date.now() < limit);
  throw Error('Timed out waiting for ' + what + '. Check the dedicated filming profile.');
}

class Pilot {
  constructor(ctx) {
    this.ctx = ctx;
    this.setup = profiles(ctx.w);
    this.props = {};
    this.owners = {};
  }
  async cue(op, options = {}, ms = 25000) {
    const id = randomUUID();
    const { task } = this.ctx;
    throwIfStopped(task);
    atomic(path.join(this.setup.tmp, 'cue.json'), JSON.stringify({ op, id, ...options }));
    return waitFor(
      task,
      ms,
      'BeamNG to ' + op,
      () => {
        const r = state(this.setup);
        if (r.ack !== id) return;
        if (r.done?.error) throw Error('BeamNG · ' + r.done.error);
        return r.done || true;
      },
      36,
    );
  }
  async recover() {
    const { job, w } = this.ctx;
    const s = this.setup;
    if (job.windowsOwners) {
      // Interrupted between launch and cleanup. Only the recorded process identities can be closed.
      if (status(s).startsWith('recording'))
        throw Error('Wait for the previous timed take to finish before resuming.');
      await control(s, 'close', job.windowsOwners);
      delete job.windowsOwners;
      w.save();
    }
  }
  async open() {
    const { job, task, checkpoint } = this.ctx;
    const s = this.setup;
    const check = await control(s, 'check');
    assert(!check.busy, 'Close any existing BeamNG or OBS instance before starting a dedicated shoot.');
    assert(check.steam, 'Open Steam on the Windows desktop first.');
    assert(
      !fs.existsSync(path.join(s.control, 'request')),
      'Clear the pending portable OBS request before filming.',
    );
    throwIfStopped(task);
    fs.mkdirSync(s.tmp, { recursive: true });
    const started = Date.now();
    checkpoint('Starting BeamNG on Windows • West Coast');
    this.owners.game = await control(s, 'game');
    job.windowsOwners = this.owners;
    checkpoint('Loading the West Coast drag strip');
    await waitFor(
      task,
      155000,
      'West Coast Freeroam',
      () => {
        assert(!this.owners.game.exited, 'The dedicated game exited during startup.');
        const mtime = fs.statSync(path.join(s.tmp, 'state.json'), { throwIfNoEntry: false })?.mtimeMs;
        const r = state(s);
        return (
          mtime >= started - 250 && r.level?.includes('/west_coast_usa/') && r.player > 0 && r.frames > 20
        );
      },
      390,
    );
    const director = await this.cue('reload');
    if (job.snapshot.chapters.some((c) => c.obstacle === 'bowling'))
      assert(director.director >= 3, 'Update the dedicated Windows film director for car bowling.');
    const checks = await this.cue('prepare');
    assert(
      checks.camera && checks.ui !== true && checks.vol === 0,
      'Check free camera, music and interface visibility.',
    );
    await this.cue('sun', { hour: 0.109 });
    checkpoint('Starting portable OBS • Gameplay');
    this.owners.obs = await control(s, 'obs');
    checkpoint('Waiting for the 1080p game window');
    await waitFor(
      task,
      60000,
      'portable OBS',
      () => {
        assert(!this.owners.obs.exited, 'Portable OBS exited during startup.');
        const mtime = fs.statSync(path.join(s.control, 'status'), { throwIfNoEntry: false })?.mtimeMs;
        return mtime >= started - 250 && status(s) === 'ready 1920x1080';
      },
      250,
    );
  }
  async remove(key) {
    if (!this.props[key]) return;
    await this.cue('remove', { v: this.props[key] });
    delete this.props[key];
  }
  async stage(key, model, cfg, p, yaw = 0, color) {
    if (!this.props[key]) {
      const found = await this.cue('spawn', { model, cfg, p, yaw, color }, 55000);
      assert(found.id > 0, 'Could not place ' + key + '.');
      this.props[key] = found.id;
    }
    await this.cue('move', { v: this.props[key], p, yaw });
  }
  async actor(key) {
    const [car] = await this.cue('info', { ids: [this.props[key]] });
    return car;
  }
  async scene(run) {
    if (run.rack) return stagePins(this, run, cars);
    for (const key of Object.keys(this.props)) if (key.startsWith('pin')) await this.remove(key);
    const { buses, model } = run;
    await this.remove('car');
    if (buses) await this.stage('ramp', 'metal_ramp', 'large', [0, 1.695, 0.04]);
    else await this.remove('ramp');
    for (let i = 0; i < 3; i++) {
      const key = 'bus' + (i + 1);
      if (i >= buses) {
        await this.remove(key);
        continue;
      }
      await this.stage(key, 'citybus', 'base', [10.45 + 7 * i, 4.77, 0.405], 90, busColors[i]);
    }
    await delay(280);
    for (let i = 1; i <= buses; i++) await this.cue('hold', { v: this.props['bus' + i] });
    for (const j of [0, -1, 1, -2, 2, -3, 3]) {
      await this.stage(j ? 'panel' + j : 'wall', 'blockwall', 'wall', [
        buses ? 65 : 0,
        0.18 + 2.398 * j,
        0.205,
      ]);
    }
    const [cfg, height, color] = cars[model];
    await this.stage('car', model, cfg, [-97, 0, height], 0, color);
    await delay(820);
    let car = await this.actor('car');
    if (Math.abs(car.center[1]) > 0.035) {
      await this.cue('move', { v: this.props.car, p: [-97, car.pos[1] - car.center[1], height], yaw: 0 });
      await delay(850);
    }
    const keys = Object.keys(this.props);
    const all = await this.cue('info', { ids: Object.values(this.props) });
    const ready = Object.fromEntries(keys.map((k, i) => [k, all[i]]));
    car = ready.car;
    assert(car.dir[0] > 0.99 && Math.abs(car.center[1]) < 0.15, 'The vehicle is out of position.');
    for (const [key, info] of Object.entries(ready)) {
      if (key.startsWith('bus')) {
        const x = 11 + (Number(key.at(-1)) - 1) * 7;
        assert(
          Math.abs(info.center[1]) < 0.5 && Math.abs(info.center[0] - x) < 0.2,
          'Check the position of ' + key + '.',
        );
      }
      if (key === 'wall' || key.startsWith('panel'))
        assert(
          Math.abs(info.center[0] - (buses ? 64.91 : -0.09)) < 0.24 && Math.abs(info.center[2] - 1.18) < 0.09,
          'Check the position of the block wall.',
        );
      if (key === 'ramp') assert(Math.abs(info.center[0] + 5.79) < 0.1, 'Check the ramp position.');
    }
    await this.cue('cam', { a: [-105, 6, 3], b: [-95, 0, 1], fov: 40 });
  }
  async record(ctx, c, pass) {
    const { w, job, task, checkpoint, dir } = ctx;
    if (!this.owners.game) await this.open();
    const s = this.setup;
    const spec = rig(c, pass, randomUUID(), job.launchRetry);
    checkpoint('Setting up ' + c.name + ' • pass ' + (pass + 1));
    await this.scene(spec);
    throwIfStopped(task);
    const list = () =>
      fs
        .readdirSync(s.recordings, { withFileTypes: true })
        .filter((f) => f.isFile() && /\.mkv$/i.test(f.name))
        .map((f) => f.name);
    const old = new Set(list());
    const request = path.join(s.control, 'request');
    assert(
      status(s) === 'ready 1920x1080' && !fs.existsSync(request),
      'Check the Gameplay source and OBS recording status.',
    );
    checkpoint('Filming ' + c.name + ' • ' + spec.kmh + ' km/h target');
    atomic(request, 'take 20\n');
    this.requested = true;
    const source = await waitFor(
      task,
      13000,
      'OBS to start recording',
      () => {
        if (!status(s).startsWith('recording ')) return;
        const current = list().filter((f) => !old.has(f));
        assert(current.length < 2, 'More than one OBS recording appeared. Check which is the gameplay take.');
        return current[0];
      },
      35,
    );
    const start = Date.now();
    await delay(spec.rack ? 1360 : 325);
    const cast = Object.fromEntries(Object.entries(this.props).map(([key, id]) => [id, key]));
    await this.cue('run', { ...spec, v: this.props.car, cast });
    const offset = (Date.now() - start) / 1000;
    await waitFor(
      task,
      30000,
      'the filmed run to finish',
      () => {
        const r = state(s);
        if (r.done?.error) throw Error('BeamNG · ' + r.done.error);
        return r.show?.name === spec.name && r.show?.done;
      },
      100,
    );
    const run = await waitFor(task, 5000, 'the telemetry file', () => {
      const data = state(s, 'last.json');
      return data.name === spec.name ? data : null;
    });
    await waitFor(task, 12000, 'OBS to save the take', () => status(s) === 'ready 1920x1080');
    this.requested = false;
    await delay(550);
    const take = 'BeamNG-' + job.id.slice(0, 8) + '-' + spec.name;
    const out = path.join(w.recordings, take + '.mkv');
    fs.mkdirSync(w.recordings, { recursive: true });
    const raw = path.join(s.recordings, source);
    const size = fs.statSync(raw).size;
    try {
      await fs.promises.copyFile(raw, out + '.part', fs.constants.COPYFILE_EXCL);
      assert(
        fs.statSync(out + '.part').size === size && size === fs.statSync(raw).size,
        'The OBS recording is still being written.',
      );
      fs.renameSync(out + '.part', out);
    } finally {
      fs.rmSync(out + '.part', { force: true });
    }
    w.scan();
    const ref = [...w.refs.values()].find((i) => i.file === out)?.ref;
    assert(ref, 'The new recording could not be added to Footage.');
    const flight = measured(run, offset);
    flight.setupIssue = approachIssue(run, flight);
    fs.mkdirSync(path.join(dir, 'takes'), { recursive: true });
    writeJSON(path.join(dir, 'takes', ref + '.json'), { ...run, offset, source });
    job.pending = ref;
    job.flight = flight;
    job.impact = flight.at;
    checkpoint('Recorded ' + flight.car + ' • ' + flight.result);
  }
  async close() {
    const { job, w } = this.ctx;
    if (!this.owners.game) return;
    const s = this.setup;
    if (this.requested) {
      atomic(path.join(s.control, 'request'), 'stop\n');
      await waitFor(
        {},
        28000,
        'portable OBS to stop',
        () => !fs.existsSync(path.join(s.control, 'request')) && !status(s).startsWith('recording '),
      );
    }
    assert(
      !status(s).startsWith('recording '),
      'An OBS take is still being recorded. Close the filming windows when it finishes.',
    );
    await control(s, 'close', this.owners);
    delete job.windowsOwners;
    w.save();
  }
}

export async function shootWindows(ctx, capture) {
  validateSetup(ctx.job.snapshot);
  const pilot = new Pilot(ctx);
  ctx.windows = pilot;
  try {
    // Also handle a crash after the final take, when no new game needs to start.
    await pilot.recover();
    await capture(ctx);
  } finally {
    try {
      await pilot.close();
    } catch (err) {
      issue(ctx, 'Close the dedicated filming windows. ' + err.message);
    }
    delete ctx.windows;
  }
}
