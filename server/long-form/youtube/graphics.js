import path from 'node:path';
import { ROOT } from '../../config.js';
import { atomic } from '../store.js';
import { clean, timecode } from './io.js';
import { bowlingCards, bowlingOverlay } from './scoreboard.js';
import { vehicles } from '../../../ui/long-form/model.js';

// A named subtitle style and plain text only. User text never enters a filter or ASS instruction.
const text = (t) => clean(t, 100).replace(/[{}\\]/g, '');
const ts = (t) => timecode(t, true).slice(0, -1).replace(',', '.').replace(/^0/, '');
const header = (w, h) => `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Vehicle,Anton,56,&H00FFFFFF,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,1,0,3,12,0,7,56,56,54,1
Style: Status,Archivo Black,39,&H0032FFE2,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,1,0,3,11,0,3,56,56,66,1
Style: Info,Archivo Black,33,&H0032FFE2,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,1,0,3,11,0,9,56,56,62,1
Style: Verdict,Archivo Black,48,&H0032FFE2,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,1,0,3,14,0,2,65,65,76,1
Style: Caption,Archivo Black,68,&H00FFFFFF,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,0,0,1,3,2,8,70,132,1330,1
Style: Attempt,Archivo Black,46,&H00FFFFFF,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,1,0,1,1,0,8,80,140,1330,1
Style: Reading,Anton,112,&H0032FFE2,&H00FFFFFF,&H0019120E,&H100E1017,0,0,0,0,100,100,2,0,1,2,0,8,80,140,1400,1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
`;
const row = (style, a, b, t) =>
  b <= a + 0.035 ? '' : `Dialogue: 0,${ts(a)},${ts(b)},${style},,0,0,0,,{\\fad(80,105)}${text(t)}\n`;
const filterPath = (file) => file.replaceAll('\\', '/').replaceAll(':', '\\:').replaceAll("'", "'\\\\\\''");
export const subtitles = (file) =>
  "ass=filename='" + filterPath(file) + "':fontsdir='" + filterPath(path.join(ROOT, 'public/fonts')) + "'";
// Display only evidence visible in this edit. Replays and a short cold open
// cannot enter the count, and a later result must never appear in an earlier cut.
export function racePlan(p, story, teaser) {
  const compare =
    story?.keys.includes('wall') &&
    story?.bus &&
    /\b(?:lowest|less|slowest|lower|least)\b.{0,32}\bspeed\b/i.test(p.concept + ' ' + p.title);
  const speed = (x) => (x.uncertain ? 'CHECK REPLAY' : x.passed ? x.minSuccessfulKmh + ' KM/H' : 'NO PASS');
  const route = (x) => (x.buses ? 'JUMP' : 'WALL');
  const cards = story?.keys.includes('bowling') ? bowlingCards(p, story) : [];
  let clipNumber = 0;
  return p.chapters.flatMap((chapter, index) => {
    let seen = 0;
    const group = story?.results.filter((r) => r.chapter === index) || [];
    const stats = group.length === 1 && group[0].attempts > 1 ? group[0] : null;
    const other =
      compare &&
      stats &&
      story.results.find(
        (r) => r.chapter < index && r.vehicle === stats.vehicle && Boolean(r.buses) !== Boolean(stats.buses),
      );
    return chapter.clips.map((clip, k) => {
      const first = Boolean(teaser || story?.teaser) && index === 0 && k === 0;
      const shot = { chapter, index, count: p.chapters.length, teaser: first };
      const card = cards[clipNumber++];
      if (card) shot.card = card;
      if (first) {
        if (compare) shot.lead = 'OVER OR THROUGH?';
        return shot;
      }
      const current = story?.chapters[index].events[k];
      if (!stats || !current?.facts || current.replay) return shot;
      const n = ++seen;
      shot.pass = n + ' / ' + stats.attempts;
      if (compare && n === 1)
        shot.rule = stats.buses
          ? 'CLEAR THE BUS   •   STAY UPRIGHT   •   MISS THE WALL'
          : 'BREAK THROUGH   •   LOWEST SPEED WINS';
      if (n === stats.attempts) {
        const result = route(stats) + '   ' + speed(stats);
        shot.summary = other
          ? route(other) + '   ' + speed(other) + '      /      ' + result
          : stats.passed && !stats.uncertain
            ? 'LOWEST PASS    ' + speed(stats)
            : result;
      }
      return shot;
    });
  });
}
export function raceOverlay(file, clip, shot, duration, facts) {
  const replay = clip.speed === 0.5;
  const car = facts?.car || vehicles[shot.chapter.vehicle];
  const title = replay
    ? 'SLOW MOTION'
    : facts?.car
      ? car + '   /   ' + (facts.buses ? facts.buses + (facts.buses === 1 ? ' BUS' : ' BUSES') : 'WALL')
      : shot.chapter.name;
  let body = header(1920, 1080);
  if (facts?.bowling) {
    const overlay = bowlingOverlay(shot, duration, clip, facts);
    if (!overlay) return '';
    atomic(file, body + overlay);
    return subtitles(file);
  }
  if (shot.teaser) {
    if (!shot.lead) return '';
    body += row('Verdict', 0.02, duration, shot.lead);
    atomic(file, body);
    return subtitles(file);
  }
  const hold = shot.pass ? Math.min(5.25, duration) : Math.min(3.35, duration);
  body += row('Vehicle', 0, hold, clean(title, 32).toUpperCase());
  if (shot.rule) body += row('Verdict', 0.15, Math.min(4.3, duration), shot.rule);
  body += row(
    'Info',
    0,
    hold,
    (shot.pass ? 'PASS ' + shot.pass : 'ROUND ' + (shot.index + 1) + ' / ' + shot.count) +
      (facts?.entry ? '    ' + facts.entry + ' KM/H' : ''),
  );
  if (!replay && facts?.result && facts.show >= clip.start && facts.show < clip.end - 0.65) {
    const show = Math.max(0.1, facts.show - clip.start);
    const end = shot.summary && duration - show > 2.8 ? Math.max(show + 1.3, duration - 3.15) : duration;
    body += row('Status', show, end, facts.result.toUpperCase());
    if (shot.summary) body += row('Verdict', end, duration, shot.summary);
  }
  atomic(file, body);
  return subtitles(file);
}
export function shortOverlay(dir, cues, choice) {
  const { start, end, attempts = [], leadLength = 0 } = choice;
  let body =
    header(1080, 1920) +
    cues
      .map(([a, b, line]) => row('Caption', Math.max(0, a - start), Math.min(end - start, b - start), line))
      .join('');
  // On a game-sound Short the lower caption band is free for measured
  // approach speeds. Keep it clear of the picture and of any inserted lead.
  if (!cues.length && choice.source === 'telemetry') {
    for (const [i, attempt] of attempts.entries()) {
      const from = Math.max(leadLength, attempt.start - start);
      const to = Math.min(end, attempts[i + 1]?.start ?? end) - start;
      const show = Math.min(to, Math.max(from, attempt.show - start));
      const speed = attempt.entry + ' KM/H';
      const count = 'TRY ' + (i + 1) + ' OF ' + attempts.length;
      body += row('Attempt', from, show, attempt.vehicle.toUpperCase() + '   /   ' + count);
      body += row('Reading', from, show, speed);
      body += row('Attempt', show, to, count + '   /   ' + speed);
      body += row('Reading', show, to, attempt.result.toUpperCase());
    }
  }
  const file = path.join(dir, 'captions.ass');
  atomic(file, body);
  return subtitles(file);
}
