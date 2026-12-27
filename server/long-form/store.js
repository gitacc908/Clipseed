import { racks } from '../../ui/long-form/bowling.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { ROOT } from '../config.js';
import { run } from '../proc.js';
import {
  angles,
  defaults,
  vehicles,
  obstacles,
  newProject,
  shotKey,
  types,
  round,
  total,
} from '../../ui/long-form/model.js';

export const locations = {
  home: process.env.CLIPSEED_LONG_FORM || path.join(ROOT, '.long-form'),
  beam: process.env.CLIPSEED_BEAMNG || path.join(os.homedir(), 'Videos', 'BeamNG'),
  game:
    process.env.CLIPSEED_GAME ||
    path.join(os.homedir(), 'snap/steam/common/.local/share/BeamNG/BeamNG.drive/current'),
  obs: process.env.CLIPSEED_OBS || path.join(os.homedir(), '.config/obs-studio/beamng-control'),
};
export function assert(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
};
export function atomic(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(tmp, data, { flush: true });
  fs.renameSync(tmp, file);
}
const asText = (s, limit = 200) => {
  assert(typeof s === 'string' && s.length <= limit, 'Check the length of the text.');
  return s;
};
const choice = (s, list) => {
  assert(typeof s === 'string' && Object.hasOwn(list, s), 'Unknown production option.');
  return s;
};
const number = (n, min, max) => {
  assert(Number.isFinite(n) && n >= min && n <= max, 'Value must be between ' + min + ' and ' + max + '.');
  return n;
};
export function format(p) {
  assert([30, 60].includes(p.fps), 'Choose 30 or 60 fps.');
  return { fps: p.fps, target: number(p.target, 60, 3600), replay: !!p.replay };
}
export function settings(p) {
  return { ...format(p), angle: choice(p.angle, angles), vehicle: choice(p.vehicle, vehicles) };
}
export function draft(p) {
  assert(Array.isArray(p.chapters) && p.chapters.length > 0 && p.chapters.length <= 40, 'Use 1–40 chapters.');
  const chapters = p.chapters.map((c) => {
    assert(Array.isArray(c.clips) && c.clips.length <= 120, 'Use at most 120 clips per chapter.');
    assert(c.buses == null || [0, 1, 2, 3].includes(c.buses), 'Choose one to three buses or automatic staging.');
    const clips = c.clips.map((k) => {
      const start = number(k.start, 0, 86400),
        end = number(k.end, 0, 86400);
      assert(round(end - start) >= 0.1 && [0.5, 1].includes(k.speed), 'Check clip in and out times and speed.');
      return {
        ref: asText(k.ref),
        start,
        end,
        speed: k.speed,
        offset: number(k.offset ?? 0, -5000, 5000),
        ...(k.audioRef ? { audioRef: asText(k.audioRef), audioStart: number(k.audioStart, 0, 86400) } : {}),
      };
    });
    return {
      name: asText(c.name),
      angle: choice(c.angle, angles),
      vehicle: choice(c.vehicle, vehicles),
      obstacle: choice(c.obstacle, obstacles),
      ...(c.obstacle === 'bowling' ? { pins: choice(c.pins ?? 'drums', racks) } : {}),
      speed: number(c.speed, 10, 50),
      ...(c.buses ? { buses: number(c.buses, 1, 3) } : {}),
      clips,
    };
  });
  assert(total(chapters) <= 7200, 'Limit the edit to two hours.');
  return {
    type: choice(p.type, types),
    name: asText(p.name),
    concept: asText(p.concept, 5000),
    title: asText(p.title, 100),
    description: asText(p.description, 5000),
    tags: asText(p.tags, 500),
    ...format(p),
    chapters,
  };
}

export function bridgeText(text) {
  const [title, ...blocks] = text
    .trim()
    .replaceAll('\r\n', '\n')
    .split(/\n\s*\n/);
  const description = [],
    tags = [];
  for (const block of blocks) {
    if (block.split('\n').every((line) => /^\d+:\d\d(?:\:\d\d)?\s/.test(line))) continue;
    if (block.startsWith('#')) tags.push(block);
    else description.push(block);
  }
  return { title, description: description.join('\n\n'), tags: tags.join(' ') || '#BeamNGDrive' };
}

const idFor = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);
const regular = (f) => fs.lstatSync(f, { throwIfNoEntry: false })?.isFile();
export class Workspace {
  constructor(paths = locations) {
    this.paths = paths;
    this.bridge = path.join(paths.beam, 'Bridge');
    this.recordings = path.join(paths.beam, 'Recordings');
    this.output = path.join(paths.home, 'exports');
    this.cache = path.join(paths.home, 'cache');
    this.file = path.join(paths.home, 'studio.json');
    for (const dir of [this.output, this.cache]) fs.mkdirSync(dir, { recursive: true });
    this.state = read(this.file) ?? {
      settings: defaults,
      templates: [],
      projects: [],
      jobs: [],
      renders: [],
      reports: {},
      thumbs: {},
    };
    for (const job of this.state.jobs) {
      if (job.status === 'running')
        Object.assign(job, { status: 'paused', message: 'Interrupted. Resume from the last verified step.' });
    }
    this.scan();
    this.save();
  }
  save() {
    atomic(this.file, JSON.stringify(this.state));
  }
  add(p, id = randomUUID()) {
    const item = { ...draft(p), id, version: 1, updated: Date.now() };
    // This is a starting preference, never part of a finished movie or template.
    if (item.type === 'beamng' && p.lukeTemplate) item.lukeTemplate = p.lukeTemplate;
    this.state.projects.unshift(item);
    this.save();
    return item;
  }
  project(id) {
    const p = this.state.projects.find((p) => p.id === id);
    assert(p, 'Episode not found.', 404);
    return p;
  }
  update(id, body) {
    const p = this.project(id);
    assert(body.version === p.version, 'This episode changed in another window. Reload before editing.', 409);
    const next = draft(body);
    if (p.youtubePlan && (shotKey(p) !== shotKey(next) || p.title !== next.title)) delete p.youtubePlan;
    Object.assign(p, next, { version: p.version + 1, updated: Date.now() });
    this.save();
    return p;
  }
  scan() {
    const refs = new Map(),
      seen = new Set();
    for (const [group, dir] of [
      ['take', path.join(this.bridge, 'takes')],
      ['obs', this.recordings],
    ]) {
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !/\.(mkv|mp4|mov|webm)$/i.test(entry.name)) continue;
        const file = path.join(dir, entry.name);
        const stat = fs.statSync(file, { throwIfNoEntry: false });
        if (!stat) continue;
        const key = stat.dev + ':' + stat.ino;
        if (seen.has(key)) continue; // The Bridge take names are hard links to OBS originals.
        seen.add(key);
        const ref = idFor(group, entry.name);
        refs.set(ref, {
          ref,
          group,
          name: path.parse(entry.name).name,
          file,
          modified: stat.mtimeMs,
          bytes: stat.size,
          fingerprint: idFor(ref, stat.size, stat.mtimeMs),
        });
      }
    }
    const master = path.join(this.bridge, 'BeamNG-Six-Crash-Challenges.mp4');
    if (regular(master))
      refs.set('bridge', {
        ref: 'bridge',
        file: master,
        name: 'Six crash challenges',
        group: 'master',
        duration: this.state.renders.find((r) => r.ref === 'bridge')?.duration,
        fingerprint: idFor('bridge', fs.statSync(master).mtimeMs),
      });
    for (const r of this.state.renders) {
      if (r.ref === 'bridge') continue;
      const file = path.join(this.output, r.ref, 'episode.mp4');
      if (regular(file)) refs.set(r.ref, { ref: r.ref, file, group: 'master', name: r.name, fingerprint: r.ref });
    }
    this.refs = refs;
  }
  source(ref) {
    const item = this.refs.get(ref);
    assert(item && regular(item.file), 'Footage is offline. Refresh the library or reconnect the drive.', 404);
    return item;
  }
  report(ref) {
    return this.state.reports[this.source(ref).fingerprint];
  }
  library() {
    return [...this.refs.values()]
      .map(({ file, fingerprint, ...item }) => ({ ...item, report: this.state.reports[fingerprint] }))
      .sort((a, b) => b.modified - a.modified);
  }
  // Match by source time, so an imported edit keeps its take name even after reordering.
  bridgeCuts() {
    const original = this.state.renders.find((r) => r.imported);
    if (!original) return {};
    const result = {};
    for (const [i, chapter] of original.snapshot.chapters.entries()) {
      const file = path.join(this.bridge, 'parts', 'cuts' + (i + 1) + '.json');
      let cuts;
      try {
        cuts = read(file);
      } catch {
        continue;
      }
      if (!Array.isArray(cuts) || cuts.length !== chapter.clips.length) continue;
      for (const [j, info] of cuts.entries()) {
        const ref = idFor('take', info.take + '.mkv');
        const source = this.refs.get(ref);
        if (source) result[chapter.clips[j].start] = { ref, name: source.name, start: info.start };
      }
    }
    return result;
  }
  thumbnail(id) {
    return id === 'bridge'
      ? path.join(this.bridge, 'Episode-Thumbnail.jpg')
      : path.join(this.output, id, 'thumbnail.jpg');
  }
  async importBridge() {
    if (!this.refs.has('bridge')) return;
    const txt = path.join(this.bridge, 'Episode-YouTube.txt');
    const raw = regular(txt) ? fs.readFileSync(txt, 'utf8').trim() : '';
    const { title, description, tags } = bridgeText(raw);
    const existing = this.state.projects.find((p) => p.id === 'bridge');
    if (existing) {
      // Older imports put the fourth paragraph (chapters) into hashtags. Only repair
      // exact legacy values once, preserving any subsequent changes to either field.
      const original = this.state.renders.find((r) => r.imported && r.ref === 'bridge');
      const [, first, , timestamps] = raw.split(/\r?\n\r?\n/);
      if (!original || !timestamps || original.snapshot.tags !== timestamps || !/^\d+:\d\d\s/.test(timestamps))
        return;
      if (existing.tags === timestamps || existing.description === first) {
        this.update('bridge', {
          ...existing,
          tags: existing.tags === timestamps ? tags : existing.tags,
          description: existing.description === first ? description : existing.description,
        });
      }
      Object.assign(original.snapshot, { description, tags });
      this.save();
      return;
    }
    const { file } = this.source('bridge');
    let data = '';
    await run(
      {},
      'ffprobe',
      [
        '-v',
        'error',
        '-show_chapters',
        '-show_entries',
        'stream=codec_type,width,height,r_frame_rate:format=duration',
        '-of',
        'json',
        file,
      ],
      (line) => (data += line),
      30000,
    );
    const { chapters, format, streams } = JSON.parse(data);
    const video = streams.find((s) => s.codec_type === 'video');
    const p = newProject('', defaults);
    Object.assign(p, {
      name: 'Six crash challenges',
      title: title || 'Six crash challenges | BeamNG.drive',
      concept: description.split('\n\n')[0] || 'Six crash challenges',
      description,
      tags,
    });
    const markers = chapters?.length ? chapters : [{ start_time: 0, end_time: format.duration }];
    p.chapters = markers.map((c, i) => {
      const start = Number(c.start_time),
        end = Number(c.end_time);
      const cuts = read(path.join(this.bridge, 'parts', 'cuts' + (i + 1) + '.json')) ?? [];
      // Retain the original edit points AND final sound mix. Each cut can be replaced with a raw take.
      const clips = cuts.map((k) => ({
        ref: 'bridge',
        start: round(start + k.timeline),
        end: round(start + k.timeline + (k.end - k.start) / k.speed),
        speed: 1,
        offset: 0,
      }));
      if (!clips.length || total([{ clips }]) !== round(end - start))
        clips.splice(0, clips.length, { ref: 'bridge', start, end, speed: 1, offset: 0 });
      return { ...p.chapters[i % 6], name: c.tags?.title || 'Chapter ' + (i + 1), clips };
    });
    assert(
      video && Math.abs(total(p.chapters) - Number(format.duration)) < 0.1,
      'Bridge chapter timing does not match the master.',
    );
    const snapshot = draft(p);
    this.source('bridge').duration = Number(format.duration);
    this.state.renders.push({
      ref: 'bridge',
      project: 'bridge',
      name: p.name,
      created: fs.statSync(file).mtimeMs,
      duration: Number(format.duration),
      width: video.width,
      height: video.height,
      snapshot,
      imported: true,
    });
    if (regular(this.thumbnail('bridge'))) this.state.thumbs.bridge = 'bridge';
    this.add(p, 'bridge');
  }
}
