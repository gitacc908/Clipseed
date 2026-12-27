import { clean, timecode } from './io.js';
import { standings, nearMiss } from './bowling.js';
import { pinClock } from '../../../ui/long-form/bowling.js';

const names = {
  Pigeon: 'Pigeon',
  'Covet hatchback': 'Covet',
  Scintilla: 'Scintilla',
  'D-Series pickup': 'D-Series',
  'H-Series van': 'H-Series',
  'City bus': 'City bus',
};
const colors = {
  Pigeon: 'FFD329',
  'Covet hatchback': '56F4F4',
  Scintilla: 'FF5748',
  'D-Series pickup': 'C694FF',
  'H-Series van': 'FFAC4B',
  'City bus': '83FA55',
};
const ink = '091520',
  paper = 'FCFDFF',
  lime = 'E1FE37',
  muted = 'AFC2D3';
const short = (car) => (names[car] || car).toUpperCase();
const ts = (t) => timecode(t, true).slice(0, -1).replace(',', '.').replace(/^0/, '');
const color = (hex) => '&H' + hex.slice(4, 6) + hex.slice(2, 4) + hex.slice(0, 2) + '&';
const safe = (t) => clean(String(t), 60).replace(/[{}\\]/g, '');

// Each clip gets a snapshot of the score up to that roll. A teaser, a replay
// and a clip cut before the scoring clock ends can never add points.
export function bowlingCards(p, story) {
  const played = [];
  return p.chapters.flatMap((chapter, index) => {
    const events = story.chapters[index].events;
    const turns = events.filter((e) => e.facts?.bowling && !e.replay);
    let turn = 0;
    return chapter.clips.map((clip, k) => {
      const e = events[k];
      if (!e?.facts?.bowling || e.replay) return null;
      const prior = standings(played);
      const start = prior.find((r) => r.vehicle === e.facts.car)?.points || 0;
      played.push(e);
      const table = standings(played);
      const last = ++turn === turns.length;
      return {
        start,
        table,
        turn,
        last,
        total: turns.length,
        final: last && index === p.chapters.length - 1,
      };
    });
  });
}

const circle = 'm 10 0 b 16 0 20 4 20 10 20 16 16 20 10 20 4 20 0 16 0 10 0 4 4 0 10 0';
const square = (w, h, cut = 0) => 'm 0 0 l ' + w + ' 0 ' + (w - cut) + ' ' + h + ' 0 ' + h;
const cleanStyle = '\\bord0\\shad0\\1a&H00&';
export function bowlingOverlay(shot, duration, clip, flight) {
  let body = '';
  const event = (layer, start, end, fx, copy) => {
    const a = Math.max(0, start),
      b = Math.min(duration, end);
    if (b <= a + 0.008) return;
    body +=
      'Dialogue: ' +
      layer +
      ',' +
      ts(a) +
      ',' +
      ts(b) +
      ',Info,,0,0,0,,{' +
      cleanStyle +
      fx +
      '}' +
      copy +
      '\n';
  };
  const box = (a, b, x, y, w, h, fill, cut = 0, level = 1, fx = '') =>
    event(level, a, b, `\\an7\\pos(${x},${y})\\1c${color(fill)}${fx}\\p1`, square(w, h, cut));
  const text = (a, b, x, y, copy, size, fill = paper, font = 'Archivo Black', align = 4, fx = '') =>
    event(5, a, b, `\\an${align}\\pos(${x},${y})\\1c${color(fill)}\\fn${font}\\fs${size}${fx}`, safe(copy));
  const dot = (a, b, x, y, fill, lit = false) => {
    event(lit ? 4 : 3, a, b, `\\an7\\pos(${x - 10},${y - 10})\\1c${color(fill)}\\p1`, circle);
    if (!lit) event(4, a, b, `\\an7\\pos(${x - 6},${y - 6})\\1c${color(ink)}\\fscx60\\fscy60\\p1`, circle);
    if (lit)
      event(
        3,
        a,
        a + 0.22,
        `\\an7\\pos(${x - 10},${y - 10})\\bord2\\3c${color(lime)}\\alpha&H35&\\fad(0,170)\\p1`,
        circle,
      );
  };

  if (shot.teaser) {
    box(0, duration, 48, 48, 380, 94, ink, 18);
    box(0, duration, 48, 48, 10, 94, lime, 0, 2);
    text(0, duration, 79, 94, 'CAR BOWLING', 68, lime, 'Anton');
    return body;
  }
  if (!flight?.bowling) return body;
  const pins = flight.bowling;
  const current = shot.card;
  const car = short(flight.car),
    strip = colors[flight.car] || lime;
  const hit = (flight.at - clip.start) / clip.speed;
  const reveal = (flight.show - clip.start) / clip.speed;
  const replay = clip.speed !== 1;
  const last = !replay && current?.last && current.table.length > 1;
  const total = current?.start || 0;
  const banner = last ? reveal : duration;
  const label = replay ? 'REPLAY' : 'R' + (shot.index + 1) + '/' + shot.count;
  const material = pins.name.toUpperCase();
  const speed = flight.entry + ' KM/H';
  // Left corner stays clear of the middle of the rack and of player captions.
  box(0, banner, 46, 46, 428, 112, ink, 19, 1, '\\1a&H0A&');
  box(0, banner, 46, 46, 9, 112, strip, 0, 2);
  text(0, banner, 72, 73, label + '     ' + material, 26, strip);
  text(0, banner, 72, 121, car, 60, paper, 'Anton');
  text(0, banner, 432, 126, speed, 26, paper, 'Archivo Black', 6);
  if (!replay && current) {
    const tab = (a, b, n) => {
      box(a, b, 46, 158, 230, 39, strip, 8);
      text(a, b, 70, 178, 'TOTAL    ' + n + ' PTS', 24, ink);
    };
    if (total > 0 || shot.index > 0) tab(0, reveal, total);
    if (!last) tab(reveal, duration, total + pins.points);
  }
  if (!replay && current?.turn === 1 && shot.index === 0) {
    box(0.2, hit - 0.55, 46, 202, 440, 53, lime, 13);
    text(0.2, hit - 0.55, 65, 229, 'MOVE 1 M IN 4 S    =    1 PT', 26, ink);
  }

  const x = 1516,
    y = 46;
  const judged = !replay && reveal < duration - 0.02;
  box(0, duration, x, y, 358, 141, ink, 0, 1, '\\1a&H05&');
  box(0, duration, x + 135, y + 22, 2, 95, '344657', 0, 2);
  const counter = flight.bowling.times.map((t) => (t === null ? null : hit + t / clip.speed));
  // Orient the diagram as seen by the driver. The four rear pins form the top row.
  let n = 0;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i <= j; i++) {
      const px = x + 68 + (i - j * 0.5) * 27,
        py = y + 106 - j * 24;
      const stop = counter[n++] ?? duration;
      dot(0, stop, px, py, paper);
      if (stop < duration) dot(stop, duration, px, py, lime, true);
    }
  }
  text(
    0,
    Math.min(reveal, duration),
    x + 248,
    y + 34,
    replay ? 'PIN CAM' : 'PINS MOVED',
    23,
    muted,
    'Archivo Black',
    5,
  );
  const changes = [
    0,
    ...counter.filter((t) => t !== null && t > 0 && t < duration).sort((a, b) => a - b),
    duration,
  ];
  for (let i = 0; i < changes.length - 1; i++) {
    const a = changes[i],
      b = Math.min(changes[i + 1], judged ? reveal : duration);
    const score = counter.filter((t) => t !== null && t <= a).length;
    text(a, b, x + 248, y + 87, score + ' / 10', 73, score ? lime : paper, 'Anton', 5);
  }
  if (judged) {
    const strike = pins.points === 10;
    box(reveal, duration, x + 137, y, 221, 141, lime, 0, 2);
    text(reveal, duration, x + 248, y + 33, strike ? 'ALL TEN' : 'SCORE', 24, ink, 'Archivo Black', 5);
    text(
      reveal,
      duration,
      x + 248,
      y + 88,
      strike ? 'STRIKE' : pins.points + ' / 10',
      strike ? 70 : 72,
      ink,
      'Anton',
      5,
    );
  }
  const close = judged && nearMiss(pins);
  if (close) {
    const margin = close.cm ? close.cm : '< 1';
    box(reveal, duration, x, y + 141, 358, 48, ink, 12);
    text(
      reveal,
      duration,
      x + 179,
      y + 165,
      'PIN ' + close.pin + '  •  ' + margin + ' CM SHORT',
      25,
      lime,
      'Archivo Black',
      5,
    );
  }
  if (!replay) {
    box(0, reveal, x, y + 141, 358, 7, '354555');
    const remaining = Math.round(pinClock * 1000);
    box(hit, reveal, x, y + 141, 358, 7, lime, 0, 2, `\\fscx100\\t(0,${remaining},\\fscx0)`);
  }
  if (last && judged) {
    const rows = current.table;
    box(reveal, duration, 46, 46, 354, 56, lime);
    text(
      reveal,
      duration,
      65,
      74,
      current.final ? 'FINAL SCORES' : 'AFTER ROUND ' + (shot.index + 1),
      29,
      ink,
    );
    box(reveal, duration, 46, 102, 354, rows.length * 47 + 13, ink);
    for (const [i, r] of rows.entries()) {
      const center = 131 + i * 47;
      const rank = 1 + rows.findIndex((k) => k.points === r.points);
      const c = rank === 1 ? lime : paper;
      text(reveal, duration, 71, center, rank, 25, muted, 'Archivo Black', 5);
      box(reveal, duration, 96, center - 15, 6, 30, colors[r.vehicle] || lime, 0, 2);
      text(reveal, duration, 116, center, short(r.vehicle), 28, c, 'Archivo Black');
      text(reveal, duration, 377, center, r.points, 33, c, 'Archivo Black', 6);
    }
  }
  return body;
}
