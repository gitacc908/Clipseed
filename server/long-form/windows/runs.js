import { bowlingRig, measuredBowl } from './bowling.js';
import { bowlers, racks } from '../../../ui/long-form/bowling.js';
import { assert } from '../store.js';
import { vehicles, setupFor, round } from '../../../ui/long-form/model.js';

export const cars = {
  covet: ['DXi_A', 0.29, [0.01, 0.87, 0.84]],
  scintilla: ['gts', 0.33, [0.99, 0.035, 0.006]],
  pickup: ['deserttruck_prerunner_A', 0.61, [0.5, 0.042, 0.98]],
  van: ['h35_ext_passenger_xt', 0.5, [1, 0.235, 0.006]],
  pigeon: ['base', 0.29, [1, 0.835, 0.01]],
};
export function validateSetup(p) {
  for (const c of p.chapters) {
    if (c.obstacle === 'bowling') {
      assert(
        bowlers.includes(c.vehicle) && Object.hasOwn(racks, c.pins || 'drums'),
        'Choose a supported vehicle and bowling rack for ' + c.name + '.',
      );
      continue;
    }
    assert(
      ['bus', 'wall'].includes(c.obstacle) && Object.hasOwn(cars, c.vehicle),
      'Windows filming supports bus jumps and block walls with the Covet, pickup, van, Scintilla or Pigeon. Change ' +
        c.name +
        ' in Plan.',
    );
  }
}
const openers = { chase: 'chase', side: 'follow', high: 'drone', low: 'tyre', front: 'lead' };
export function rig(c, pass, name, retryLaunch = false) {
  const setup = setupFor(c, pass);
  if (setup.obstacle === 'bowling') return bowlingRig(setup, pass, name, retryLaunch);
  const { obstacle, vehicle, angle, buses } = setup;
  // Six increasing passes cover a default 90-second chapter. Longer chapters
  // revisit the gaps with different cameras, within the editor's 10–50 m/s range.
  const step = pass % 11;
  const speed = c.speed + (c.speed > 40 ? -1 : 1) * (step < 6 ? 2 * step : 2 * (step - 6) + 1);
  const side = pass % 2 ? -1 : 1,
    high = pass % 3 === 2;
  const kmh = Math.round(speed * 3.6);
  const race = obstacle === 'bus';
  // The GTS can engage post-crash braking on a standing velocity change.
  // Let its wheels spin up under engine power before trimming approach speed.
  const rolling = vehicle === 'scintilla' || retryLaunch;
  // Camera cuts in the director use track distance. The final two are time cues,
  // so an early wreck still gets a judgment shot.
  const views = [
    [-150, openers[angle], side],
    [-58, ['push', 'roof', 'sprint'][pass % 3], side],
  ];
  if (race) {
    views.push([-18, high ? 'boom' : 'side', 1], [-2, high ? 'air' : 'sideline', 1, 0.97]);
  } else {
    views.push([-16, high ? 'above' : 'chase', side], [-7, high ? 'above' : 'follow', side]);
  }
  const slow = Math.max(0.24, Math.min(0.52, speed / 76));
  const rates = race
    ? [
        [-14, 0.73],
        [6, slow],
        [25, 0.65],
        [47, 0.44],
      ]
    : [
        [-9, slow],
        [-2, 0.24],
        [8, 0.62],
      ];
  // After launch some vehicles may never reach the next obstacle. The last two
  // cues run against elapsed time so the camera keeps moving after a wreck.
  const ending = Math.min(13.7, Math.max(9.9, 98 / speed + 4));
  if (race) views.push([-(1000 + 98 / speed + 1.5), ['air', 'float', 'side'][pass % 3], 1]);
  else views.push([-(1000 + 98 / speed + 1.95), high ? 'float' : 'side', side]);
  // A chase camera can finish inside the wall when a car only just makes it.
  // Look back from the far side, then reveal the gap from directly above.
  views.push(
    [-(1000 + ending), race ? (pass % 2 ? 'finish' : 'sweep') : 'float', side],
    [-(1000 + (race ? 13.4 : Math.min(13.2, ending + 1.95))), 'above', side],
  );
  return {
    name,
    model: vehicle,
    buses,
    kmh,
    go: rolling ? 1.6 : 0.4,
    ...(rolling ? { prime: retryLaunch ? 0.85 : 0.68 } : {}),
    length: 17.9,
    brake: race ? 4 : 12,
    speed: rolling ? 0 : (kmh / 3.6) * 1.08,
    throttle: vehicle === 'scintilla' ? 0.24 : 0.46,
    views,
    rates: [...rates, [-1011.3, 0.87]],
  };
}

// A failed jump or wall attempt still belongs in the episode. A take that
// missed the setup or the approach speed is a recording problem.
export function approachIssue(run, flight) {
  const hits = Object.keys(run.hits || {});
  const reached = run.rack
    ? hits.some((k) => /^pin(10|[1-9])$/.test(k))
    : run.buses
      ? hits.includes('ramp')
      : hits.some((k) => /^(wall|panel)/.test(k));
  if (!reached) return flight.car + ' missed the ' + (run.rack ? 'pins' : run.buses ? 'ramp' : 'block wall');
  const diff = Math.abs(flight.entry - run.kmh);
  if (diff > Math.max(5, run.kmh * 0.08)) {
    return flight.car + ' approached at ' + flight.entry + ' km/h for a ' + run.kmh + ' km/h target';
  }
}

const nearest = (rows, x) => rows.reduce((a, b) => (Math.abs(a[2] - x) < Math.abs(b[2] - x) ? a : b));
export function measured(run, offset = 0) {
  const a = run.trace;
  assert(
    Array.isArray(a) &&
      a.length > 40 &&
      a.every((row) => Array.isArray(row) && row.length >= 9 && row.slice(0, 9).every(Number.isFinite)) &&
      (run.rack ? bowlers.includes(run.model) : Object.hasOwn(cars, run.model)),
    'The take has no reliable telemetry.',
  );
  const first = nearest(a, -14.8);
  const entry = Math.round(Math.hypot(first[5], first[6]) * 3.6);
  if (run.rack) return measuredBowl(run, entry, offset);
  const car = vehicles[run.model],
    n = run.buses;
  const end = a.at(-1),
    peak = a.reduce((v, r) => (v[4] > r[4] ? v : r));
  const max = Math.max(...a.map((r) => r[2]));
  const busHits = Object.entries(run.hits || {})
    .filter(([k]) => /^bus[123]$/.test(k))
    .sort((a, b) => a[1] - b[1]);
  const wall = Object.entries(run.hits || {})
    .filter(([k]) => /^(panel|wall)/.test(k))
    .map(([, t]) => t)
    .sort((a, b) => a - b)[0];
  const high = peak[4] - a[0][4] > 0.85;
  const upright = end[8] > 0.77;
  const still = Math.hypot(...end.slice(5, 8)) < 1.2;
  const line = n ? [0, 11, 18, 25][n] : 0;
  const landmark = a.find((row) => row[2] > line + 1.4);
  const contact = busHits[0]?.[1] ?? wall;
  const moment = contact ?? (n ? landmark?.[0] || peak[0] : nearest(a, 0)[0]);
  const bus = n + (n === 1 ? ' bus' : ' buses');
  let result = 'CHECK REPLAY',
    comment = 'Watch the replay before we call that one.',
    show = moment + 0.22;
  if (n) {
    if (busHits.length) {
      const which = Number(busHits[0][0].slice(-1));
      result = 'BUS ' + which + ' CONTACT';
      comment = 'That’s contact with bus number ' + which + '.';
    } else if (wall != null) {
      result = 'WALL CONTACT';
      comment = 'The wall just became our brake pedal.';
    } else if (landmark && high && upright) {
      result = 'CLEARED ' + bus.toUpperCase();
      comment = 'The ' + car + ' made it over ' + bus + '.';
      show = landmark[0] + 0.33;
    } else if (max < 0) {
      result = 'SHORT OF THE RAMP';
      comment = 'We did not make it off the ramp.';
      show = end[0] - 0.65;
    } else if (!upright) {
      result = 'TIPPED OVER';
      comment = 'It ended up on its side or its roof.';
      show = Math.max(moment, 0.5 + (a.find((row) => row[8] < 0.48)?.[0] || end[0] - 1.3));
    }
  } else if (wall != null) {
    // Use the rearmost body node, measured relative to the original wall.
    // A fixed centre offset wrongly rejects short cars that finish just beyond it.
    const rear = run.bounds?.x0;
    const plane = (run.initial?.wall?.[0] ?? 0) + 0.3;
    const measured = Number.isFinite(rear);
    const passed = measured ? rear > plane : max > 4;
    result = passed ? 'THROUGH THE WALL' : 'WALL CONTACT';
    comment = passed ? 'The ' + car + ' broke through the blocks.' : 'That was a direct hit on the wall.';
    if (passed) {
      const threshold = measured ? Math.max(0.9, end[2] - rear + plane) : 4;
      const clear = a.find((r) => r[0] >= wall && r[2] > threshold);
      show = (clear?.[0] ?? end[0]) + 0.08;
    }
  }
  const intro = car + ', ' + entry + ' kilometers per hour.';
  const label =
    car +
    ' · ' +
    entry +
    ' km/h at approach · ' +
    (n ? bus : 'block wall') +
    ' · ' +
    result +
    (still ? ' · at rest by end of take' : '');
  return {
    car,
    entry,
    ...(!n && Number.isFinite(run.bounds?.x0) ? { rear: round(run.bounds.x0) } : {}),
    buses: n,
    at: round(moment + offset),
    show: round(show + offset),
    result,
    comment,
    intro,
    label,
    offset,
    cuts: (run.cuts || []).map((k) => k.time).filter((t) => Number.isFinite(t) && t > 0),
  };
}

// OBS and the simulation have independent clocks. Match camera transitions to
// picture changes. Keep the launch estimate when the cuts do not agree.
export function alignFlight(flight, changes) {
  const { cuts = [], offset = 0, ...result } = flight;
  const deltas = [];
  for (const t of cuts) {
    const candidates = changes.filter(([at]) =>
      flight.bowling ? Math.abs(at - t - offset) < 0.55 : at > t + 0.12 && at < t + 1.48,
    );
    const strongest = candidates.sort((a, b) => b[1] - a[1])[0];
    if (strongest && strongest[1] > 9) deltas.push(strongest[0] - t);
  }
  const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const center = median(deltas);
  const votes = deltas.filter((d) => Math.abs(d - center) < 0.115);
  if (votes.length < Math.max(3, cuts.length * 0.5)) return { ...result, offset, aligned: false };
  const measured = round(median(votes));
  return {
    ...result,
    offset: measured,
    aligned: true,
    at: round(flight.at + measured - offset),
    show: round(flight.show + measured - offset),
  };
}
