import {
  timeline,
  plan,
  vehicles,
  angles,
  obstacles,
  total,
  round,
  length,
} from '../../../ui/long-form/model.js';
import { bowlers, racks } from '../../../ui/long-form/bowling.js';
import { bowlingChoices, bowlingLine, standings } from './bowling.js';
import { unique, sentence } from './io.js';

export const profile =
  'English. A curious BeamNG driver calls the action with dry, playful commentary. Use everyday comparisons, metric units and short lines. Keep the tension in the landing. Let us hear the impact. No spin, greetings or fabricated results.';

const ideas = [
  ['Can a three-wheeler clear three buses?', 'Pigeon, Covet and pickup bus jump over 3 buses', 'bus'],
  ['Which car keeps its wheels on the tipping bridge?', 'Pigeon, van and supercar on the seesaw', 'seesaw'],
  ['Can the smallest car punch through a block wall?', 'Covet, van and pickup vs block wall', 'wall'],
  [
    'Can a supercar jump a camper without landing on its nose?',
    'Supercar, Covet and van camper crossing',
    'camper',
  ],
  ['Does a bigger car win a head-to-head crash?', 'Pigeon, van and pickup head to head', 'duel'],
  ['What happens when the lightest cars hit a dump truck?', 'Covet, pickup and van vs crusher', 'heavy'],
  ['Can a van beat the supercar over three buses?', 'Van, supercar and pickup bus jump over 3 buses', 'bus'],
  ['Where does a pickup start to roll on the bridge?', 'Pickup on a seesaw', 'seesaw'],
  ['Can a three-wheeler break the same wall as a pickup?', 'Pigeon and pickup vs block wall', 'wall'],
  ['How much speed does a van need to jump 3 buses?', 'Van jump over 3 buses', 'bus'],
  ['Can a supercar punch through concrete in one piece?', 'Supercar and pickup vs block wall', 'wall'],
  ['Which lands first after a bus jump, the nose or the tail?', 'Covet and Pigeon jump over 3 buses', 'bus'],
  ['Can a hatchback do a truck’s job against a wall?', 'Covet and pickup vs block wall', 'wall'],
];
export function chooseIdea(p, history, research = [], windows = false) {
  const mentions = research
    .map((r) => r.title)
    .join(' ')
    .toLowerCase();
  const eligible = ideas.filter((row) => !windows || ['wall', 'bus'].includes(row[2]));
  const order = eligible
    .map(([title, setup, obstacle], i) => {
      const used = history.findIndex((s) => s.includes(title.toLowerCase()));
      const matches = unique(
        setup
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length >= 4 && mentions.includes(w)),
      ).length;
      return { title, setup, obstacle, score: (used < 0 ? 1000 : used) + Math.min(6, matches) * 3 - i / 20 };
    })
    .sort((a, b) => b.score - a.score);
  const best = order[0];
  const start = p.chapters[0];
  const generated = plan(best.setup, { vehicle: start.vehicle, angle: start.angle });
  const line = unique(generated.map((c) => c.vehicle));
  const chapters = generated.map((c, i) => {
    const obstacle = best.obstacle;
    const vehicle = c.vehicle;
    const speed = obstacle === 'bus' ? [18, 21, 22, 24, 25, 27][i] : [16, 20, 23, 26, 29, 32][i];
    const buses = obstacle === 'bus' ? 1 + Math.floor(i / 2) : 0;
    const step = best.obstacle === 'wall' || line.length === 1 ? ' · ' + speed + ' m/s' : '';
    const name =
      (buses ? buses + (buses === 1 ? ' bus' : ' buses') : obstacles[obstacle]) +
      ' · ' +
      vehicles[vehicle] +
      step;
    return { ...c, obstacle, vehicle, speed, name, ...(buses ? { buses } : {}) };
  });
  return {
    concept: best.title,
    name: best.title,
    chapters,
    alternatives: order.slice(1, 4).map((i) => i.title),
  };
}

// A finished timeline can be re-opened in a second job for narration.
function hasOpening(p, w) {
  const [first, ...rest] = p.chapters.flatMap((c) => c.clips);
  if (!first || first.speed !== 1 || length(first) > 2.71 || !w.refs.has(first.ref)) return false;
  const moment = w.report(first.ref)?.moment;
  return (
    (first.end < moment ||
      (w.report(first.ref)?.flight?.bowling && first.start < moment && first.end <= moment + 1.6)) &&
    rest.some((k) => k.ref === first.ref && k.speed === 1 && k.start <= first.start && k.end >= moment)
  );
}

export function story(p, w, planned = false) {
  const keys = unique(p.chapters.map((c) => c.obstacle));
  const bus = keys.includes('bus');
  const bowling = keys.length === 1 && keys[0] === 'bowling';
  const parking =
    bus &&
    /\b(parking|stop|brak\w+)\b/i.test(p.concept + ' ' + p.title) &&
    /\bwall\b/i.test(p.concept + ' ' + p.title);
  const maxBuses = Math.max(
    0,
    ...p.chapters
      .filter((c) => c.obstacle === 'bus')
      .map(
        (c) =>
          c.buses || (planned ? 3 : Math.max(1, Math.min(3, c.clips.filter((k) => k.speed === 1).length))),
      ),
  );
  const busLabel = maxBuses + (maxBuses === 1 ? ' bus' : ' buses');
  const carList =
    bowling && planned
      ? bowlers.map((key) => vehicles[key])
      : unique(p.chapters.map((c) => vehicles[c.vehicle]));
  const subject =
    keys.length > 1
      ? 'obstacle course'
      : {
          bus: parking ? 'parking challenge' : 'bus jump',
          wall: 'block wall test',
          camper: 'camper jump',
          seesaw: 'tipping bridge',
          duel: 'head-on test',
          heavy: 'dump truck challenge',
          bowling: 'car bowling',
        }[keys[0]];
  const duration = planned ? Math.max(p.target, total(p.chapters)) : total(p.chapters);
  const n = p.chapters.length;
  const chapters = timeline(p.chapters).map((c, i) => {
    const start = planned ? round((i * duration) / n) : c.start;
    const end = planned ? round(((i + 1) * duration) / n) : c.end;
    const marks = [];
    let cursor = start;
    for (const k of c.clips) {
      const known = w.refs.has(k.ref) ? w.report(k.ref) : null;
      const t = known?.moment;
      const visible = t >= k.start && t <= k.end;
      const mark = visible ? (t - k.start) / k.speed : length(k) * 0.52;
      const facts = visible && known?.flight?.result && known.flight.show <= k.end ? known.flight : null;
      marks.push({
        start: cursor,
        end: round(cursor + length(k)),
        at: round(cursor + mark),
        replay: k.speed === 0.5,
        event: visible ? known?.event || '' : '',
        ...(facts ? { facts, show: round(cursor + (facts.show - k.start) / k.speed) } : {}),
      });
      cursor = round(cursor + length(k));
    }
    const events = planned ? [] : marks;
    return {
      name: c.name,
      vehicle: vehicles[c.vehicle],
      obstacle: c.obstacle === 'bowling' ? racks[c.pins || 'drums'] : obstacles[c.obstacle],
      ...(c.obstacle === 'bowling' ? { pins: c.pins || 'drums' } : {}),
      angle: angles[c.angle],
      start,
      end,
      duration: round(end - start),
      buses: c.buses || 0,
      events,
    };
  });
  const results = chapters.flatMap((c, chapter) => {
    const runs = c.events.filter((e) => e.facts && !e.replay);
    if (!runs.length) return [];
    return unique(runs.map((e) => e.facts.car + ' / ' + e.facts.buses)).map((key) => {
      const group = runs.filter((e) => e.facts.car + ' / ' + e.facts.buses === key);
      const passed = group.filter((e) => successful(e.facts.result));
      const first = group[0].facts;
      if (first.bowling)
        return {
          chapter,
          vehicle: first.car,
          buses: 0,
          attempts: group.length,
          availableAfter: group.at(-1).show,
          bowling: {
            name: first.bowling.name,
            points: group.reduce((n, e) => n + e.facts.bowling.points, 0),
            strikes: group.filter((e) => e.facts.bowling.points === 10).length,
          },
        };
      const speeds = passed.map((e) => e.facts.entry);
      return {
        chapter,
        vehicle: first.car,
        buses: first.buses,
        attempts: group.length,
        passed: passed.length,
        minSuccessfulKmh: speeds.length ? Math.min(...speeds) : null,
        availableAfter: group.at(-1).show,
        uncertain: group.filter((e) => e.facts.result === 'CHECK REPLAY').length,
      };
    });
  });
  return {
    title: p.title,
    concept: p.concept || p.name,
    n,
    keys,
    ...(bowling ? { bowling: true, table: standings(chapters.flatMap((c) => c.events)) } : {}),
    results,
    parking,
    bus,
    maxBuses,
    busLabel,
    subject,
    teaser: !planned && hasOpening(p, w),
    carList: bowling && results.length ? unique(results.map((r) => r.vehicle)) : carList,
    duration,
    chapters,
    planned,
  };
}

const successful = (result) => result === 'THROUGH THE WALL' || result.startsWith('CLEARED ');
const names = { 1: 'One bus', 2: 'Two buses', 3: 'Three buses' };
export function candidates(s) {
  if (s.bowling) return bowlingChoices(s);
  const { n, busLabel, maxBuses, subject, carList, duration } = s;
  const first = carList[0],
    last = carList.at(-1);
  const lead = subject.replace(/\b\w/g, (c) => c.toUpperCase());
  const number = s.bus ? maxBuses : n;
  const main = s.bus ? busLabel : n + (n === 1 ? ' round' : ' rounds');
  const focus = s.bus ? names[maxBuses] : lead;
  const stakes = s.parking ? 'stop before the wall' : s.bus ? 'land on all its wheels' : 'stay upright';
  const intro = s.parking
    ? 'A parking space is hiding behind ' + main + '. Touch a roof or the wall and the run is over.'
    : s.bus
      ? 'Watch the rear wheels. Clearing the roof with the front tires only gets you halfway there.'
      : 'Watch the tires just before contact. That tiny change in angle can decide how this ends.';
  const hooks = s.parking
    ? [
        'You have to jump ' + main + '. How close can you stop without touching the wall?',
        'Which car would you trust to clear ' + main + ' and stop before a wall?',
        'Your parking spot is behind ' + main + '. What happens if you brake too late?',
        'Can you jump ' + main + ' and stop closer to the wall than the other drivers?',
        'You get a ramp, ' + main + ' and a wall. Where would you hit the brakes?',
      ]
    : [
        'Which car would you trust to ' + stakes + ' in this BeamNG ' + subject + '?',
        'Before you pick a winner, watch the back wheels through this ' + subject + '.',
        'You get ' + main + '. What would you change first to ' + stakes + '?',
        'You can bet on speed or balance. Which matters more in this ' + subject + '?',
        s.bus
          ? 'Can you clear ' + main + ' before your front wheels hit a roof?'
          : 'What would you drive through this ' + subject + ' if you had to ' + stakes + '?',
      ];
  const wallOnly = s.keys.length === 1 && s.keys[0] === 'wall';
  const mixed = s.keys.length > 1;
  if (wallOnly || mixed) {
    const test = wallOnly ? 'break through the wall' : 'handle every obstacle';
    hooks.splice(
      0,
      5,
      'Which would you bet on to ' + test + ', the ' + first + ' or pure speed?',
      wallOnly
        ? 'Watch the blocks behind the bumper. How far can this car get through them?'
        : 'There are ' + n + ' rounds. Which vehicle would you send into the first one?',
      'If you had one attempt to ' + test + ', what would you drive?',
      'You can see the approach. Call the result before the front wheels get there.',
      wallOnly
        ? 'Can a car punch through concrete and still drive in a straight line?'
        : 'What has a better chance of surviving this course, a fast car or a heavy one?',
    );
  }
  const combos =
    mixed && s.keys.includes('wall') && s.bus
      ? [
          ['Bus Jump or Block Wall? Pick a Route', 'YOUR CALL'],
          ['Which Takes More Speed, a Bus Jump or a Wall?', 'OVER OR THROUGH?'],
          ['Would You Hit the Wall or Jump the Bus?', 'ONE CHOICE'],
          ['Could the ' + first + ' Beat Both Obstacles?', 'WATCH THE AXLE'],
          ['Bus Jumps vs Block Walls in BeamNG', 'PICK A CAR'],
          ['Can You Clear a Bus and Break Through Concrete?', 'SAME CAR'],
          ['Which Car Would You Risk Against a Wall?', 'HIT THE GAS'],
          ['I Tried Both Routes in BeamNG', 'THROUGH OR OVER?'],
          ['Can a Car Get Past a Block Wall?', 'NO ROOM'],
          ['The BeamNG Bus Jump vs the Wall Test', 'SPEED OR WEIGHT?'],
        ]
      : s.parking
        ? [
            ['Jump ' + main + '. Park by the Wall.', 'HOW CLOSE?'],
            ['BeamNG’s ' + number + '-Bus Parking Test', 'BRAKE NOW?'],
            ['Who Parks Closest After a ' + number + '-Bus Jump?', 'DON’T TOUCH'],
            ['Clear ' + main + ' Without Hitting the Wall', 'STOP HERE'],
            ['Jump ' + main + '. Then Hit the Brakes.', 'ONE WALL'],
            ['Can You Park After Jumping ' + main + '?', 'NO CONTACT'],
            ['The ' + number + '-Bus Parking Challenge', 'TOO FAST?'],
            ['How Close Can You Stop After ' + main + '?', 'MIND THE WALL'],
            ['BeamNG Parking Just Got ' + number + ' Buses Harder', 'HIT THE BRAKES'],
            ['One Wall After ' + main, 'PARK IT'],
          ]
        : wallOnly
          ? [
              ['How Much Car Does It Take to Break a Wall?', 'FULL THROTTLE'],
              ['Can the ' + first + ' Break Through Concrete?', 'ONE TRY'],
              [carList.length + ' Vehicles vs a Wall in BeamNG', 'WHO GETS THROUGH?'],
              ['BeamNG • ' + n + ' Runs at a Concrete Wall', 'STILL MOVING?'],
              ['Can Speed Beat a Block Wall in BeamNG?', 'ONE PIECE?'],
              [first + ' vs the Block Wall', 'NO BRAKES'],
              ['Can You Drive Through a Wall in BeamNG?', 'LOOK BEHIND IT'],
              ['Speed or Weight • ' + n + ' Wall Tests', 'PICK A CAR'],
              ['Who Survives the BeamNG Wall Test?', 'WATCH THE HOOD'],
              ['What Breaks First in a ' + n + '-Round Crash Test?', 'THE BLOCKS?'],
            ]
          : [
              [focus + ' in BeamNG', 'STILL UPRIGHT?'],
              ['BeamNG’s ' + lead + ' in ' + n + ' Rounds', 'WATCH THE TIRES'],
              [
                s.bus ? 'Can You Jump ' + main + ' in BeamNG?' : 'Can You Survive the ' + lead + '?',
                'BAD ANGLE?',
              ],
              ['I Tried the ' + lead + ' in BeamNG', 'PICK A SIDE'],
              [lead + ' • ' + n + ' Rounds in BeamNG', 'TOO FAST?'],
              ['Will the ' + first + ' Stay Upright?', focus.toUpperCase()],
              ['What It Takes to Survive the ' + lead, 'LOOK CLOSER'],
              [first === last ? 'Testing the ' + first + ' in BeamNG' : first + ' vs ' + last, 'YOUR PICK?'],
              ['BeamNG ' + lead + ' • ' + n + ' Chapters', 'IS IT OVER?'],
              [s.bus ? 'Over ' + main + ' and Back on Wheels?' : 'Which Car Would You Take?', 'HOLD ON'],
            ];
  const question = [s.concept, s.title].find((v) => v?.length <= 60 && v.endsWith('?') && !/[<>{}]/.test(v));
  if (question) {
    combos.unshift([question, wallOnly ? 'MIND THE BLOCKS' : s.bus ? 'WATCH THE ROOF' : 'YOUR PICK']);
    hooks.unshift(question);
  }
  const topic =
    s.bus && !mixed
      ? 'BeamNG.drive ' +
        (s.parking ? 'parking challenge' : 'bus jump') +
        ' with a ramp and up to ' +
        busLabel +
        '.'
      : 'A BeamNG.drive ' + subject + ' with ' + carList.slice(0, 3).join(', ') + '.';
  return {
    hooks,
    pairs: combos.map(([title, thumb]) => ({ title, thumb })),
    description:
      topic +
      '\n' +
      (mixed
        ? 'From ' + s.chapters[0].name + ' to ' + s.chapters.at(-1).name + ', each round changes the setup.'
        : intro),
    tags: ['BeamNG.drive', 'BeamNG', 'Beam NG', subject],
    queries: [
      'BeamNG.drive ' + subject,
      'BeamNG ' + (s.bus ? 'bus jump' : subject),
      s.bus ? 'BeamNG ' + busLabel : 'BeamNG ' + first,
    ],
    close: s.parking
      ? 'Would you add another bus or move the wall closer?'
      : 'What should we change for the next run?',
    intro,
    duration,
  };
}

// Align commentary with actual takes. The speech windows stop before the impact
// where possible. Slow-motion replays preserve their source audio.
export function windows(s) {
  const beats = [];
  for (const [i, c] of s.chapters.entries()) {
    const m = Math.max(1, Math.round(c.duration / 14));
    let source = c.events.filter((e) => !e.replay && e.end - e.start >= 6);
    if (s.planned || !source.length || source.some((e) => e.end - e.start > 27)) {
      source = Array.from({ length: m }, (_, k) => ({
        start: c.start + (k * c.duration) / m,
        end: c.start + ((k + 1) * c.duration) / m,
      }));
    }
    for (const e of source) {
      const start = round(Math.max(0.09, e.start + 0.16));
      const end = round(Math.min(e.end - 0.45, start + 10.5));
      if (end - start < 3.3) continue;
      const visual = e.facts
        ? e.facts.car + ' · ' + e.facts.entry + ' km/h on approach · ' + c.obstacle
        : c.name;
      const usable = e.at && e.at - start > 4.5 ? Math.min(end - start, e.at - start - 0.45) : end - start;
      beats.push({
        start,
        end,
        chapter: i,
        visual,
        cap: Math.floor(usable * 2.24),
        ...(e.facts ? { facts: e.facts } : {}),
      });
      if (e.facts && e.at > start + (e.facts.bowling ? 1.3 : 3.5)) {
        const after = Math.max(e.show + 0.17, e.at + 0.5);
        const before = beats.at(-1);
        before.end = round(Math.min(before.end, e.at - 0.25));
        before.cap = Math.floor((before.end - start) * 2.1);
        if (e.facts.bowling && e.show - e.at >= 3.0) {
          // Reactions in this window can follow the collision. The final
          // count is still open. Keep the first part clear for the hit.
          const liveStart = round(e.at + 0.58),
            liveEnd = round(e.show - 0.22);
          beats.push({
            start: liveStart,
            end: liveEnd,
            chapter: i,
            live: true,
            visual: e.facts.car + ' · pins still moving · no final score yet',
            cap: Math.floor((liveEnd - liveStart) * 2.2),
            facts: e.facts,
          });
        }
        if (e.end - after >= (e.facts.bowling ? 1.65 : 3.15)) {
          beats.push({
            start: round(after),
            end: round(e.end - 0.25),
            chapter: i,
            visual: e.facts.label,
            post: true,
            facts: e.facts,
            cap: Math.floor((e.end - after - 0.25) * 2.15),
          });
        }
      }
    }
  }
  if (!beats.length) return [];
  // A short opening cut can lead into the following shot.
  const first = beats[0];
  first.start = 0.12;
  first.end = round(
    Math.min(
      10.4,
      (beats[1]?.start || s.duration) - 0.25,
      first.facts ? first.end : Math.max(first.end, 7.6),
    ),
  );
  first.cap = Math.floor((first.end - first.start) * 2.35);
  const last = beats.at(-1);
  if (last.end < s.duration - 5.5) {
    beats.push({
      chapter: s.n - 1,
      visual: s.chapters.at(-1).name,
      start: round(s.duration - 5.15),
      end: round(s.duration - 0.35),
      cap: 11,
    });
  }
  return beats.map((b, i) => ({
    ...b,
    id: i,
    role:
      i === 0
        ? 'hook'
        : b.post
          ? 'result'
          : i === beats.length - 1
            ? 'close'
            : i === 1 && !b.facts
              ? 'turn'
              : 'action',
  }));
}

const watch = [
  'Watch where the rear tire is when the front one comes down.',
  'Follow the shadow on the road. It gives away the angle.',
  'Pick a landing spot now. I want to see how close we get.',
  'Keep an eye on the front axle this time.',
  'Remember that angle. We can compare it on the next pass.',
  'I would like to get all the wheels back in the same order.',
  'Look at the suspension when the weight shifts forward.',
  'Watch the distance between the back wheel and the ground.',
  'The body can bounce. I’m more worried about what the wheels do.',
  'There’s a very fine line between a shortcut and a repair bill.',
  'Here’s where I start regretting that choice of speed.',
  'If this goes sideways, I’m blaming the steering wheel.',
  'Look at the front bumper just before the car pitches forward.',
  'This might be a good time to check our insurance.',
  'I’d like to finish this one facing the right way.',
  'Where do you think the front wheels will touch down?',
  'I’m watching the tires. The rest of the car is on its own.',
  'I could use a little less excitement from that suspension.',
];
export function localLine(s, beat, previous, all = []) {
  const c = s.chapters[beat.chapter];
  const first = !previous || previous.chapter !== beat.chapter;
  if (beat.facts?.bowling) return bowlingLine(beat, all);
  if (beat.facts) {
    const { car, entry, result, comment, intro, buses } = beat.facts;
    const same = all.filter(
      (b) => b.chapter === beat.chapter && b.facts?.car === car && !b.post && b.facts.buses === buses,
    );
    const k = Math.max(
      0,
      same.findIndex((b) => b.facts === beat.facts),
    );
    if (beat.post) {
      const stats = s.results?.find(
        (r) => r.chapter === beat.chapter && r.vehicle === car && r.buses === buses,
      );
      if (
        k === same.length - 1 &&
        stats?.attempts >= 2 &&
        !stats.uncertain &&
        stats.availableAfter <= beat.start
      ) {
        const recap = stats.passed
          ? 'Lowest successful speed, ' + stats.minSuccessfulKmh + ' kilometers per hour.'
          : 'No clean pass in that group.';
        if (recap.split(' ').length <= beat.cap) return recap;
      }
      const num = result.match(/BUS (\d+) CONTACT/)?.[1];
      const choices = num
        ? [comment, 'Bus ' + num + ' felt that one.', 'Contact on number ' + num + '.']
        : result === 'THROUGH THE WALL'
          ? [comment, 'Straight through the blocks.', 'That one made it through.']
          : result.startsWith('CLEARED ')
            ? [comment, 'Over the roof, clean.', 'No contact on that jump.']
            : result === 'WALL CONTACT'
              ? [comment, 'The wall caught it.', 'Right into the blocks.']
              : [comment];
      return choices[k % choices.length];
    }
    const earlier = same[k - 1]?.facts;
    if (!earlier) return intro;
    const diff = entry - earlier.entry;
    const options = [
      diff
        ? Math.abs(diff) + ' kilometers per hour ' + (diff > 0 ? 'faster' : 'slower') + ' now.'
        : 'Same approach speed. Watch the tires.',
      buses ? 'Eyes on the back wheels.' : 'Watch the bottom row of blocks.',
      entry + ' kilometers per hour this time.',
      successful(earlier.result) ? 'Can we repeat that?' : 'Another try for the ' + car + '.',
      buses ? 'How much room under the floor?' : 'Watch what gets through the other side.',
    ];
    return k <= options.length ? options[k - 1] : '';
  }
  if (first) return sentence(c.name.replaceAll('·', ',').replaceAll('•', ','));
  const k = beat.id - 2;
  if (k >= watch.length) return ''; // Silence is preferable to a repeated line.
  return watch[(k + watch.length) % watch.length];
}

// Use a real approach shot, ending just before the moment that answers the question.
// The editor keeps this short cut in the timeline, so it can be moved or removed.
export function addTeaser(w, job) {
  if (!job.youtube?.teaser || job.teaser) return;
  const p = job.snapshot;
  if (p.chapters[0].clips.length >= 120 || hasOpening(p, w)) return;
  const options = [];
  for (const [i, c] of p.chapters.entries())
    for (const k of c.clips) {
      if (k.speed !== 1 || k.audioRef || k.end - k.start < 5) continue;
      const r = w.report(k.ref);
      if (!r?.moment || r.issues?.length || r.moment < k.start + 2.2 || r.moment > k.end - 0.1) continue;
      const f = r.flight;
      const score = (f?.buses || 0) * 30 + (f?.entry || 0) * 0.15 + (r.event === 'Impact' ? 20 : 0) + i;
      const pins = f?.bowling;
      const emphasis = pins ? (pins.pins === 'pianos' ? 50 : 0) + (f.car === 'Scintilla' ? 6 : 0) : 0;
      options.push({ k, at: r.moment, score: score + emphasis, pins });
    }
  const best = options.sort((a, b) => b.score - a.score)[0];
  if (!best) return;
  const end = round(Math.min(best.k.end, best.at + (best.pins ? 1.36 : -0.16)));
  const clip = { ...best.k, start: round(Math.max(best.k.start, end - 2.7)), end };
  p.chapters[0].clips.unshift(clip);
  job.teaser = round(end - clip.start);
}
