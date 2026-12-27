import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaults,
  newProject,
  setupFor,
  shootList,
  highlight,
  shotKey,
  total,
  round,
  vehicles,
} from '../ui/long-form/model.js';
import { bowlers, racks } from '../ui/long-form/bowling.js';
import { draft } from '../server/long-form/store.js';
import { pinScore, pinLayout } from '../server/long-form/windows/bowling.js';
import {
  rig,
  validateSetup,
  measured,
  alignFlight,
  approachIssue,
} from '../server/long-form/windows/runs.js';
import { story, windows, candidates, addTeaser } from '../server/long-form/youtube/story.js';
import { bowlingCards, bowlingOverlay } from '../server/long-form/youtube/scoreboard.js';
import { racePlan } from '../server/long-form/youtube/graphics.js';
import { bowlingClaim, claimCheck } from '../server/long-form/youtube/writer.js';
import { highlights } from '../server/long-form/youtube/timing.js';

function tournament() {
  return draft(newProject('Car Bowling in BeamNG', defaults));
}

test('Windows car bowling rotates the six starters at one target with six different racks', () => {
  const p = tournament();
  validateSetup(p);
  assert.deepEqual(
    p.chapters.map((c) => c.pins),
    Object.keys(racks),
  );
  assert.equal(p.target, 504);
  assert.equal(p.replay, false);
  assert.equal(shootList(p).length, 36);
  for (const [index, c] of p.chapters.entries()) {
    const turns = shootList(p).filter((t) => t.index === index);
    assert.equal(turns.length, 6);
    assert.ok(turns.every((t) => t.seconds === 14 && !t.replay));
    const cars = new Set();
    for (const { pass } of turns) {
      const setup = setupFor(c, pass);
      const run = rig(c, pass, 'Test');
      assert.equal(run.rack, c.pins);
      assert.equal(run.kmh, 80);
      assert.equal(run.model, setup.vehicle);
      cars.add(run.model);
    }
    assert.deepEqual(cars, new Set(bowlers));
    const layout = pinLayout(c.pins);
    assert.equal(layout.length, 10);
    assert.equal(new Set(layout.map((o) => o.key)).size, 10);
    assert.deepEqual(
      [...new Set(layout.map((o) => o.x))].map((x) => layout.filter((o) => o.x === x).length),
      [1, 2, 3, 4],
    );
  }
  const before = shotKey(p);
  p.chapters[0].pins = 'chairs';
  assert.notEqual(shotKey(p), before);
  p.chapters[0].pins = '__proto__';
  assert.throws(() => draft(p));
  assert.throws(() => validateSetup(p));
  assert.throws(() => pinLayout('__proto__'));
  p.chapters[0].pins = 'drums';
  p.chapters[0].vehicle = 'dumptruck';
  assert.throws(() => validateSetup(p));
  assert.equal(
    newProject('An obstacle course', defaults).chapters.some((c) => c.obstacle === 'bowling'),
    false,
  );
  assert.equal(newProject('Jump the bus', defaults).target, 540);
});

test('full tournaments keep equal turns after a change of length and a mid-rack resume', () => {
  for (const target of [300, 480, 504, 540, 600, 900, 1200]) {
    const p = tournament();
    p.target = target;
    const scheduled = shootList(p);
    assert.equal(scheduled.length % 36, 0);
    const c = p.chapters[0];
    for (const take of scheduled.filter((x) => x.index === 0)) {
      assert.deepEqual(shootList(p)[0], take);
      c.clips.push(
        ...highlight(
          'take' + take.pass,
          { duration: 20, moment: 8.25, flight: { bowling: {} } },
          take.seconds,
          false,
        ),
      );
    }
    assert.equal(total([c]), target / 6);
  }
});

function trace() {
  return Array.from({ length: 43 }, (_, i) => [round(0.9 + i / 10), ...Array(10).fill(0)]);
}

test('score once per pin on an unrounded meter at or before four seconds', () => {
  const rows = trace();
  rows[2][1] = 1;
  rows[3][1] = 3.7; // moves again
  rows[4][2] = 0.999999;
  rows.at(-2)[3] = 1; // exactly four seconds
  rows.at(-1)[4] = 10; // just late
  const scored = pinScore(rows, 1);
  assert.equal(scored.points, 2);
  assert.deepEqual(scored.times.slice(0, 4), [0.1, null, 4, null]);
  assert.equal(scored.furthest[0], 3.7);
  assert.equal(scored.furthest[3], 0);
  assert.throws(() => pinScore(rows.slice(0, -2), 1), /Missing/);
  rows[0][1] = 0.5;
  assert.throws(() => pinScore(rows, 1), /before/);
  rows[0][1] = 0;
  rows.splice(6, 3);
  assert.throws(() => pinScore(rows, 1), /gap/);
  rows[1].pop();
  assert.throws(() => pinScore(rows, 1), /Invalid/);
});

function take(points = 9) {
  const pinTrace = trace();
  pinTrace[5].fill(1, 1, points + 1);
  const run = {
    rack: 'pianos',
    model: 'pigeon',
    kmh: 80,
    pinTrace,
    hits: { pin10: 1, pin4: 1.2, unrelated: 0.2 },
    trace: pinTrace.map(([at], i) => [at, 0, i - 35, 0, 0, 22.22, 0, 0, i === 20 ? -1 : 1]),
    cuts: [0.5, 1.5, 2.5, 3.5].map((time) => ({ time })),
  };
  return run;
}

test('ground the verdict and timer in direct contact and camera alignment', () => {
  const run = take();
  const f = measured(run, 0.4);
  assert.equal(f.entry, 80);
  assert.equal(f.at, 1.4);
  assert.equal(f.show, 5.4);
  assert.equal(f.bowling.direct, 2);
  assert.equal(f.bowling.points, 9);
  assert.ok(f.bowling.inverted && f.bowling.upright);
  assert.equal(approachIssue(run, f), undefined);
  assert.match(approachIssue({ ...run, kmh: 110 }, f), /target/);
  const aligned = alignFlight(f, [
    [1.301, 15],
    [2.3, 18],
    [3.3, 22],
    [4.297, 20],
  ]);
  assert.ok(aligned.aligned);
  assert.equal(aligned.at, 1.8);
  assert.equal(aligned.show, 5.8);
  assert.equal(alignFlight(f, [[1.301, 15]]).aligned, false);
  const miss = { ...run, hits: {} };
  assert.match(approachIssue(miss, measured(miss)), /missed/);
  assert.equal(measured(take(10)).result, 'STRIKE');
});

function movie() {
  const p = tournament();
  const refs = new Map();
  const w = { refs, report: (ref) => refs.get(ref) };
  for (const { index, pass, seconds } of shootList(p)) {
    const c = p.chapters[index];
    const ref = index + '-' + pass;
    const { vehicle: model, pins: rack } = setupFor(c, pass);
    const flight = measured({ ...take(pass === 1 ? 10 : 9), model, rack }, 7.25);
    const report = { moment: flight.at, duration: 20, flight, event: 'Impact' };
    refs.set(ref, report);
    c.clips.push(...highlight(ref, report, seconds, false));
  }
  const job = { snapshot: p, youtube: { teaser: true } };
  addTeaser(w, job);
  assert.equal(job.teaser, 2.7);
  assert.equal(refs.get(p.chapters[0].clips[0].ref).flight.car, vehicles.scintilla);
  addTeaser(w, { snapshot: p, youtube: { teaser: true } });
  const s = story(p, w);
  return { s, p, w };
}

test('teaser and replay stay out of the standings and the writer sees the right vehicle at each roll', () => {
  const { p, w, s } = movie();
  assert.equal(s.duration, 506.7);
  assert.equal(s.results.length, 36);
  assert.ok(s.teaser);
  assert.ok(s.table.every((r) => r.turns === 6));
  assert.equal(
    s.table.reduce((sum, r) => sum + r.points, 0),
    6 * 55,
  );
  assert.equal(s.carList.length, 6);
  assert.match(candidates(s).pairs[0].title, /10 Pianos/);
  const beats = windows(s);
  assert.equal(beats.length, 108);
  for (const [i, e] of s.chapters
    .flatMap((c) => c.events)
    .filter((e) => e.facts)
    .entries()) {
    const [before, live, after] = beats.slice(i * 3, i * 3 + 3);
    assert.equal(before.facts.car, e.facts.car);
    assert.ok(before.end < e.at);
    assert.ok(live.live && live.start > e.at && live.end < e.show);
    assert.ok(after.post && after.start > e.show && after.end < e.end);
  }
  const shots = racePlan(p, s);
  assert.equal(shots[0].card, undefined);
  assert.equal(shots[1].card.table.length, 1);
  assert.equal(shots.at(-1).card.final, true);
  assert.deepEqual(shots.at(-1).card.table, s.table);
  const clips = p.chapters[0].clips;
  const overlay = (i, sec) => bowlingOverlay(shots[i], sec, clips[i], w.report(clips[i].ref).flight);
  assert.doesNotMatch(overlay(0, 2.7), /STRIKE|TOTAL|PTS/);
  assert.doesNotMatch(overlay(2, 10), /STRIKE/);
  assert.match(overlay(2, 14), /STRIKE/);
  assert.match(overlay(6, 14), /AFTER ROUND 1/);
  clips.push({ ...clips[1], speed: 0.5 }, { ...clips[1], end: 9 });
  const again = story(p, w);
  assert.deepEqual(again.table, s.table);
  assert.deepEqual(bowlingCards(p, again).slice(7, 9), [null, null]);
});

test('spoken and numeric scores must agree with this completed throw', () => {
  const { s } = movie();
  const [before, live, after, , , strike] = windows(s);
  for (const line of [
    'Nine of ten.',
    'Scored nine out of ten!',
    '9/10',
    'That’s a strike!',
    'All ten moved!',
  ]) {
    assert.equal(bowlingClaim(live, line), false, line);
  }
  assert.equal(bowlingClaim(before, 'Can we get a strike?'), true);
  assert.equal(bowlingClaim(after, 'Nine out of ten!'), true);
  assert.equal(bowlingClaim(after, 'Scored eight of ten.'), false);
  assert.equal(bowlingClaim(after, 'A strike?'), true);
  assert.equal(bowlingClaim(after, 'That’s a strike!'), false);
  assert.equal(bowlingClaim(strike, 'That’s a strike!'), true);
  assert.ok(claimCheck(s, [])('Move one meter in four seconds.'));
  assert.equal(claimCheck(s, [])('Move ten meters!'), false);
});

test('the vertical extract starts on a whole throw and runs through its payoff', () => {
  const { s } = movie();
  const shots = s.chapters.flatMap((c) => c.events).filter((e) => e.facts);
  const cues = shots.flatMap((e) => [
    [e.start + 0.16, e.at - 1, 'Can we get a strike on these ' + e.facts.bowling.name + '?'],
    [e.show + 0.2, e.end - 0.3, 'That was close.'],
  ]);
  const choice = highlights(s, cues)[0];
  assert.equal(choice.source, 'transcript');
  assert.equal(choice.overlay, 'TEN PIANOS');
  assert.equal(choice.start, shots[30].start);
  assert.equal(choice.end, shots[31].end);
  const muted = highlights(s, [])[0];
  assert.equal(muted.source, 'telemetry');
  assert.equal(muted.attempts.length, 2);
});

test('a miss stays a miss when the rounded margin is zero, and only appears after the timer', () => {
  const p = tournament();
  const run = take(9);
  const facts = measured(run, 7.25);
  const after = { facts, post: true };
  const clip = highlight('last', { duration: 20, moment: 8.25, flight: facts }, 14, false)[0];
  const shot = { chapter: p.chapters[0], index: 0, count: 6 };
  const margin = () => bowlingOverlay(shot, 14, clip, facts);
  assert.doesNotMatch(margin(), /CM SHORT/);
  facts.bowling.furthest[9] = 0.97313;
  assert.doesNotMatch(bowlingOverlay(shot, 9, clip, facts), /CM SHORT/);
  assert.match(margin(), /PIN 10.+3 CM SHORT/);
  assert.equal(bowlingClaim(after, 'Three centimeters short.'), true);
  assert.equal(bowlingClaim(after, 'Four centimeters short.'), false);
  assert.equal(bowlingClaim({ facts, live: true }, 'Three centimeters short.'), false);
  facts.bowling.furthest[9] = 0.999999;
  assert.match(margin(), /< 1 CM SHORT/);
  assert.doesNotMatch(margin(), /STRIKE/);
});
