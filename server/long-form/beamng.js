// Adapter for the existing local film.lua pilot and timed OBS capture.lua recorder.
// Only named presets are accepted by the public API. No shell, arbitrary cues or display commands.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { throwIfStopped } from '../operation.js';
import { setupFor } from '../../ui/long-form/model.js';
import { assert, atomic, read } from './store.js';

const runFile = promisify(execFile);
const models = {
  pickup: ['deserttruck_prerunner_A', 0.57],
  covet: ['DXi_A', 0.28],
  van: ['h35_ext_passenger_xt', 0.48],
  scintilla: ['gts', 0.32],
  pigeon: ['base', 0.28],
  citybus: ['base', 0.5],
  dumptruck: ['standard', 1.3],
  us_semi: ['t83s_rollback', 0.84],
};
const paints = { covet: [0.01, 0.97, 0.85], van: [1, 0.29, 0.015], us_semi: [0.99, 0.025, 0.025] };
const rigs = {
  chase: [
    [-8, -7, 2.9],
    [6, -14, 3.1],
  ],
  side: [
    [7, -13, 2.2],
    [-7, -15, 4],
  ],
  high: [
    [-7, 4, 14],
    [2, 6, 19],
  ],
  low: [
    [8, -5, 1.4],
    [-4, -9, 2.7],
  ],
  front: [
    [15, -10, 4.5],
    [11, -16, 5],
  ],
};
export function shot(chapter, pass = 0) {
  const { vehicle, obstacle, speed, angle, buses } = setupFor(chapter, pass);
  assert(
    obstacle !== 'bowling',
    'Use YouTube → Film & finish with the Windows capture profile for car bowling.',
  );
  const [cfg, h] = models[vehicle];
  const color =
    vehicle === 'pickup' && obstacle === 'seesaw' ? [0.61, 0.085, 1] : (paints[vehicle] ?? [0.02, 0.8, 0.08]);
  const entities = [{ model: vehicle, cfg, p: [-48, 0, h], color }];
  function prop(model, cfg, y, height, yaw = 0) {
    entities.push({ model, cfg, p: [y, 0, height], yaw });
  }
  if (obstacle === 'seesaw' || obstacle === 'camper') prop('large_tilt', undefined, 0, 0.045);
  if (obstacle === 'camper') prop('caravan', 'default', 19, 0.52, 90);
  if (obstacle === 'bus') {
    prop('metal_ramp', 'medium', -11, 0.035);
    // Keep the red, blue and gold line-up from Bridge/fleet.py.
    const colors = [
      [1, 0.042, 0.015],
      [0.025, 0.35, 1],
      [1, 0.675, 0.018],
    ];
    for (let i = 0; i < buses; i++) {
      prop('citybus', 'base', 3 + 5 * i, 0.47, 90);
      entities.at(-1).color = colors[i];
    }
  }
  if (obstacle === 'wall') prop('blockwall', 'wall', 0, 0.005);
  if (obstacle === 'duel') prop('pickup', 'd15_4wd_A', 48, 0.44, 180);
  if (obstacle === 'heavy') prop('dumptruck', 'standard', 10, 1.24, 180);
  const [a, c] = rigs[angle];
  const velocity = speed;
  return {
    entities,
    rig: {
      a,
      c,
      b: [1.5, 0, 1.05],
      d: [0, 0, 0.9],
      f: 48,
      len: 16,
      smooth: true,
      track: true,
      followZ: 0.75,
      go: 0.85,
      speed: velocity,
      rate: 1,
      rates: [
        [0.85 + 34 / velocity, 0.22],
        [12, 0.8],
      ],
      brake: 54,
      stop: 19,
    },
  };
}

const text = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '');
function files(w) {
  const { game, obs } = w.paths;
  const session = path.join(game, 'temp/clipseedpilot');
  return {
    session,
    cue: path.join(session, 'cue.json'),
    state: path.join(session, 'state.json'),
    status: path.join(obs, 'status'),
    request: path.join(obs, 'request'),
    pilot: path.join(game, 'mods/clipseed_pilot.zip'),
    film: path.join(game, 'mods/unpacked/clipseedunit/scripts/clipseedunit/film.lua'),
  };
}
export function install(w) {
  const f = files(w);
  assert(fs.existsSync(path.join(w.paths.game, 'mods')), 'BeamNG user folder is missing.');
  const entries = [
    [f.pilot, 'clipseed_pilot.zip'],
    [f.film, 'clipseedunit/scripts/clipseedunit/film.lua'],
  ];
  const copies = entries.map(([dest, rel]) => [dest, fs.readFileSync(path.join(w.bridge, 'automation', rel))]);
  for (const [dest, data] of copies) {
    assert(
      !fs.existsSync(dest) || fs.readFileSync(dest).equals(data),
      'A different pilot is installed. No files overwritten.',
    );
  }
  for (const [dest, data] of copies) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, data, { flag: 'wx' });
  }
  fs.mkdirSync(f.session, { recursive: true });
}
const response = (f) => {
  try {
    return read(f.state);
  } catch {
    return null;
  } // BeamNG writes the response in place.
};
async function cue(f, op, data = {}, timeout = 6000) {
  const id = randomUUID();
  atomic(f.cue, JSON.stringify({ ...data, op, id }));
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    await delay(80);
    const s = response(f);
    if (s?.ack !== id) continue;
    if (op !== 'check') assert(!s.state?.error, 'BeamNG • ' + s.state?.error);
    return s;
  }
  throw Error('BeamNG did not respond. Check the game and restart Freeroam before resuming.');
}

export function obsStatus(w) {
  return text(files(w).status) || 'offline';
}
export async function health(w) {
  const f = files(w);
  const installed = [f.pilot, f.film, f.session].every((p) => fs.existsSync(p));
  const obs = obsStatus(w);
  const checks = [];
  function check(name, ok, detail) {
    checks.push({ name, ok, detail });
  }
  const available = /^ready [1-9]\d*x[1-9]\d*$/.test(obs) && !fs.existsSync(f.request);
  check('OBS', available, fs.existsSync(f.request) ? 'Command pending. Check OBS.' : obs);
  check('Lua pilot', installed, installed ? 'Installed' : 'Setup required');
  let links = '';
  try {
    links = (await runFile('pw-link', ['-Il'], { timeout: 2500 })).stdout;
  } catch {}
  const audio = ['FL', 'FR'].every(
    (ch) => links.includes('FMOD Audio:output_' + ch) && links.includes('OBS:input_' + ch),
  );
  check('Audio ports', audio, audio ? 'Stereo ports found' : 'Check FMOD and OBS stereo routing');
  let live;
  if (installed)
    try {
      live = await cue(f, 'check', {}, 2500);
    } catch {}
  const ready = live?.level?.includes('/west_coast_usa/') && live.physics;
  check('Freeroam', !!ready, ready ? 'West Coast, USA' : 'Open West Coast, USA and unpause');
  const space = fs.statfsSync(fs.existsSync(w.recordings) ? w.recordings : w.output);
  const free = (space.bavail * space.bsize) / 2 ** 30;
  const drive = fs.existsSync(w.recordings) && free >= 3;
  check(
    'Recording drive',
    drive,
    fs.existsSync(w.recordings) ? free.toFixed(1) + ' GB free' : 'Recordings folder missing',
  );
  return { installed, checks, canRecord: available && drive, ready: checks.every((c) => c.ok) };
}

const mkvs = (w) => fs.readdirSync(w.recordings).filter((name) => /\.mkv$/i.test(name));
// Track abrupt speed loss and roll after launch. Ignore invalid replay telemetry,
// old frames and braking at the end of the strip. Use visual motion as fallback.
export function impact(trace) {
  let best = 0,
    moment;
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1],
      b = trace[i];
    const dt = b.t - a.t;
    if (
      !(
        dt > 0 &&
        dt < 0.65 &&
        a.vel > 5 &&
        a.vel < 100 &&
        b.vel >= 0 &&
        b.vel < 100 &&
        b.loc?.[0] > -20 &&
        b.loc[0] < 54
      )
    )
      continue;
    const roll = Number.isFinite(b.up) && Number.isFinite(a.up) ? Math.abs(b.up - a.up) * 15 : 0;
    const score = Math.max(0, a.vel - b.vel) + roll;
    if (score >= 3 && score > best) {
      best = score;
      moment = b.t;
    }
  }
  return moment;
}

// Earlier Bridge takes have a sibling JSON file from film.py. The rig ran
// before OBS started, so align the first recorded sample with the start of the take.
export function archivedImpact(source) {
  if (source.group !== 'take') return;
  const file = path.join(path.dirname(source.file), source.name + '.json');
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > 2 ** 20) return;
  try {
    const { trace } = read(file);
    if (!Array.isArray(trace) || !trace.length) return;
    const hit = impact(trace);
    if (Number.isFinite(hit)) return hit - trace[0].t;
  } catch {
    /* A missing or partial trace leaves visual detection in charge. */
  }
}

// Resolve only the filename witnessed during this job, even after a server restart.
export async function finishRecording(w, job) {
  assert(!obsStatus(w).startsWith('recording'), 'Wait for OBS to finish recording before resuming.');
  const output = path.join(w.recordings, job.recording);
  if (!fs.existsSync(output)) {
    delete job.recording;
    throw Error('The interrupted recording is missing. Check the recording drive and resume to retry.');
  }
  let previousSize = 0;
  for (let i = 0; i < 20; i++) {
    await delay(350);
    const size = fs.statSync(output).size;
    if (size && size === previousSize) break;
    assert(i < 19, 'OBS did not finish writing the recording.');
    previousSize = size;
  }
  w.scan();
  const ref = [...w.refs.values()].find((r) => r.file === output)?.ref;
  assert(ref, 'OBS output was not found in Recordings.');
  job.pending = ref;
  delete job.recording;
  w.save();
  return ref;
}

export async function record(ctx, chapter, pass, manual) {
  const { w, task, job, checkpoint } = ctx;
  const f = files(w);
  const initial = obsStatus(w);
  assert(/^ready [1-9]\d*x[1-9]\d*$/.test(initial), 'OBS is not ready. Select BeamNG and the Gameplay scene.');
  assert(fs.existsSync(w.recordings), 'Recording folder missing. Check the OBS output path.');
  const space = fs.statfsSync(w.recordings);
  assert(space.bavail * space.bsize >= 3 * 2 ** 30, 'Less than 3 GB free on the recording drive.');
  if (!manual) {
    const report = await health(w);
    assert(
      report.ready,
      report.checks
        .filter((c) => !c.ok)
        .map((c) => c.detail)
        .join(' • '),
    );
  }
  const size = initial.split(' ')[1];
  assert(!job.size || job.size === size, 'Game size changed. Restore the original size before a new shoot.');
  job.size = size;
  const created = [],
    trace = [];
  delete job.impact;
  const duration = manual ? job.seconds : 18;
  let started = false,
    loaded = false,
    filename,
    rig,
    rigStarted;
  try {
    if (!manual) {
      checkpoint('Staging ' + chapter.name);
      await cue(f, 'load');
      loaded = true;
      const preset = shot(chapter, pass);
      for (const spec of preset.entities) {
        throwIfStopped(task);
        const s = await cue(f, 'spawn', spec, 25000);
        assert(s.state?.id && s.state.id !== s.player, 'Vehicle spawn failed.');
        created.push(s.state.id);
        await cue(f, 'move', { v: s.state.id, p: spec.p, yaw: spec.yaw });
        if (created.length > 1 && ['dumptruck', 'citybus'].includes(spec.model))
          await cue(f, 'hold', { v: s.state.id });
      }
      rig = { ...preset.rig, v: created[0] };
      if (chapter.obstacle === 'duel') rig.extra = [[rig.go, created[1], -rig.speed, 0]];
      await cue(f, 'cam', { a: [-55, -8, 4], b: [-44, 0, 1], f: 48 });
      await delay(1500);
    }
    throwIfStopped(task);
    const before = new Set(mkvs(w));
    assert(
      obsStatus(w) === initial && !fs.existsSync(f.request),
      'OBS changed while staging. Check its scene and window size.',
    );
    checkpoint('Waiting for OBS to begin');
    atomic(f.request, 'take ' + duration + '\n');
    started = true;
    const start = Date.now();
    while (Date.now() - start < (duration + 15) * 1000) {
      throwIfStopped(task);
      await delay(200);
      const status = obsStatus(w);
      assert(status.endsWith(' ' + size), 'Capture source lost or resized. Check the graphics driver.');
      if (status.startsWith('recording ')) {
        if (!filename) {
          const added = mkvs(w).filter((n) => !before.has(n));
          assert(added.length <= 1, 'Several recordings started at once.');
          filename = added[0];
          if (filename) {
            job.recording = filename;
            checkpoint('Recording ' + filename);
            if (rig) {
              await cue(f, 'rig', rig);
              rigStarted = Date.now();
            }
          }
        }
        if (rig && filename) {
          const last = response(f);
          if (last?.state?.launched && last.state.t !== trace.at(-1)?.pilotTime)
            trace.push({ ...last.state, t: (Date.now() - start) / 1000, pilotTime: last.state.t });
          assert(!last?.state?.error, 'BeamNG • ' + last?.state?.error);
          if (Date.now() - rigStarted > 4000)
            assert(last?.state?.launched || !last, 'The vehicle did not launch. Check game physics.');
          assert(
            Date.now() - (fs.statSync(f.state, { throwIfNoEntry: false })?.mtimeMs || 0) < 5000,
            'BeamNG stopped responding. Reopen the game before resuming.',
          );
        }
      } else if (filename) {
        started = false;
        assert(status.startsWith('ready '), 'The capture source was lost.');
        job.impact = impact(trace);
        return await finishRecording(w, job);
      } else if (Date.now() - start > 10000) break;
    }
    throw Error('OBS timed out. Check the recording folder and encoder.');
  } finally {
    if (started) {
      atomic(f.request, 'stop\n');
      // A failed live health check invalidates the take. Keep the file for review.
      delete job.recording;
      w.scan();
    }
    if (loaded) {
      try {
        await cue(f, 'reset', {}, 1800);
        for (const v of created.reverse()) await cue(f, 'remove', { v }, 1800);
      } finally {
        await cue(f, 'finish', {}, 1800);
      }
    }
  }
}
