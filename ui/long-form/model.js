import { bowler, bowlingPlan } from './bowling.js';
import { shots as bridgeShots, seconds } from '../beamng/episode.js';

// Shared by the editor, the BeamNG director and FFmpeg. Source times are seconds.
export const vehicles = {
  pickup: 'D-Series pickup',
  covet: 'Covet hatchback',
  van: 'H-Series van',
  scintilla: 'Scintilla',
  pigeon: 'Pigeon',
  citybus: 'City bus',
  dumptruck: 'Dump truck',
  us_semi: 'T83s hauler',
};
export const obstacles = {
  seesaw: 'Tipping bridge',
  camper: 'Camper crossing',
  wall: 'Block wall',
  bus: 'Bus jump',
  duel: 'Head to head',
  heavy: 'Heavy metal',
  bowling: 'Car bowling',
};
export const angles = {
  chase: 'Chase',
  side: 'Trackside',
  high: 'Overhead',
  low: 'Low front',
  front: 'Wide front',
};
export const defaults = { fps: 60, target: 540, angle: 'chase', vehicle: 'pickup', replay: true };
export const types = { beamng: 'BeamNG.drive' };
export const round = (n) => Math.round(n * 1000) / 1000;
export const length = (clip) => round(seconds({ from: clip.start, to: clip.end, speed: clip.speed }));
export const total = (chapters) => round(chapters.flatMap((c) => c.clips).reduce((sum, c) => sum + length(c), 0));
export function timeline(chapters) {
  let start = 0;
  return chapters.map((c) => {
    const duration = total([c]);
    const part = { ...c, start, duration, end: round(start + duration) };
    start = part.end;
    return part;
  });
}
export function stamp(s) {
  return [Math.floor(s / 60), Math.floor(s % 60)].map((n) => String(n).padStart(2, '0')).join(':');
}
// Clips may be added after approval. Changes to the premise or staging invalidate the plan.
export const shotKey = (p) =>
  JSON.stringify([
    p.concept,
    p.chapters.map((c) => [
      c.name,
      c.obstacle,
      c.vehicle,
      c.speed,
      c.buses,
      c.angle,
      ...(c.obstacle === 'bowling' ? [c.pins || 'drums'] : []),
    ]),
  ]);
export function youtube(p) {
  const chapters = timeline(p.chapters)
    .filter((c) => c.duration)
    .map((c) => stamp(c.start) + ' ' + c.name);
  return [p.title, p.description, chapters.join('\n'), p.tags].filter(Boolean).join('\n\n');
}
export function chapter(settings, obstacle, index = 0) {
  const angle = Object.keys(angles);
  return {
    name: obstacles[obstacle],
    obstacle,
    vehicle: settings.vehicle,
    angle: angle[(angle.indexOf(settings.angle) + index) % angle.length],
    speed: [23, 25, 31, 36, 22, 32][index % 6],
    clips: [],
  };
}

// Use the original five-shot camera plan with episode-length coverage.
export function bridgePlan(settings) {
  return bridgeShots.map((shot, i) => ({
    ...chapter(settings, 'seesaw', i),
    name: i < 3 ? shot.name : i === 3 ? 'T83s hauler' : 'Hauler from above',
    vehicle: ['covet', 'van', 'pickup', 'us_semi', 'us_semi'][i],
    angle: ['chase', 'side', 'low', 'front', 'high'][i],
  }));
}

// Local shot presets. Explicit nouns narrow the line-up, otherwise run the six challenges.
export function plan(concept, settings = defaults) {
  if (/\bbowling\b/i.test(concept)) return bowlingPlan(settings, chapter);
  const match = (terms) => Object.keys(terms).filter((k) => terms[k].test(concept));
  const cars = match({
    pickup: /pickup|d-series/i,
    covet: /covet|hatch/i,
    van: /\bvan|h-series/i,
    scintilla: /supercar|scintilla/i,
    pigeon: /pigeon|three.wheel/i,
    citybus: /city ?bus|bus (?:vs|against|crash)/i,
    dumptruck: /dump ?truck/i,
    us_semi: /hauler|semi.truck|t83/i,
  });
  const challenges = match({
    seesaw: /bridge|seesaw/i,
    camper: /camper|caravan/i,
    wall: /wall/i,
    bus: /jump|ramp|\bbus(?:es)?\b/i,
    duel: /head.to.head|duel|collision/i,
    heavy: /heavy|crusher/i,
  });
  const line = cars.length
    ? cars
    : [settings.vehicle, 'pigeon', 'scintilla', 'pickup', 'citybus', 'dumptruck'];
  const stages = challenges.length ? challenges : Object.keys(obstacles).filter((k) => k !== 'bowling');
  return Array.from({ length: Math.max(6, line.length) }, (_, i) => {
    const obstacle = stages[i % stages.length],
      vehicle = line[i % line.length];
    const part = chapter({ ...settings, vehicle }, obstacle, i);
    if (obstacle === 'bus' && stages.length === 1) {
      const count = concept.match(/\b(one|two|three|[123])\s+bus(?:es)?\b/i)?.[1].toLowerCase();
      const max = { one: 1, two: 2, three: 3 }[count] || Number(count) || 3;
      part.buses = Math.min(max, 1 + Math.floor((i * max) / Math.max(6, line.length)));
      part.speed = 22 + i * 3;
      part.name =
        'Bus jump · ' + part.buses + (part.buses === 1 ? ' bus' : ' buses') + ' · ' + part.speed + ' m/s';
    } else if (stages.length < 6) part.name += ' · ' + vehicles[vehicle] + ' ' + part.speed + ' m/s';
    return part;
  });
}
// Both the confirmation and the Lua pilot use this setup. A single staged take
// always uses the selected camera and speed. Full productions vary the passes.
export function setupFor(c, pass = 0) {
  const views = Object.keys(angles);
  if (c.obstacle === 'bowling') {
    return {
      vehicle: bowler(c, pass),
      obstacle: 'bowling',
      pins: c.pins || 'drums',
      buses: 0,
      angle: views[(views.indexOf(c.angle) + pass) % views.length],
      speed: c.speed,
    };
  }
  return {
    vehicle: c.vehicle,
    obstacle: c.obstacle,
    buses: c.obstacle === 'bus' ? c.buses || 1 + (pass % 3) : 0,
    angle: views[(views.indexOf(c.angle) + pass) % views.length],
    // A second pass with the same camera uses a different launch speed.
    speed:
      c.speed + (c.speed > 41 ? -1 : 1) * (2 * (pass % views.length) + (Math.floor(pass / views.length) % 2)),
  };
}

// Existing cuts count toward the whole target. Split the remaining time among
// short chapters, reserving a usable opening shot for every empty chapter.
export function targets(p) {
  const current = p.chapters.map((c) => total([c]));
  // 540 is the center of the default 8–10 minute range. A complete episode
  // already in that range, including the first Bridge edit, needs no filler.
  if (p.target === 540 && current.every(Boolean) && total(p.chapters) >= 480) return current;
  const goal = p.target / current.length;
  const floor = current.map((s) => s || Math.min(6, goal));
  const deficit = floor.map((s) => Math.max(0, goal - s));
  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const factor = sum(deficit) ? Math.max(0, p.target - sum(floor)) / sum(deficit) : 0;
  return floor.map((s, i) => round(s + factor * deficit[i]));
}
export function takesFor(c, goal, includeReplays) {
  const result = [];
  let remaining = round(goal - total([c]));
  let pass = c.clips.filter((k) => k.speed === 1).length;
  // Distribute a full rack across the roster. Otherwise a ten-minute target
  // gives the first two cars extra turns. Keep the count stable on resume.
  if (c.obstacle === 'bowling' && !includeReplays) {
    const turns = Math.ceil(goal / (17 * 6)) * 6;
    const left = turns - pass;
    if (left > 0 && remaining / left >= 8 && remaining / left <= 17) {
      for (let i = left; i > 0; i--) {
        const seconds = round(remaining / i);
        result.push({ pass: pass++, seconds, replay: false });
        remaining = round(remaining - seconds);
      }
      return result;
    }
  }
  while (remaining >= 0.5) {
    const replay = includeReplays && pass % 3 === 2 && remaining >= 20;
    const usable = round(remaining - (replay ? 8 : 0));
    const seconds = usable > 14 && usable < 20 ? round(usable / 2) : Math.min(14, usable);
    result.push({ pass, seconds, replay });
    remaining = round(usable - seconds);
    pass++;
  }
  return result;
}
export function shootList(p) {
  return targets(p).flatMap((goal, index) =>
    takesFor(p.chapters[index], goal, p.replay).map((take) => ({ ...take, index })),
  );
}
export function audible(report) {
  return Number.isFinite(report?.peak) && report.peak >= -55;
}

// Use the same source and sync checks in the browser and before encoding.
export function reviewEdit(p, library, allowEmpty = false) {
  const sources = new Map(library.map((r) => [r.ref, r]));
  const issues = [];
  p.chapters.forEach((c, index) => {
    function issue(message, cut = -1, warning = false) {
      issues.push({ index, cut, warning, message });
    }
    if (!c.name.trim()) issue('Name this chapter.');
    if (!allowEmpty && !c.clips.length) issue('Add footage to this chapter.');
    c.clips.forEach((k, i) => {
      const video = sources.get(k.ref);
      const audio = sources.get(k.audioRef || k.ref);
      const sound = k.audioRef ? k.audioStart : k.start;
      if (!video || !audio) return issue('Reconnect the missing ' + (!video ? 'video' : 'sound') + ' source.', i);
      if (video.report && !video.report.duration) return issue('This recording is unreadable.', i);
      if (k.end > (video.report?.duration ?? video.duration)) return issue('Out point exceeds the recording.', i);
      if (audio.report && !audible(audio.report))
        return issue('Silent or missing sound. Choose a sound take.', i);
      if (round(sound + k.end - k.start) > (audio.report?.duration ?? audio.duration) + 0.05)
        return issue('Sound ends too early. Adjust Sound in or choose a longer take.', i);
      if (Math.abs(k.offset) >= length(k) * 1000) return issue('The offset moves all audio outside this cut.', i);
      if (video.report?.frozen) issue('Frozen frames detected in this source. Check the cut.', i, true);
      if (audio.report?.silence >= 5) issue('Long audio gap in this source. Check the cut.', i, true);
    });
  });
  return issues;
}

export function newProject(concept, settings, template) {
  const text = concept.trim();
  const chapters = template ? structuredClone(template.chapters) : plan(text, settings);
  const name = text.slice(0, 80) || 'Untitled episode';
  const bowling = !template && chapters.every((c) => c.obstacle === 'bowling');
  return {
    type: 'beamng',
    ...(settings.lukeTemplate ? { lukeTemplate: settings.lukeTemplate } : {}),
    name,
    concept: text,
    chapters,
    fps: template?.fps ?? settings.fps,
    // Six 14-second turns per rack. Contact is already filmed in slow motion.
    target: bowling && settings.target === defaults.target ? 504 : (template?.target ?? settings.target),
    replay: bowling ? false : (template?.replay ?? settings.replay),
    title: name + ' | BeamNG.drive',
    description: [text, 'Filmed on the West Coast, USA drag strip in BeamNG.drive.']
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 5000),
    tags: '#BeamNGDrive #CrashTest',
  };
}
export function highlight(ref, report, seconds, replay) {
  const duration = report.duration;
  const span = Math.min(seconds, duration - 0.6);
  if (span < 0.5) throw Error('Recording is too short to trim.');
  const mark = Math.min(duration - 0.3, Math.max(0.3, report.moment ?? duration / 2));
  const lead = report.flight?.bowling ? Math.max(0.35, Math.min(span * 0.46, span - 6.2)) : span * 0.55;
  const start = round(Math.max(0.3, Math.min(duration - span - 0.3, mark - lead)));
  const clip = { ref, start, end: round(start + span), speed: 1, offset: 0 };
  if (!replay) return [clip];
  const replayStart = Math.max(start, round(Math.min(mark - 1.5, clip.end - 4)));
  return [clip, { ...clip, start: replayStart, end: Math.min(clip.end, round(replayStart + 4)), speed: 0.5 }];
}
