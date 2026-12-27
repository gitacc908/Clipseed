import { setTimeout as delay } from 'node:timers/promises';
import { assert } from '../store.js';
import { vehicles, round } from '../../../ui/long-form/model.js';
import { racks, pinClock, pinDistance } from '../../../ui/long-form/bowling.js';

// Spawn points differ from the physical centres. These offsets were measured
// on a level part of West Coast after letting each stock object settle.
const props = {
  drums: ['trafficbarrel', 'standard', 1.32, 0.38, 0.38, 0.06, 0],
  chairs: ['couch', 'armchair_floral', 1.98, -0.359, -0.431, 0.06, 180],
  fridges: ['fridge', 'standard', 1.58, -0.25, -0.336, 0.06, 180],
  oil: ['barrels', 'filled_oil', 1.44, 0.254, 0.148, 0.06, 0],
  toilets: ['porta_potty', 'default', 2.14, 0, 0, 0.28, 180],
  pianos: ['piano', 'standard', 1.86, 0.232, 0.723, 0.12, 0],
};

export function pinLayout(pins) {
  assert(Object.hasOwn(props, pins), 'Choose a bowling rack.');
  const [model, cfg, gap, dx, dy, height, yaw] = props[pins];
  const objects = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) {
      const x = row * gap * 0.92,
        y = (i - row / 2) * gap;
      objects.push({ key: 'pin' + (objects.length + 1), model, cfg, yaw, x, y, p: [x + dx, y + dy, height] });
    }
  }
  return objects;
}

export async function stagePins(pilot, run, cars) {
  const layout = pinLayout(run.rack);
  // Replace all ten. A fridge door or piano panel can be torn off.
  for (const key of Object.keys(pilot.props)) await pilot.remove(key);
  for (const o of layout) await pilot.stage(o.key, o.model, o.cfg, o.p, o.yaw);
  const [cfg, h, rgb] = run.model === 'citybus' ? ['base', 0.405, [0.05, 0.74, 0.06]] : cars[run.model];
  const aim = 0.12;
  await pilot.stage('car', run.model, cfg, [-97, aim, h], 0, rgb);
  await delay(750);
  const first = await pilot.actor('car');
  if (Math.abs(first.center[1] - aim) > 0.024) {
    await pilot.cue('move', {
      v: pilot.props.car,
      p: [-97, aim + first.pos[1] - first.center[1], h],
      yaw: 0,
    });
    await delay(830);
  }
  const check = await pilot.cue('info', { ids: [...layout.map((o) => pilot.props[o.key]), pilot.props.car] });
  const car = check[10];
  assert(
    car.model === run.model && car.dir[0] > 0.99 && Math.abs(car.center[1] - aim) < 0.11,
    'Check the approach to the pins.',
  );
  for (const [i, o] of layout.entries()) {
    const item = check[i];
    assert(
      item.model === o.model &&
        Math.hypot(item.center[0] - o.x, item.center[1] - o.y) < 0.09 &&
        item.up[2] > 0.985 &&
        Math.hypot(...item.vel) < 0.06,
      'Check the position of bowling pin ' + (i + 1) + '.',
    );
  }
  const d = run.spread;
  const lift = run.rack === 'toilets' ? 1.22 : 0.6;
  await pilot.cue('cam', { a: [-5 * d, 0.13, 5.8 * d + lift], b: [1.48 * d, 0, lift], fov: 32 });
  await delay(255);
}

export function bowlingRig(spec, pass, name, retry) {
  const { vehicle: model, angle, pins, speed } = spec;
  const index = Object.keys(props).indexOf(pins);
  assert(index >= 0, 'Choose a supported bowling rack.');
  const side = (index + pass) % 2 ? -1 : 1;
  const turn = (index + pass * 3) % 5;
  const bus = model === 'citybus';
  const first = bus
    ? ['longside', 'longfront', 'longrear'][index % 3]
    : { chase: 'chase', side: 'sprint', high: 'drone', low: 'tyre', front: 'lead' }[angle];
  const second = bus
    ? ['longrear', 'longside', 'longfront'][index % 3]
    : ['push', 'rim', 'roof', 'follow', 'nose'][turn];
  const hit = ['rail', 'pocket', 'pinfall', 'alley', 'rail', 'pocket'][(index * 5 + pass) % 6];
  const later = hit === 'pinfall' ? 'pocket' : hit === 'rail' ? 'spill' : 'pinfall';
  const rolling = model === 'scintilla' || retry;
  const kmh = Math.round(speed * 3.6);
  const slow = Math.max(0.085, Math.min(0.37, (0.155 * speed) / 22.22));
  const front = bus ? 4.5 : 0;
  return {
    name,
    model,
    rack: pins,
    spread: props[pins][2],
    buses: 0,
    kmh,
    go: rolling ? 1.6 : 0.43,
    ...(rolling ? { prime: retry ? 0.85 : 0.68 } : {}),
    length: 17.7,
    brake: 10,
    speed: rolling ? 0 : (kmh / 3.6) * 1.08,
    throttle: model === 'scintilla' ? 0.24 : 0.46,
    views: [
      [-150, first, side],
      [-66, second, side],
      [-38, bus ? 'longlane' : 'lane', side],
      [-10 - front, hit, side, 1.05],
    ],
    rates: [
      [-17 - front, 0.45],
      [-9 - front, slow],
    ],
    afterRates: [
      [1.14, slow * 1.72],
      [2.62, 0.68],
      [4.55, 0.94],
    ],
    afterPins: [
      [1.12, later, -side, 1.05],
      [3.04, bus ? 'longend' : ['float', 'air', 'sweep', 'side', 'poster'][turn], side, 1.12],
      [5.44, bus ? 'longrear' : ['finish', 'drone', 'float', 'side', 'chase'][turn], -side, 1.15],
      [8.12, bus ? 'longside' : 'above', side, 1.12],
    ],
    fade: 0.22,
  };
}

// Time is measured on screen, so slow motion does not shorten the viewer's
// opportunity to follow a late pin. Compare unrounded distances to the line.
export function pinScore(rows, contact) {
  assert(
    Array.isArray(rows) &&
      Number.isFinite(contact) &&
      rows[0]?.[0] <= contact &&
      rows.at(-1)?.[0] >= contact + pinClock,
    'Missing part of the bowling replay.',
  );
  const furthest = Array(10).fill(0);
  const times = Array(10).fill(null);
  let previous;
  for (const row of rows) {
    assert(
      Array.isArray(row) &&
        row.length === 11 &&
        row.every((n) => Number.isFinite(n) && n >= 0) &&
        (!previous || row[0] > previous[0]),
      'Invalid bowling measurements.',
    );
    if (previous && previous[0] >= contact + pinClock) break;
    if (row[0] < contact) {
      assert(Math.max(...row.slice(1)) < 0.2, 'A bowling pin moved before the vehicle arrived.');
      previous = row;
      continue;
    }
    assert(!previous || row[0] - previous[0] < 0.21, 'A gap in the bowling measurements needs a fresh take.');
    for (let i = 0; i < 10; i++) {
      const t = row[0] - contact;
      const v = row[i + 1];
      if (t <= pinClock) furthest[i] = Math.max(furthest[i], v);
      if (times[i] === null && v >= pinDistance && t <= pinClock) times[i] = round(t);
    }
    previous = row;
  }
  const points = times.filter((t) => t !== null).length;
  return { points, times, furthest: furthest.map((d) => Number(d.toFixed(5))) };
}

export function measuredBowl(run, entry, offset) {
  assert(Object.hasOwn(racks, run.rack), 'Unknown bowling rack.');
  const name = racks[run.rack];
  const car = vehicles[run.model];
  const contacts = Object.entries(run.hits || {}).filter(
    ([k, t]) => /^pin(?:10|[1-9])$/.test(k) && Number.isFinite(t),
  );
  const missed = !contacts.length;
  const at = missed
    ? run.trace.reduce((a, b) => (Math.abs(a[2]) < Math.abs(b[2]) ? a : b))[0]
    : Math.min(...contacts.map(([, t]) => t));
  const score = missed
    ? { points: 0, times: Array(10).fill(null), furthest: [] }
    : pinScore(run.pinTrace, at);
  const { points } = score;
  const result = missed ? 'MISSED RACK' : points === 10 ? 'STRIKE' : points + ' / 10';
  const comment = points === 10 ? 'All ten. That’s a strike.' : points + ' for the ' + car + '.';
  const inverted = run.trace.some((r) => r[8] < -0.45);
  const upright = run.trace.at(-1)[8] > 0.8;
  const movement = inverted
    ? ' · went upside down' + (upright ? ' and finished upright' : '')
    : !upright
      ? ' · did not finish upright'
      : '';
  const label = car + ' · ' + entry + ' km/h · ' + name + ' · ' + result + movement;
  return {
    car,
    entry,
    buses: 0,
    at: round(at + offset),
    show: round(at + offset + pinClock),
    result,
    comment,
    intro: car + ' against ten ' + name.toLowerCase() + '.',
    label,
    offset,
    bowling: { pins: run.rack, name, ...score, direct: contacts.length, inverted, upright },
    cuts: (run.cuts || []).map((k) => k.time).filter((t) => Number.isFinite(t) && t > 0),
  };
}
