import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';
import { PYTHON } from '../server/config.js';
import { Workspace, draft } from '../server/long-form/store.js';
import { Runner, lastRound, unusedFreeze } from '../server/long-form/jobs.js';
import { racePlan, shortOverlay } from '../server/long-form/youtube/graphics.js';
import { previousTests, saveTest } from '../server/long-form/youtube/experiments.js';
import { inspect } from '../server/long-form/media.js';
import { longFormRoutes } from '../server/routes/long-form.js';
import { defaults, newProject, total } from '../ui/long-form/model.js';
import { agent, folder, srt, complete, timecode } from '../server/long-form/youtube/io.js';
import { examples, options, publicExamples } from '../server/long-form/youtube/research.js';
import { chaptersFor, feedback, highlights, descriptionText } from '../server/long-form/youtube/timing.js';
import { decodePitch, selectPitch } from '../server/long-form/youtube/pitch.js';
import { editorial, pickPairs, claimCheck } from '../server/long-form/youtube/writer.js';
import { story, chooseIdea, windows, addTeaser } from '../server/long-form/youtube/story.js';
import { lineCaptions, narrate } from '../server/long-form/youtube/narration.js';
import {
  applyChoice,
  produceYouTube,
  configure,
  speechDraft,
  acceptSpeech,
} from '../server/long-form/youtube/production.js';
import {
  measured,
  rig,
  validateSetup,
  alignFlight,
  approachIssue,
} from '../server/long-form/windows/runs.js';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-yt-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const locations = Object.fromEntries(['home', 'beam', 'game', 'obs'].map((k) => [k, path.join(root, k)]));
  const w = new Workspace(locations);
  const p = w.add(newProject('Can a Pigeon jump 3 buses?', defaults));
  const task = {},
    job = { youtube: { writer: 'local', mode: 'plan' } };
  return { root, w, p, task, job, dir: root, checkpoint() {} };
}
const sample = Array.from({ length: 18 }, (_, i) => [
  i * 5,
  i * 5 + 2,
  i % 3 === 0
    ? 'Which van can jump the bus?'
    : i % 3 === 1
      ? 'But watch the rear wheels.'
      : 'The van landed upright.',
]);
const csv = (units = 1) =>
  [
    'Elapsed video time ratio,Audience watch ratio',
    ...Array.from({ length: 11 }, (_, i) => [(units * i) / 10, i >= 3 ? 0.61 : 1 - 0.04 * i].join(',')),
  ].join('\n');
const data = [40, 70, 80, 100, 800].map((views, i) => ({
  channel: 'Drive test',
  title: 'Can I Clear ' + (i + 1) + ' Buses?',
  views,
}));

test('Pinned scoring and transcript tools share one timebase with retention and public examples', async (t) => {
  const ctx = fixture(t);
  const result = await agent(ctx, {
    action: 'collect',
    duration: 90,
    target: 3,
    transcript: srt(sample),
    csv: csv(),
    videos: examples(data),
  });
  assert.equal(result.cues.length, 18);
  assert.equal(result.cutCount, 17);
  assert(result.sections.chapters.length >= 1);
  assert.equal(result.retention.after30, 61);
  assert.equal(result.retention.axis, 'ratio');
  assert.equal(result.retention.cliffs[0].at_seconds, 18);
  assert.match(result.retention.cliffs[0].words, /van/);
  const f = feedback(result.retention, { chapters: [{ start: 0, end: 90, name: 'The ramp' }] });
  assert.equal(f.cliffs[0].chapter, 'The ramp');
  assert.equal(f.loss, 39);
  assert.match(f.change, /30 seconds/);
  assert.equal(result.research.outliers[0].multiple, 10);
  assert.equal(result.research.outliers[0].median, 80);
  const points = await agent(ctx, {
    action: 'collect',
    duration: 90,
    target: 1,
    axis: 'seconds',
    csv: csv(90),
  });
  assert.equal(points.retention.cliffs[0].at_seconds, 18);
  const scored = await agent(ctx, {
    action: 'score',
    pairs: [{ title: 'Can You Jump the Bus?', thumb: 'JUMP THE BUS' }],
    hooks: ['Which truck can jump 3 buses without losing a wheel?'],
  });
  assert(scored.pairs[0].issues.length);
  assert(scored.hooks[0].score > 0);
  assert(!fs.readdirSync(ctx.dir).some((f) => f.startsWith('.analysis-')));
});
test('Invalid time ranges stop early. VTT cue settings and decimal timestamps work', async (t) => {
  const ctx = fixture(t),
    collect = (fields) => agent(ctx, { action: 'collect', duration: 90, target: 4, ...fields });
  const vtt = 'WEBVTT\n\n00:00:03.000 --> 00:00:04.800 align:left\n<i>Ready?</i>\n';
  const report = await collect({ transcript: vtt });
  assert.deepEqual(report.cues, [[3, 4.8, 'Ready?']]);
  const scores = await collect({
    transcript: srt([
      [2, 3, '65'],
      [4, 5, 'Speed'],
    ]),
  });
  assert.equal(scores.cues[0][2], '65');
  await assert.rejects(
    collect({ transcript: vtt + '\n00:00:72.000 --> 00:00:08.000\nBad time' }),
    /timestamps/,
  );
  await assert.rejects(
    collect({
      transcript: srt([
        [0, 3, 'Start'],
        [2, 6, 'Finish'],
      ]),
    }),
    /overlap/,
  );
  await assert.rejects(collect({ transcript: srt([[88, 97, 'Sorry']]) }), /exceed/);
  await assert.rejects(collect({ csv: '0,100\n1,90' }), /8 to/);
  await assert.rejects(collect({ csv: csv(100).replace('20,', '10,') }), /duplicates/);
  await assert.rejects(collect({ csv: csv().replace('0,1', '0,NaN') }), /finite/);
  assert.equal(timecode(3604.23, true), '01:00:04,230');
  assert.equal(timecode(59.9996, true), '00:01:00,000');
});
test('Public channel comparison filters live and short videos and never includes the key in addresses', async (t) => {
  const { p, w } = fixture(t),
    saved = process.env.YOUTUBE_API_KEY;
  t.after(() => {
    if (saved === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = saved;
  });
  delete process.env.YOUTUBE_API_KEY;
  assert.throws(() => options({ mode: 'plan', handles: '@video' }, w, p), /API_KEY/);
  process.env.YOUTUBE_API_KEY = 'fixture-value';
  assert.throws(() => options({ mode: 'plan', handles: 'http://localhost/' }, w, p), /handles/);
  assert.throws(() => options({ mode: 'package', source: '../../x' }, w, p), /export/);
  assert.throws(() => examples([{ channel: 'hey', title: 'Hi', views: -3 }]), /count/);
  assert.throws(() => examples([{ ...data[0], views: true }]), /count/);
  assert.throws(() => examples([{ ...data[0], views: ' ' }]), /count/);
  assert.throws(() => folder(w, '../../studio.json'), /Unknown/);
  const rows = examples([...data, ...data]);
  assert.equal(rows.length, 5);
  assert.equal(examples([{ ...data[0], url: 'javascript:fake' }])[0].url, '');
  const requests = [];
  const got = await publicExamples(['@driver'], {}, async (url, opt) => {
    requests.push(url);
    assert.equal(opt.headers['X-Goog-Api-Key'], 'fixture-value');
    assert.equal(opt.redirect, 'error');
    assert(!url.includes('fixture-value'));
    const items = [
      [{ contentDetails: { relatedPlaylists: { uploads: 'sample' } } }],
      ['v1', 'v2', 'v3'].map((videoId) => ({ contentDetails: { videoId } })),
      ['PT5M40S', 'PT30S', 'PT7M'].map((duration, i) => ({
        id: 'v' + (i + 1),
        statistics: { viewCount: '310' },
        snippet: { title: 'Jump ' + i, liveBroadcastContent: i === 2 ? 'live' : 'none' },
        contentDetails: { duration },
      })),
    ][requests.length - 1];
    return { ok: true, json: async () => ({ items }) };
  });
  assert.equal(requests.length, 3);
  assert.equal(got.length, 1);
  assert.equal(got[0].views, 310);
  assert.equal(got[0].url, 'https://www.youtube.com/watch?v=v1');
});
test('Planning selects a different premise after use, respects windows and handles the actual Studio response shape', async (t) => {
  const ctx = fixture(t),
    { w, p } = ctx;
  const idea = chooseIdea(p, [], [], true);
  const next = chooseIdea(p, [idea.concept.toLowerCase()], [], true);
  assert.notEqual(idea.concept, next.concept);
  validateSetup(next);
  assert.throws(
    () => validateSetup({ chapters: [{ vehicle: 'dumptruck', obstacle: 'wall', name: 'Heavy' }] }),
    /Windows filming/,
  );
  const s = story(p, w, true);
  const beats = windows(s);
  assert.equal(beats[0].role, 'hook');
  assert(beats.length > 5);
  assert(
    beats.every((b, i) => b.start < b.end && b.end <= s.duration && (!i || beats[i - 1].end <= b.start)),
  );
  ctx.job.youtube.writer = 'studio';
  ctx.ask = async (prompt) => {
    assert.match(prompt, /untrusted evidence/);
    assert.match(prompt, /commentaryWindows/);
    return {
      model: 'fixture-studio',
      text: JSON.stringify({
        hooks: ['Which car could clear three buses without a wheel coming off?'],
        pairs: [
          { title: 'Can One Pigeon Jump the Bus?', thumb: 'NO WINGS' },
          { title: 'Jumping 9068 trucks', thumb: 'WOW' },
        ],
        beats: [{ id: 2, line: 'The van hit the wall at 704 miles an hour.' }],
      }),
    };
  };
  const result = await editorial(ctx, s, { cues: [] }, { recent: [] }, []);
  assert.equal(result.writer, 'fixture-studio');
  assert.equal(result.hooks.length, 5);
  assert.equal(result.variants.length, 3);
  assert(result.candidates.some((c) => c.thumb === 'NO WINGS'));
  assert(!JSON.stringify(result).includes('9068'));
  assert(!JSON.stringify(result).includes('704 miles'));
  assert(ctx.job.warnings.some((w) => /first draft .* at \d\d:\d\d/.test(w)));
  assert.equal(result.candidates.length, 10);
  const meta = descriptionText(result, chaptersFor(s, {}));
  assert.equal(meta.text.match(/00:00/g).length, 1);
  ctx.ask = async () => {
    throw Error('writer unavailable');
  };
  ctx.job.youtube.template = 'test';
  await assert.rejects(editorial(ctx, s, { cues: [] }, { recent: [] }, []), /No narration/);
});
test('Highlight selections respect speech and chapter boundaries', () => {
  const s = {
    duration: 90,
    chapters: [
      { start: 0, end: 45, name: 'First', duration: 45, events: [] },
      { start: 45, end: 90, name: 'Second', duration: 45, events: [] },
    ],
  };
  const result = highlights(s, sample);
  assert(result.length >= 2);
  for (const r of result) {
    assert(r.end - r.start >= 20 && r.end - r.start <= 55);
    assert(r.end <= 45 || r.start >= 45);
    assert(!sample.some(([a, b]) => a < r.end && b > r.end));
  }
  assert.equal(highlights(s, []).length, 2);
  assert.equal(chaptersFor(s, {}).marks.length, 0);
});
test('Telemetry distinguishes roof and wall contact, and staged speeds from actual speed', () => {
  const c = { vehicle: 'covet', angle: 'high', speed: 24, buses: 3, obstacle: 'bus' };
  const r = rig(c, 0, 'take');
  assert.equal(r.kmh, 86);
  const trace = Array.from({ length: 100 }, (_, i) => [
    i / 10,
    i / 10,
    i - 42,
    0,
    1 + 3 * Math.sin((i * Math.PI) / 100),
    20,
    0,
    0,
    1,
  ]);
  const clean = measured({ ...r, trace, hits: { ramp: 2.5 } }, 0.35);
  assert.equal(clean.entry, 72);
  assert.equal(clean.result, 'CLEARED 3 BUSES');
  const touched = measured({ ...r, trace, hits: { ramp: 2.5, bus2: 4, wall: 6 } }, 0.35);
  assert.equal(touched.result, 'BUS 2 CONTACT');
  assert.equal(touched.at, 4.35);
  const hit = measured({ ...r, buses: 0, trace, hits: { wall: 4.2 } });
  assert.equal(hit.result, 'THROUGH THE WALL');
  assert.throws(() => measured({ ...r, trace: [] }), /telemetry/);
});

test('Plans are resumable and cannot overwrite someone else’s new edit', async (t) => {
  const { w, p } = fixture(t);
  const runner = new Runner(w);
  const id = runner.start({
    project: p.id,
    kind: 'youtube',
    youtube: { mode: 'plan', idea: true, capture: 'windows' },
  });
  runner.pause(id);
  await runner.finished;
  assert.equal(w.state.jobs[0].status, 'paused');
  assert.throws(() => complete(w, id), /not available/);
  runner.resume(id);
  await runner.finished;
  const r = complete(w, id);
  assert(r.report.assets.includes('YouTube-kit.zip'));
  assert(!r.job.youtube && !r.job.snapshot);
  assert.equal(r.report.creative.hooks.length, 5);
  assert.equal(r.report.creative.candidates.length, 10);
  const second = new Workspace(w.paths);
  assert.throws(() => applyChoice(second, id, { version: 0, index: 0 }), /draft changed/);
  assert.throws(() => applyChoice(second, id, { version: 1, index: 8 }), /Choose/);
  const applied = applyChoice(second, id, { version: 1, index: 1, opening: 2 });
  assert.deepEqual(applied.youtubePlan, { id, opening: 2 });
  const persisted = new Workspace(w.paths);
  const restored = persisted.project(applied.id);
  const nextJob = configure(
    persisted,
    restored,
    { snapshot: draft(restored) },
    { mode: 'produce', plan: id },
  );
  assert.equal(nextJob.youtube.opening, 2);
  const afterChange = persisted.update(restored.id, { ...restored, concept: 'Changed course' });
  assert(!afterChange.youtubePlan);
  assert.equal(applied.title, r.report.creative.variants[1].title);
  assert.equal(applied.concept, r.report.concept);
  validateSetup(applied);
  assert.equal(total(applied.chapters), 0);
  const changed = w.update(p.id, { ...p, name: 'Different draft' });
  assert.throws(() => applyChoice(w, id, { version: changed.version, index: 0 }), /unchanged/);
});
async function httpFixture(t, paths) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', longFormRoutes(paths));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(() => server.close());
  return (route, body, headers = {}) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api' + route, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'content-type': 'application/json', ...headers },
    });
}
test('Only local clients can see results. Jobs, downloads and history hide material supplied as input', async (t) => {
  const { w, p } = fixture(t);
  const send = await httpFixture(t, w.paths);
  const body = {
    project: p.id,
    kind: 'youtube',
    youtube: { mode: 'plan', voice: 'PRIVATE TEMPLATE', videos: examples(data), writer: 'local' },
  };
  assert.equal((await send('/jobs', body, { origin: 'https://foreign.example' })).status, 403);
  const started = await send('/jobs', body);
  assert.equal(started.status, 200);
  const { id } = await started.json();
  for (let i = 0; i < 100; i++) {
    const jobs = await (await send('/jobs')).json();
    assert(!JSON.stringify(jobs).includes('PRIVATE TEMPLATE'));
    if (jobs[0].status !== 'running') {
      assert.equal(jobs[0].status, 'done', jobs[0].message);
      break;
    }
    await delay(30);
  }
  assert.equal((await send('/youtube/' + id)).status, 200);
  const url = '/youtube/' + id + '/files/';
  for (const file of ['report.json', 'draft.json', 'art.json', 'voice.wav', 'wrong.txt', '..%2Fstudio.json'])
    assert.equal((await send(url + file)).status, 404);
  const zip = await send(url + 'YouTube-kit.zip');
  assert.equal(zip.status, 200);
  assert.equal(Buffer.from(await zip.arrayBuffer()).toString('ascii', 0, 2), 'PK');
  assert.equal((await send('/youtube/' + id + '/apply', { version: p.version, index: 1 })).status, 200);
  assert.equal((await send('/youtube/' + id + '/apply', { version: p.version, index: 2 })).status, 409);
  const state = await (await send('/state')).json();
  assert.equal(typeof state.youtube.research, 'boolean');
  assert(!JSON.stringify(state).includes('PRIVATE TEMPLATE'));
});

test('Caption windows do not overlap and audio that is too long is never chopped mid-word', async (t) => {
  const ctx = fixture(t);
  const beat = {
    start: 0.33,
    end: 6.1,
    line: 'Can this tiny truck get over three buses and manage to land on all four wheels?',
  };
  const chunks = lineCaptions(beat, [], 5.5);
  assert(chunks.length > 1);
  assert(
    chunks.every(
      ([a, b, line], i) =>
        b > a &&
        a >= beat.start &&
        b <= beat.end &&
        (!i || a > chunks[i - 1][1]) &&
        line.split('\n').every((s) => s.length <= 42),
    ),
  );
  let calls = 0;
  ctx.speak = async () => {
    calls++;
    throw Error('unexpected call');
  };
  await assert.rejects(narrate(ctx, [beat, beat], 9), /overlap/);
  assert.equal(calls, 0);
});

function media(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', timeout: 30000 });
}
test(
  'A measured cover follows the requested vehicle and obstacle, skipping the borrowed opening shot',
  { skip: !process.env.CLIPSEED_YOUTUBE_MEDIA_TEST },
  () => {
    const output = media(PYTHON, [
      '-B',
      '-c',
      `import sys
sys.path.insert(0, 'server/long-form/youtube')
import artwork as a
import numpy as np
intro = dict(start=0, end=2.7, at=1.4)
pass1 = dict(start=2.7, end=17, at=9, facts=dict(car="Pigeon"))
pass2 = dict(start=17, end=31, at=24, facts=dict(car="Scintilla"))
chapters = [dict(start=0, end=31, duration=31, events=[intro, pass1, pass2])]
brief = dict(title="Which way?", thumb="PICK ONE", brief="Pigeon against the wall", chapter=0)
assert a.matching_windows(brief, chapters, []) == (0, [(2.7,17,9)])
assert a.matching_windows(dict(brief,title="Can a supercar do this?"),chapters,[]) == (0, [(17,31,24)])
# The same car appears in several racks. Select the named rack first.
bowling = [dict(chapters[0], pins="chairs"), dict(chapters[0], pins="pianos")]
assert a.matching_windows(dict(brief,title="Can a supercar bowl with pianos?"),bowling,[]) == (1, [(17,31,24)])
# A brighter first or last shot cannot replace the subject of the brief.
def frame(cap, t):
    assert 2.7 <= t < 17
    return np.full((72,128,3), 128, dtype=np.uint8)
a.at_time = frame
a.assess = lambda raw: (10, (0.5,0.5), np.zeros((20,36)), None)
_, _, at, score, _ = a.choose(None, chapters, brief, [], [])
assert score > 0 and abs(at - 9) < 0.85
_, _, _, repeat, _ = a.choose(None, chapters, brief, [], [(at, np.zeros((20,36)), None)])
assert repeat < 0
a.assess = lambda raw: (-3, (0.5,0.5), np.zeros((20,36)), None)
_, _, _, dark, _ = a.choose(None, chapters, brief, [], [])
assert dark < 0
# The split thumbnail shows opposing vehicles playing the same rack,
# ignoring the preview and the writer's suggested shot on generic titles.
match = [dict(chapters[0], pins="drums", events=[intro,pass1,dict(pass2,facts=dict(car="City bus"))])]
duel = dict(brief,title="Can 3 Wheels Beat a City Bus?",thumb="UNFAIR?")
assert a.matching_windows(brief, match, []) == (0, [(2.7,17,9), (17,31,24)])
assert a.comparison(None, match, brief, [], []) is None
assert a.comparison(None, chapters, duel, [], []) is None
a.at_time = lambda cap, t: np.full((72,128,3), 64 if t < 17 else 192, dtype=np.uint8)
a.assess = lambda raw: (10, (0.5,0.5), raw[:20,:36,0].astype(float), None)
poster, first, score, rack, second = a.comparison(None, match, duel, [], [])
assert poster.size == (1920,1080) and rack == 0 and score > 0
assert abs(first - 9) < 0.85 and abs(second - 24) < 0.85
print('ok')`,
    ]);
    assert.equal(output.trim(), 'ok');
  },
);
test(
  'FFmpeg finishes a real edit, mixes a cached voice and packages captions, covers, ZIP, retention and a Short',
  { skip: !process.env.CLIPSEED_YOUTUBE_MEDIA_TEST, timeout: 240000 },
  async (t) => {
    const { root, w, p } = fixture(t);
    fs.mkdirSync(w.recordings, { recursive: true });
    const file = path.join(w.recordings, 'take.mp4');
    media('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=640x360:r=30',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=200:sample_rate=48000',
      '-t',
      '25',
      '-c:v',
      'libx264',
      '-threads',
      '2',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      file,
    ]);
    media('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=665:sample_rate=24000',
      '-t',
      '2',
      path.join(root, 'fixture.wav'),
    ]);
    w.scan();
    const [src] = w.library();
    const measured = await inspect(file);
    w.state.reports[w.source(src.ref).fingerprint] = measured;
    p.chapters = [
      {
        ...p.chapters[0],
        name: 'Jump test',
        clips: [{ ref: src.ref, start: 0, end: 24, speed: 1, offset: 0 }],
      },
    ];
    p.fps = 30;
    p.target = 60;
    const project = w.update(p.id, p);
    const runner = new Runner(w);
    const id = runner.start({
      kind: 'youtube',
      project: p.id,
      youtube: { mode: 'finish', graphics: true, highlight: true },
    });
    await runner.finished;
    assert.equal(w.state.jobs[0].status, 'done', w.state.jobs[0].message);
    const parent = complete(w, id);
    assert.equal(parent.report.source, id);
    assert.equal(parent.report.qa.height, 1080);
    assert.equal(parent.report.vertical.height, 1920);
    assert.equal(parent.report.vertical.width, 1080);
    assert(Math.abs(parent.report.qa.integrated + 16) < 1);
    assert(fs.statSync(path.join(parent.dir, 'Short.mp4')).size > 10000);
    const zip = JSON.parse(
      media(PYTHON, [
        '-c',
        `import sys,json,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    print(json.dumps(z.namelist()))`,
        path.join(parent.dir, 'YouTube-kit.zip'),
      ]),
    );
    for (const name of [
      'Thumbnail-A.jpg',
      'Thumbnail-B.jpg',
      'Thumbnail-C.jpg',
      'Description.txt',
      'Review.txt',
    ])
      assert(zip.includes(name));
    assert(!zip.includes('art.json') && !zip.includes('Short.mp4'));
    assert.throws(
      () =>
        runner.start({
          kind: 'youtube',
          project: p.id,
          youtube: { mode: 'short', source: id, parent: id, index: 4 },
        }),
      /existing highlight/,
    );
    const makeShort = (opts) =>
      runner.start({
        kind: 'youtube',
        project: p.id,
        youtube: { mode: 'short', parent: id, source: id, index: 0, ...opts },
      });
    assert.throws(() => makeShort({ headline: 'A TITLE WITH FOUR WORDS' }), /three words/);
    assert.throws(() => makeShort({ leadAt: 22 }), /extends past/);
    const remix = makeShort({ leadAt: 3.7, headline: 'One try' });
    await runner.finished;
    const alt = complete(w, remix);
    assert.equal(alt.report.choice.overlay, 'ONE TRY');
    assert.equal(alt.report.choice.leadLength, 2.4);
    const track = path.join(alt.dir, 'Short.mp4');
    const frames = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      track,
      '-vf',
      'crop=1080:608:0:648,scale=40:20,format=gray',
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-',
    ]);
    assert(
      Math.max(...frames) - Math.min(...frames) > 140,
      'The Short must include real picture on its first frame.',
    );
    const streams = JSON.parse(
      media('ffprobe', ['-v', 'error', '-of', 'json', '-show_entries', 'stream=codec_type', track]),
    );
    assert.deepEqual(
      streams.streams.map((s) => s.codec_type),
      ['video', 'audio'],
    );
    const packaged = runner.start({
      kind: 'youtube',
      project: p.id,
      youtube: {
        mode: 'package',
        source: id,
        csv: csv(),
        axis: 'ratio',
        transcript: srt(sample.slice(0, 5)),
      },
    });
    await runner.finished;
    assert.equal(w.state.jobs[0].status, 'done', w.state.jobs[0].message);
    const report = complete(w, packaged).report;
    assert.equal(report.captions.count, 5);
    assert.equal(report.retention.points, 11);
    assert.equal(report.retention.after30, null);
    assert.equal(w.state.renders.length, 1);
    const planned = runner.start({ kind: 'youtube', project: p.id, youtube: { mode: 'plan' } });
    await runner.finished;
    assert.equal(complete(w, planned).report.creative.lessons.change, report.retention.change);
    const version = project.version;
    const apply = applyChoice(w, id, { version, index: 0 });
    assert.equal(apply.title, parent.report.creative.variants[0].title);
    assert(fs.existsSync(w.thumbnail(w.state.thumbs[p.id])));
    const job = {
      id: '11111111-1111-4111-8111-111111111111',
      project: p.id,
      snapshot: draft(apply),
      version: apply.version,
      kind: 'youtube',
      mode: 'finish',
      youtube: options({ mode: 'finish', writer: 'local', template: 'test', reviewVoice: false }, w, apply),
    };
    let calls = 0;
    const ctx = {
      w,
      dir: root,
      task: {},
      job,
      checkpoint() {},
      uploads: root,
      templates: async () => [{ name: 'Cached test', id: 'test' }],
      speak: async () => {
        calls++;
        return { audio: 'fixture.wav' };
      },
    };
    await assert.rejects(
      narrate(ctx, [{ line: '' }, { line: 'There is no time here.', start: 0, end: 0.5 }], 1),
      /Line 2 needs more time/,
    );
    await produceYouTube(ctx, () => assert.fail('Already has footage'));
    const output = w.source(job.id);
    assert(calls >= 2);
    assert(fs.existsSync(path.join(path.dirname(output.file), 'episode.en.srt')));
    const actual = await inspect(output.file);
    assert(actual.audio);
    assert(!actual.issues.length);
    assert.equal(w.state.renders.length, 2);
    assert(w.state.renders[0].addedVoice);

    // The timed script can be voiced later without rewriting the episode,
    // opening the game or decoding an archived source again.
    const plan = { mode: 'voice', source: id, template: 'test', reviewVoice: false };
    const next = {
      id: '12121212-1212-4212-8212-121212121212',
      project: p.id,
      kind: 'youtube',
      status: 'running',
    };
    assert.throws(() => configure(w, apply, { ...next }, { ...plan, source: job.id }), /without narration/);
    assert.throws(() => configure(w, apply, { ...next }, { ...plan, source: packaged }), /unvoiced cut/);
    fs.renameSync(file, path.join(root, 'archived.mp4'));
    w.scan();
    const voiced = configure(w, apply, next, plan);
    assert.equal(voiced.youtube.reviewVoice, true);
    w.state.jobs.unshift(voiced);
    const mixed = {
      ...ctx,
      job: voiced,
      task: {},
      voiceTrack: undefined,
      ask: async () => assert.fail('Used the writer twice'),
    };
    const before = calls;
    await assert.rejects(produceYouTube(mixed), (e) => e.review);
    assert.equal(calls, before);
    voiced.status = 'paused';
    const saved = speechDraft(w, voiced.id);
    assert.deepEqual(
      saved.lines.map((b) => b.line),
      parent.report.creative.script.map((b) => b.line),
    );
    const words = saved.lines.map((_, i) => (i === 0 ? 'One more jump?' : ''));
    acceptSpeech(w, voiced.id, { revision: 0, lines: words });
    const key = voiced.youtube.sourceKey;
    voiced.youtube.sourceKey = 'changed';
    await assert.rejects(produceYouTube(mixed), /selected movie changed/);
    assert.equal(calls, before);
    voiced.youtube.sourceKey = key;
    await produceYouTube(mixed);
    voiced.status = 'done';
    assert.equal(calls, before + 1);
    const withSpeech = complete(w, voiced.id).report;
    assert.equal(withSpeech.originalCut, id);
    assert.equal(withSpeech.voice, 'Cached test');
    assert.equal(withSpeech.creative.original.hook.text, 'One more jump?');
    assert.equal(withSpeech.captions.count, 1);
    assert.equal(complete(w, id).report.voice, null);
    const picture = (ref) =>
      media('ffmpeg', [
        '-v',
        'error',
        '-i',
        w.source(ref).file,
        '-map',
        '0:v:0',
        '-c:v',
        'copy',
        '-f',
        'hash',
        '-',
      ]);
    assert.equal(picture(id), picture(voiced.id));
  },
);

test('A staged cold open ends before contact. Matching camera cuts adjusts results without trusting outliers', (t) => {
  const { p, w } = fixture(t);
  const flight = { at: 6.2, show: 6.6, cuts: [2, 3, 5, 8, 10], offset: 0.4 };
  const aligned = alignFlight(flight, [
    [2.8, 25],
    [3.84, 19],
    [5.81, 23],
    [9.1, 31],
    [10.82, 20],
  ]);
  assert.equal(aligned.aligned, true);
  assert.equal(aligned.at, 6.62);
  assert.equal(aligned.show, 7.02);
  assert.equal(alignFlight(flight, [[2.8, 20]]).aligned, false);
  const job = { youtube: { teaser: true }, snapshot: draft(p) };
  job.snapshot.chapters.at(-1).clips = [{ ref: 'ramp', start: 0.9, end: 14, speed: 1, offset: 0 }];
  w.report = () => ({
    event: 'Impact',
    moment: 6.62,
    flight: { ...aligned, buses: 3, entry: 80, result: 'CLEARED 3 BUSES', car: 'Pigeon' },
  });
  w.refs.set('ramp', {});
  addTeaser(w, job);
  assert.equal(job.teaser, 2.7);
  const [cut] = job.snapshot.chapters[0].clips;
  assert.equal(cut.ref, 'ramp');
  assert(cut.end < 6.62);
  const reopened = story(job.snapshot, w);
  assert(reopened.teaser);
  assert(racePlan(job.snapshot, reopened)[0].teaser);
  delete job.teaser;
  addTeaser(w, job);
  assert.equal(job.snapshot.chapters[0].clips.length, 1);
});
test('Voice review stops before a billable order and allows a validated revision without recording again', async (t) => {
  const ctx = fixture(t);
  const { w, p } = ctx;
  fs.mkdirSync(w.recordings, { recursive: true });
  fs.writeFileSync(path.join(w.recordings, 'test.mp4'), 'unused');
  w.scan();
  const [row] = w.library();
  p.chapters = [{ ...p.chapters[0], clips: [{ ref: row.ref, start: 0, end: 24, speed: 1, offset: 0 }] }];
  const id = '22222222-2222-4222-8222-222222222222';
  ctx.job = configure(
    w,
    p,
    { id, kind: 'youtube', project: p.id, snapshot: draft(p), status: 'running' },
    { mode: 'finish', writer: 'local', template: 'v1' },
  );
  ctx.templates = async () => [{ name: 'Fixture', id: 'v1' }];
  ctx.speak = async () => assert.fail('A speech order was placed before approval');
  w.state.jobs.unshift(ctx.job);
  await assert.rejects(produceYouTube(ctx), (e) => e.review === true);
  assert(ctx.job.awaitingReview);
  assert.throws(() => speechDraft(w, id), /waiting/);
  ctx.job.status = 'paused';
  const runner = new Runner(w);
  assert.throws(() => runner.resume(id), /Approve/);
  const draftLines = speechDraft(w, id);
  assert.equal(draftLines.voice, 'Fixture');
  assert(draftLines.lines.length >= 2);
  const lines = draftLines.lines.map((b) => b.line);
  assert.throws(() => acceptSpeech(w, id, { lines: lines.slice(1), revision: 0 }), /number/);
  lines[0] = '{{pause=10}}';
  assert.throws(() => acceptSpeech(w, id, { lines, revision: 0 }), /plain words/);
  lines[0] = 'Can we clear the buses?';
  acceptSpeech(w, id, { lines, revision: 0 });
  assert(!ctx.job.awaitingReview);
  assert(ctx.job.approved);
  assert.equal(speechDraft(w, id).lines[0].line, lines[0]);
  assert.throws(() => acceptSpeech(w, id, { lines, revision: 0 }), /window/);
});

test('Studio plans are limited to the selected filming setup and fall back on repeated or unsupported proposals', async (t) => {
  const ctx = fixture(t);
  const { p } = ctx;
  const idea = chooseIdea(p, [], [], true);
  const plan = { ...idea, name: 'Can the yellow truck beat the van?' };
  const raw = JSON.stringify(plan);
  const decoded = decodePitch('Draft\n' + raw, p, [], true);
  assert.equal(decoded.name, plan.name);
  validateSetup(decoded);
  assert.equal(decoded.chapters.length, 6);
  assert(decoded.chapters.every((c) => c.clips.length === 0));
  assert.throws(() => decodePitch(raw, p, [plan.name], true), /new premise/);
  assert.throws(() => decodePitch(raw.replace('"pickup"', '"dumptruck"'), p, [], true), /equipment/);
  assert.throws(() => decodePitch(raw.replace('"speed":18', '"speed":51'), p, [], true), /speed/);
  assert.throws(() => decodePitch(raw.replace('"buses":1', '"buses":100'), p, [], true), /buses/);
  ctx.job.snapshot = p;
  Object.assign(ctx.job.youtube, { writer: 'studio', capture: 'windows' });
  ctx.ask = async (prompt) => {
    assert.match(prompt, /closed drag strip/);
    assert(!prompt.includes('Dump truck'));
    return { model: 'fixture', text: raw };
  };
  const result = await selectPitch(ctx, { recent: [] });
  assert.equal(result.name, plan.name);
  assert.equal(ctx.job.pitchWriter, 'fixture');
  const fallback = await selectPitch(ctx, { recent: [plan.name] });
  assert.notEqual(fallback.name, plan.name);
  assert.match(ctx.job.warnings[0], /local challenge/);
});
test('A short generic label cannot displace the actual challenge simply by passing the mobile check', () => {
  const s = { title: 'Drive', keys: ['wall', 'bus'], bus: true };
  const candidates = [
    { title: 'One Bus in BeamNG', thumb: 'STILL UPRIGHT?', score: 94, chapter: 0 },
    { title: 'Bus Jump or Block Wall: Which Takes Less Speed?', thumb: 'PICK ONE', score: 84, chapter: 1 },
    { title: 'Can a Pigeon Clear a Bus?', thumb: 'WATCH THE ROOF', score: 84, chapter: 2 },
    { title: 'Does a Van Break Through Concrete?', thumb: 'MORE WEIGHT', score: 84, chapter: 3 },
  ];
  const best = pickPairs(candidates, s);
  assert.equal(best[0].title, candidates[1].title);
  assert(!best.includes(candidates[0]));
  assert.equal(best.length, 3);
  assert.equal(candidates[1].score, 84);
});
test('Run summaries and vertical cuts use measured attempts, keep a reversal together and exclude replays', (t) => {
  const { p, w } = fixture(t);
  p.chapters = p.chapters.slice(0, 1);
  const c = p.chapters[0];
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((i) => rig(c, i, 'test').kmh),
    [79, 86, 94, 101, 108, 115],
  );
  c.clips = [0, 1, 2, 2].map((v, i) => ({
    ref: 'take' + v,
    start: 0,
    end: i === 3 ? 4 : 14,
    speed: i === 3 ? 0.5 : 1,
    offset: 0,
  }));
  const facts = [0, 1, 2].map((i) => ({
    buses: 1,
    car: 'Pigeon',
    entry: 60 + i * 8,
    show: 2.5,
    at: 2.3,
    result: i === 2 ? 'CLEARED 1 BUS' : 'BUS 1 CONTACT',
  }));
  w.refs = new Map(c.clips.map((k) => [k.ref, k]));
  w.report = (ref) => ({ moment: 2.3, event: 'Impact', flight: facts[Number(ref.at(-1))] });
  const s = story(p, w);
  assert.equal(s.results[0].attempts, 3);
  assert.equal(s.results[0].minSuccessfulKmh, 76);
  assert.equal(s.results[0].passed, 1);
  const [first] = highlights(s, []);
  assert.equal(first.source, 'telemetry');
  assert.equal(first.start, 14);
  assert.equal(first.end, 50);
  assert.match(first.last, /CLEARED/);
  assert.deepEqual(
    first.attempts.map((a) => a.entry),
    [68, 76],
  );
  const readBoard = (cues, choice) => {
    shortOverlay(w.paths.home, cues, choice);
    return fs.readFileSync(path.join(w.paths.home, 'captions.ass'), 'utf8');
  };
  const board = readBoard([], { ...first, leadLength: 2.4 });
  assert.match(board, /0:00:02\.40,0:00:02\.50,Reading,.*68 KM\/H/);
  assert.match(board, /0:00:02\.50,0:00:14\.00,Reading,.*BUS 1 CONTACT/);
  assert.match(board, /0:00:14\.00,0:00:16\.50,Reading,.*76 KM\/H/);
  assert.match(board, /0:00:16\.50,0:00:36\.00,Reading,.*CLEARED 1 BUS/);
  const voiced = readBoard([[15, 17, 'Watch the roof.']], first);
  assert.match(voiced, /Caption,.*Watch the roof\./);
  assert.doesNotMatch(voiced, /,Reading,|,Attempt,/);
  const rows = racePlan(p, s);
  assert.equal(rows[0].pass, '1 / 3');
  assert.equal(rows[0].summary, undefined);
  assert.match(rows[2].summary, /76 KM\/H/);
  assert.equal(rows[3].summary, undefined);
});

test('A short vehicle can pass a wall without its centre reaching the old four-metre mark', () => {
  const trace = Array.from({ length: 90 }, (_, i) => [
    i / 10,
    i / 10,
    -16 + 19.5 * (i / 89),
    0,
    0.8,
    15,
    0,
    0,
    1,
  ]);
  const event = { trace, model: 'pigeon', buses: 0, hits: { wall: 6.2 }, initial: { wall: [-0.09, 0, 1] } };
  const pass = measured({ ...event, bounds: { x0: 1.25 } });
  assert.equal(pass.result, 'THROUGH THE WALL');
  assert(pass.show > pass.at && pass.show < 9);
  assert.equal(pass.rear, 1.25);
  assert.equal(measured({ ...event, bounds: { x0: 0.02 } }).result, 'WALL CONTACT');
});
test('The Windows shoot only ignores steady frames outside every kept interval', () => {
  const clip = { start: 0.35, end: 14.35 };
  const report = { frozen: true, freezes: [[17.2, 20]], issues: ['Frozen video ≥2s'] };
  assert(unusedFreeze(report, [clip]));
  assert(!unusedFreeze(report, []));
  assert(!unusedFreeze(report, [clip, { start: 17, end: 19 }]));
  assert(!unusedFreeze({ ...report, issues: [...report.issues, 'Silent audio'] }, [clip]));
  assert(
    !unusedFreeze(
      {
        ...report,
        freezes: [
          [9, 11],
          [17, 20],
        ],
      },
      [clip],
    ),
  );
});
test('Refilming removes only the last round’s new cuts, retaining old media and earlier rounds', (t) => {
  const { w, p } = fixture(t);
  const job = {
    kind: 'youtube',
    mode: 'produce',
    youtube: { capture: 'windows' },
    id: '44444444-4444-4444-8444-444444444444',
    snapshot: draft(p),
    project: p.id,
    verified: 3,
    status: 'paused',
  };
  const dir = path.join(folder(w, job.id), 'takes');
  fs.mkdirSync(dir, { recursive: true });
  const cuts = ['a', 'b', 'c'].map((k) => ({
    ref: k.repeat(24),
    start: 0.4,
    end: 14.4,
    speed: 1,
    offset: 0,
  }));
  for (const c of cuts) fs.writeFileSync(path.join(dir, c.ref + '.json'), '{}');
  const old = { ...cuts[0], ref: 'd'.repeat(24) };
  job.snapshot.chapters[0].clips = [cuts[0]];
  job.snapshot.chapters[1].clips = [old, cuts[1], { ...cuts[1], speed: 0.5 }, cuts[2]];
  job.snapshot.chapters[4].clips = [old];
  w.state.jobs.unshift(job);
  w.save();
  const runner = new Runner(w);
  assert.equal(lastRound(w, job).refs.length, 2);
  assert(!lastRound(w, { ...job, status: 'running' }));
  assert(!lastRound(w, { ...job, applied: true }));
  assert.throws(() => runner.retake(job.id, cuts[0].ref), /changed/);
  runner.retake(job.id, cuts[2].ref);
  assert.equal(job.verified, 1);
  assert.deepEqual(job.snapshot.chapters[1].clips, [old]);
  assert.deepEqual(job.snapshot.chapters[4].clips, [old]);
  assert.equal(fs.readdirSync(dir).length, 3);
  assert.equal(new Workspace(w.paths).state.jobs[0].retakeCount, 2);
});
test('Only a reported YouTube winner supplies examples. Ties stay neutral and stale writes are rejected', async (t) => {
  const { w, p } = fixture(t);
  const id = '55555555-5555-4555-8555-555555555555';
  const dir = folder(w, id);
  fs.mkdirSync(dir, { recursive: true });
  const variants = ['One', 'Two', 'Three'].map((title) => ({ title, thumb: title + ' cover' }));
  const report = { id, source: 'movie', mode: 'package', creative: { variants } };
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report));
  w.state.jobs.unshift({ id, project: p.id, mode: 'package', status: 'done', kind: 'youtube' });
  assert.throws(() => saveTest(w, id, { kind: 'pair', outcome: 'D', revision: 0 }), /result/);
  saveTest(w, id, { kind: 'title', outcome: 'B', revision: 0 });
  assert.deepEqual(previousTests(w), [{ kind: 'title', outcome: 'winner', title: 'Two' }]);
  assert.throws(() => saveTest(w, id, { kind: 'title', outcome: 'C', revision: 0 }), /changed/);
  saveTest(w, id, { kind: 'thumbnail', outcome: 'C', revision: 1 });
  assert.deepEqual(previousTests(w), [{ kind: 'thumbnail', outcome: 'winner', coverWords: 'Three cover' }]);
  saveTest(w, id, { kind: 'pair', outcome: 'same', revision: 2 });
  assert.deepEqual(previousTests(w), [{ kind: 'pair', outcome: 'same' }]);
  const send = await httpFixture(t, w.paths);
  const v = await send('/youtube/' + id + '/test', { kind: 'pair', outcome: 'A', revision: 3 });
  assert.equal(v.status, 200);
  const current = await (await send('/youtube/' + id)).json();
  assert.equal(current.experiment.outcome, 'A');
  assert.equal(current.experiment.revision, 4);
  const runner = new Runner(new Workspace(w.paths));
  const makePlan = async (history) => {
    const trial = runner.start({ kind: 'youtube', project: p.id, youtube: { mode: 'plan', history } });
    await runner.finished;
    return complete(runner.w, trial).report.creative.lessons;
  };
  assert.deepEqual((await makePlan(true)).tests, [
    { kind: 'pair', outcome: 'winner', title: 'One', coverWords: 'One cover' },
  ]);
  assert.equal((await makePlan(false)).tests, undefined);
  saveTest(runner.w, id, { kind: 'pair', outcome: '', revision: 4 });
  assert.deepEqual(previousTests(runner.w), []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'))), report);
});

test('A measured value cannot change units or borrow a chapter number as a speed', (t) => {
  const { p, w } = fixture(t);
  const s = story(p, w, true);
  s.concept = 'I hoped we would reach 107 km/h.';
  const supported = claimCheck(s, [[0, 2, 'The wall is 65 metres away. We are doing 72 km/h.']]);
  assert(supported('That is 72 kilometres an hour.'));
  assert(supported('Seventy-two kilometres per hour.'));
  assert(supported('Sixty five metres.'));
  assert(!supported('Sixty-five kilometres an hour.'));
  assert(!supported('One hundred and seventy-two km/h.'));
  assert(!supported('Seventy-two miles an hour.'));
  assert(!supported('Seventy-two point five kilometers per hour.'));
  assert(supported('We have 65 m left.'));
  assert(!supported('We reached 65 kph.'));
  assert(!supported('We reached 72 miles per hour.'));
  assert(!supported('It took a 72-metre run-up.'));
  assert(!supported('It hit at 107 km/h.'));
  assert(!supported('Did we hit 3 m/s?'));
  assert(!supported('We did 72mph.'));
  assert(!supported('No extra 5000 guesses.'));
});

test('Resuming inside the default duration range still finishes the saved shooting plan', async (t) => {
  const ctx = fixture(t);
  const { w, p } = ctx;
  const chapter = p.chapters[0];
  p.target = 540;
  p.chapters = Array.from({ length: 6 }, (_, i) => ({
    ...chapter,
    name: 'Round ' + (i + 1),
    clips: [{ ref: 'fixture' + i, start: 0, end: i === 5 ? 40 : 90, speed: 1, offset: 0 }],
  }));
  assert.equal(total(p.chapters), 490);
  ctx.job = {
    id: 'c00e0000-0000-4000-8000-000000000001',
    kind: 'youtube',
    mode: 'produce',
    project: p.id,
    snapshot: draft(p),
    verified: 32,
    goals: [90, 90, 90, 90, 90, 90],
    youtube: options({ mode: 'produce', writer: 'local' }, w, p),
  };
  await assert.rejects(
    produceYouTube(ctx, async ({ job }) => {
      assert.equal(job.goals[5], 90);
      throw Error('still filming');
    }),
    /still filming/,
  );
  ctx.job.snapshot.chapters.at(-1).clips[0].end = 90;
  ctx.job.verified = 36;
  await assert.rejects(
    produceYouTube(ctx, async () => {
      throw Error('apply the last verified take');
    }),
    /apply the last verified take/,
  );
});

test('A missed approach gets a rolling start, while an actual crash counts as a take', () => {
  const scene = { vehicle: 'scintilla', obstacle: 'wall', speed: 14, angle: 'chase' };
  const wall = rig(scene, 0, 'first');
  assert.equal(wall.speed, 0);
  assert(wall.prime > 0 && wall.go > 1);
  const missed = { car: 'Scintilla', entry: 0, result: 'CHECK REPLAY' };
  assert.match(approachIssue({ ...wall, hits: {} }, missed), /missed the block wall/);
  assert.match(approachIssue({ ...wall, hits: { wall: 5 } }, { ...missed, entry: 34 }), /34 km\/h/);
  assert.equal(
    approachIssue({ ...wall, hits: { 'panel-1': 5 } }, { ...missed, entry: 51, result: 'WALL CONTACT' }),
    undefined,
  );
  const jump = rig({ ...scene, vehicle: 'van', obstacle: 'bus', buses: 1 }, 2, 'retry', true);
  assert(jump.prime > 0 && jump.speed === 0);
  const hit = { car: 'H-Series van', entry: 66, result: 'BUS 1 CONTACT' };
  assert.match(approachIssue({ ...jump, hits: {} }, hit), /missed the ramp/);
  assert.equal(approachIssue({ ...jump, hits: { ramp: 3, bus1: 5 } }, hit), undefined);
});
