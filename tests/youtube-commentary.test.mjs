import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { VOICE_UPLOADS } from '../server/config.js';
import { lumeanTemplates, lumeanVoiceFile } from '../server/lumean.js';
import {
  acceptSpeech,
  saveSpeech,
  speechDraft,
  speechSample,
} from '../server/long-form/youtube/production.js';
import { checkVoice, narrate } from '../server/long-form/youtube/narration.js';
import { knownTone, inferTone, performance } from '../server/long-form/youtube/performance.js';
import {
  direct,
  localStreamer,
  rewritePrompt,
  withReplayWindows,
} from '../server/long-form/youtube/streamer.js';
import { promptFor, scriptForCut } from '../server/long-form/youtube/writer.js';
import { packs, rate, splitPerformance, takeReader, wavHeader } from '../server/long-form/youtube/takes.js';
import { options } from '../server/long-form/youtube/research.js';
import { deliveries } from '../ui/long-form/commentary.js';
import { Runner } from '../server/long-form/jobs.js';
import { folder } from '../server/long-form/youtube/io.js';

function example() {
  const missed = {
    car: 'Pigeon',
    entry: 65,
    buses: 1,
    result: 'BUS 1 CONTACT',
    label: 'Pigeon · 65 km/h · BUS 1 CONTACT',
  };
  const passed = {
    car: 'Pigeon',
    entry: 72,
    buses: 1,
    result: 'CLEARED 1 BUS',
    label: 'Pigeon · 72 km/h · CLEARED 1 BUS',
  };
  const s = {
    title: 'Will it clear?',
    concept: 'Can we jump one bus?',
    duration: 28,
    n: 1,
    maxBuses: 1,
    results: [{ attempts: 2 }],
    carList: ['Pigeon'],
    chapters: [{ name: 'The Pigeon', events: [{ facts: missed }, { facts: passed }] }],
  };
  const script = ['Will it clear?', 'That touched.', 'A second attempt.', 'Clear!'].map((line, id) => ({
    id,
    chapter: 0,
    start: id * 7,
    end: id * 7 + 5,
    post: id % 2 === 1,
    cap: 9,
    role: ['hook', 'result', 'action', 'result'][id],
    line,
    visual: 'The bus',
    facts: id < 2 ? missed : passed,
  }));
  const creative = { writer: 'Local', script };
  const ctx = {
    job: { youtube: { commentary: 'streamer', rewrite: true } },
    task: {},
    checkpoint() {},
    ask: async () => assert.fail('Unexpected writer call'),
  };
  return { ctx, creative, s };
}
const reply = (lines) => async () => ({
  model: 'Test writer',
  text: JSON.stringify({
    beats: lines.map((line, id) => ({ id, line, tone: id === 1 ? 'dry' : 'natural' })).reverse(),
  }),
});

test('An existing cut requires an explicit Studio rewrite and always pauses before synthesis', async () => {
  const p = { id: 'p' },
    w = { state: { renders: [{ project: p.id, ref: 'copy' }] } };
  const input = { mode: 'voice', source: 'copy', template: 'fixture', reviewVoice: false };
  assert.equal(options(input, w, p).commentary, 'classic');
  assert.throws(() => options({ ...input, commentary: 'hype' }, w, p), /commentary style/);
  assert.throws(() => options({ ...input, rewrite: true }, w, p), /Live streamer/);
  assert.throws(
    () => options({ ...input, mode: 'plan', commentary: 'streamer', rewrite: true }, w, p),
    /saved script/,
  );
  const opt = options({ ...input, commentary: 'streamer' }, w, p);
  assert.equal(opt.reviewVoice, true);
  const { ctx, s, creative } = example();
  ctx.job.youtube = opt;
  const directed = await scriptForCut(ctx, s, creative);
  assert.deepEqual(
    directed.script.map((b) => b.line),
    creative.script.map((b) => b.line),
  );
  assert.equal(directed.script.at(-1).tone, 'surprise');
  assert.equal(directed.rewritten, false);
  assert.equal(creative.script.at(-1).tone, undefined);
  ctx.job.youtube.commentary = 'classic';
  assert.equal(await scriptForCut(ctx, s, creative), creative);
  const prompt = (commentary) => promptFor(s, { commentary }, { cues: [] }, creative.script, {}, []);
  assert.match(prompt('streamer'), /manufacture stutters/);
  assert.doesNotMatch(prompt('classic'), /manufacture stutters/);
});

test('A rewrite keeps shot timing, checks ids and reserves the outcome for the result', async () => {
  const { ctx, s, creative } = example();
  const prompt = rewritePrompt(creative, s);
  const { windows } = JSON.parse(prompt.split('\n').at(-1));
  assert.equal(windows[0].visibleResult, undefined);
  assert.equal(windows[1].visibleResult, 'BUS 1 CONTACT');
  const proposed = ['Who do we blame?', 'The driver. Me.', '', 'Oh! Straight over.'];
  ctx.ask = reply(proposed);
  const fresh = await scriptForCut(ctx, s, creative);
  assert.equal(fresh.writer, 'Test writer');
  assert.equal(fresh.rewritten, true);
  assert.deepEqual(
    fresh.script.map((b) => b.line),
    proposed,
  );
  assert.deepEqual(
    fresh.script.map(({ start, end, cap }) => [start, end, cap]),
    creative.script.map(({ start, end, cap }) => [start, end, cap]),
  );
  assert.equal(fresh.script[1].tone, 'dry');
  assert.equal(fresh.script[2].tone, 'natural');
  assert.equal(fresh.words, 10);
  assert.equal(ctx.job.warnings, undefined);
  const valid = proposed.map((line, id) => ({ line, id }));
  for (const beats of [
    [valid[0]],
    [...valid.slice(0, 3), valid[0]],
    [...valid.slice(0, 3), { ...valid[3], id: 30 }],
    [null, ...valid.slice(1)],
    undefined,
  ]) {
    ctx.ask = async () => JSON.stringify({ beats });
    await assert.rejects(scriptForCut(ctx, s, creative), /did not match/);
  }
});

test('Timing and evidence checks keep one bad suggestion from replacing the saved line', async () => {
  const { ctx, creative, s } = example();
  const changed = ['Still taking bets?', 'Bad day for a bus.', 'Here we go.', 'Made it!'];
  for (const [i, suggestion] of [
    [0, 'Seventy-two.'],
    [0, 'At 72 km/h?'],
    [0, 'We won.'],
    [1, 'We cleared it!'],
    [1, '[laughs]'],
    [2, 'Thanks for the sub!'],
    [2, 'A billion miles per hour at a million miles a minute!'],
    [3, ''],
    [3, 'Nine hundred kilometers per hour.'],
  ]) {
    ctx.ask = reply(changed.with(i, suggestion));
    const result = await scriptForCut(ctx, s, creative);
    assert.equal(result.script[i].line, creative.script[i].line, suggestion);
    assert.deepEqual(
      result.script.map((b) => b.line),
      changed.with(i, creative.script[i].line),
    );
    assert.equal(result.script[i].retained, true);
  }
  // A callback may mention a different vehicle's verified, earlier success.
  const earlier = { ...creative.script[1].facts, car: 'H-Series van', result: 'CLEARED 1 BUS' };
  creative.script[1].facts = earlier;
  ctx.ask = reply(changed.with(2, 'The van cleared it. Can we?'));
  assert.equal((await scriptForCut(ctx, s, creative)).script[2].line, 'The van cleared it. Can we?');
});

test('Local jokes have setups, respect the word cap and make room for game sound', () => {
  const [a, b, c, d] = example().creative.script;
  const say = (beat, spoken = []) => localStreamer(beat, spoken, false);
  const setup = say(b);
  assert.match(setup.line, /bus pass/);
  const history = [{ ...b, ...setup }];
  assert.match(say(c, history).line, /next stop/);
  assert.equal(say({ ...c, cap: 1 }, history), undefined);
  assert.match(say(d, history).line, /Cancel that bus pass/);
  assert.doesNotMatch(say(d, [b]).line, /bus pass/);
  assert.equal(say(b, [...history, b]).line, '');
  assert.equal(localStreamer(d, history, true), undefined);
  assert.equal(direct(a, '__proto__').tone, 'natural');
  assert.equal(inferTone({ line: 'Stopping is hard.' }), 'natural');
  assert.equal(inferTone({ line: 'Stop!' }), 'urgent');
  assert.equal(inferTone({ line: 'Wait, what happened?', post: true }), 'urgent');
  assert.equal(inferTone({ line: 'We made it.', post: true }), 'relief');
  assert.equal(
    inferTone({ ...c, line: 'Can it clear?', facts: { ...c.facts, result: 'BUS 1 CONTACT' } }),
    'focus',
  );
});

test('Performance controls are bounded and do not change the saved template or double the pacing', () => {
  const template = Object.freeze({ speed: 1.05, stability: 0.35 });
  for (const tone of Object.keys(deliveries)) {
    const local = performance(tone);
    assert(Math.abs(12 * Math.log2(local.pitchRate)) <= 0.551);
    assert(local.tempo * local.pitchRate > 0.93 && local.tempo * local.pitchRate < 1.08);
    assert.equal(local.delivery, undefined);
    const read = performance(tone, template);
    assert.equal(read.tempo, 1);
    if (tone === 'natural') assert.equal(read.delivery, undefined);
    else
      assert(
        Math.abs((read.delivery.speed / template.speed) * read.pitchRate - local.tempo * local.pitchRate) <
          0.02,
      );
  }
  assert.equal(performance('dry').wait, 0.31);
  assert(performance('dry').gain < performance('surprise').gain);
  assert.deepEqual(performance('urgent', { speed: 1.2, stability: 0 }).delivery, {
    speed: 1.2,
    stability: 0,
  });
  assert.deepEqual(performance('dry', { speed: 0.7, stability: 1 }).delivery, { speed: 0.7, stability: 1 });
  assert.equal(performance('dry', { speed: '0.98', stability: null }).delivery, undefined);
  assert.equal(knownTone('constructor'), false);
  assert.throws(() => performance('__proto__'), /supported delivery/);
});

test('Lumean isolates model and delivery overrides and caches each distinct performance once', async (t) => {
  const old = process.env.LUMEAN_KEY;
  process.env.LUMEAN_KEY = 'test-only';
  const id = randomUUID(),
    line = randomUUID(),
    requests = [],
    files = [];
  t.after(() => {
    if (old === undefined) delete process.env.LUMEAN_KEY;
    else process.env.LUMEAN_KEY = old;
    for (const f of files) fs.rmSync(path.join(VOICE_UPLOADS, f), { force: true });
  });
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.includes('/templates?'))
      return Response.json({
        data: {
          items: ['eleven_multilingual_v2', 'eleven_v3', 'eleven_v4', 'legacy'].map((model_id) => ({
            service_key: 'elevenlabs',
            name: model_id,
            id,
            config: {
              tts_settings: { model_id, voice_id: 'voice', voice_settings: { speed: 1.05, stability: 0.35 } },
            },
          })),
        },
      });
    if (url.endsWith('/orders')) {
      assert.equal(init.method, 'POST');
      requests.push(JSON.parse(init.body));
      return Response.json({ data: { id: 'receipt' } });
    }
    if (url.endsWith('/orders/receipt'))
      return Response.json({ data: { status: 'completed', result: { files: ['voice.mp3'] } } });
    if (url.endsWith('/storage/url'))
      return Response.json({ data: { url: 'https://example.test/voice.mp3' } });
    assert.equal(url, 'https://example.test/voice.mp3');
    return new Response('fixture');
  });
  const voices = await lumeanTemplates({ withDelivery: true });
  assert.deepEqual(voices[0].delivery, { speed: 1.05, stability: 0.35 });
  assert.equal(voices[1].delivery, undefined);
  assert.deepEqual(
    voices.map((v) => !!v.canAct),
    [true, true, true, false],
  );
  const plain = (await lumeanTemplates())[0];
  assert.equal(plain.delivery, undefined);
  assert.equal(plain.canAct, undefined);
  const speak = (delivery) => lumeanVoiceFile(line, id, undefined, undefined, { delivery });
  for (const override of [
    { speed: 1.21, stability: 0.1 },
    { speed: 1, stability: -0.1 },
    { speed: 0.85, stability: '0.1' },
  ])
    assert.throws(() => speak(override), /invalid speed/);
  const dry = { speed: 1.02, stability: 0.42 };
  for (const settings of [
    undefined,
    dry,
    dry,
    { ...dry, speed: 1.01 },
    { ...dry, stability: 0.41, voice_id: 'extra' },
    undefined,
  ]) {
    const result = await speak(settings);
    files.push(result.audio);
  }
  assert.equal(requests.length, 4);
  assert.equal(files[0], files.at(-1));
  assert.equal(files[1], files[2]);
  assert.equal(new Set(files).size, 4);
  assert(!Object.hasOwn(requests[0], 'config_override'));
  assert.deepEqual(requests[1].config_override, { tts_settings: { voice_settings: dry } });
  assert.deepEqual(requests[3].config_override, {
    tts_settings: { voice_settings: { speed: 1.02, stability: 0.41 } },
  });
  assert.throws(() => speak({ ...dry, model: 'anything' }), /unsupported acting/);
  for (let i = 0; i < 2; i++) files.push((await speak({ ...dry, model: 'eleven_v4' })).audio);
  assert.equal(requests.length, 5);
  assert.notEqual(files.at(-1), files[1]);
  assert.deepEqual(requests.at(-1).config_override, {
    tts_settings: {
      voice_settings: dry,
      model_id: 'eleven_v4',
      language_code: 'en',
      advanced_voice_settings: true,
    },
  });
  assert(requests.every((x) => x.template_id === id && x.input_text === line));
});

function reviewFixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'streamer-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const id = randomUUID();
  const job = {
    id,
    kind: 'youtube',
    status: 'paused',
    voice: 'Fixture',
    voiceReady: true,
    awaitingReview: true,
    youtube: { template: 'fixture', commentary: 'streamer' },
  };
  const w = { paths: { home }, state: { jobs: [job] }, save() {} };
  const dir = folder(w, id);
  fs.mkdirSync(dir, { recursive: true });
  const beat = {
    line: 'The driver.',
    start: 2.13,
    end: 5.23,
    cap: 5,
    role: 'result',
    tone: 'natural',
    visual: 'The bus',
  };
  fs.writeFileSync(
    path.join(dir, 'draft.json'),
    JSON.stringify({ creative: { script: [beat], rewritten: true } }),
  );
  const body = { revision: 0, index: 0, confirmed: true, line: 'Which is me.', tone: 'dry' };
  return { w, id, job, dir, body, beat };
}

test('Review rejects malformed orders and stale edits before voice lookup or payment', async (t) => {
  const { w, id, body, job, dir } = reviewFixture(t);
  const services = {
    templates: async () => assert.fail('No template lookup expected'),
    speak: async () => assert.fail('No order expected'),
  };
  for (const [patch, why] of [
    [{ confirmed: false }, /Confirm/],
    [{ confirmed: 'yes' }, /Confirm/],
    [{ revision: 1 }, /changed/],
    [{ index: 1 }, /existing line/],
    [{ index: '0' }, /existing line/],
    [{ tone: 'shout' }, /delivery/],
    [{ line: '' }, /spoken words/],
    [{ line: '[laughs] Hi' }, /plain words/],
    [{ line: '{{pause=30}}' }, /plain words/],
    [{ line: 'one two three four five six' }, /plain words/],
  ])
    await assert.rejects(speechSample(w, id, { ...body, ...patch }, services), why);
  assert.throws(
    () => acceptSpeech(w, id, { revision: 0, lines: [body.line], tones: ['custom'] }),
    /delivery/,
  );
  assert.throws(
    () => acceptSpeech(w, id, { revision: 0, lines: ['[laughs]'], tones: ['dry'] }),
    /plain words/,
  );
  assert.deepEqual(fs.readdirSync(dir), ['draft.json']);
  assert.equal(job.approved, undefined);
  job.youtube.commentary = 'classic';
  await assert.rejects(speechSample(w, id, body, services), /live commentary/);
});

test('Save for later preserves the new words and cancels old approval even after a failed order', (t) => {
  const { job, id, w, body } = reviewFixture(t);
  job.approved = true;
  job.status = 'failed';
  delete job.awaitingReview;
  const edits = { revision: 0, lines: [body.line], tones: [body.tone] };
  saveSpeech(w, id, edits);
  const draft = speechDraft(w, id);
  assert.equal(job.approved, undefined);
  assert.equal(job.status, 'paused');
  assert.equal(job.awaitingReview, true);
  assert.equal(draft.revision, 1);
  assert.deepEqual([draft.lines[0].line, draft.lines[0].tone], [body.line, body.tone]);
  assert.throws(() => new Runner(w).resume(id), /Approve/);
  assert.throws(() => saveSpeech(w, id, edits), /Another window/);
  assert.throws(() => acceptSpeech(w, id, edits), /Another window/);
  acceptSpeech(w, id, { ...edits, revision: 1 });
  assert.equal(job.approved, true);
  assert.equal(job.awaitingReview, undefined);
});

const media = { skip: !process.env.CLIPSEED_YOUTUBE_MEDIA_TEST };
function toneFixture(dir) {
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-nostdin',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=220:sample_rate=24000:duration=1.5',
    path.join(dir, 'test.wav'),
  ]);
  const words = ['Which', 'is', 'me.'].map((w, i) => ({ w, start: i * 0.5, end: i * 0.5 + 0.48 }));
  fs.writeFileSync(path.join(dir, 'test.json'), JSON.stringify({ words }));
  return { audio: 'test.wav', timing: 'test.json' };
}

test('A confirmed sample is the same take the approved episode places into the shot', media, async (t) => {
  const { w, id, job, dir, body, beat } = reviewFixture(t);
  const take = toneFixture(dir);
  const calls = [];
  const services = {
    templates: async ({ withDelivery }) => {
      assert(withDelivery);
      return [{ id: 'fixture', name: 'Fixture', delivery: { speed: 1.05, stability: 0.35 } }];
    },
    speak: async (line, template, log, cancelled, options) => {
      calls.push([line, template, options.delivery]);
      return take;
    },
    uploads: dir,
  };
  const original = speechDraft(w, id);
  const sample = Buffer.from((await speechSample(w, id, body, services)).audio, 'base64');
  assert.equal(sample.toString('ascii', 0, 4), 'RIFF');
  assert.equal(sample.length, sample.readUInt32LE(40) + 44);
  assert(sample.length > 1.95 * 48000 && sample.length < 2.05 * 48000);
  assert.deepEqual(calls, [[body.line, 'fixture', { speed: 1.02, stability: 0.42 }]]);
  assert.deepEqual(speechDraft(w, id), original);
  assert.equal(job.approved, undefined);
  assert(!fs.readdirSync(dir).some((file) => file.startsWith('.audition')));
  acceptSpeech(w, id, { revision: 0, lines: [body.line], tones: ['dry'] });
  const approved = speechDraft(w, id);
  assert.equal(approved.revision, 1);
  assert.equal(approved.lines[0].tone, 'dry');
  assert(job.approved);
  const ctx = { ...services, job, dir, task: {}, checkpoint() {} };
  await checkVoice(ctx);
  const result = await narrate(ctx, approved.lines, 7);
  assert.deepEqual(calls[0], calls[1]);
  const wav = fs.readFileSync(result.file);
  const start = 44 + Math.round(beat.start * 24000) * 2;
  assert(sample.subarray(44).equals(wav.subarray(start, start + sample.length - 44)));
  assert(Math.abs(result.cues[0][0] - beat.start - 0.31) < 0.001);
  assert(result.cues[0][1] < beat.end);
  assert(!wav.subarray(44, start + Math.round(0.31 * 24000) * 2).some(Boolean));
  assert(!wav.subarray(start + sample.length).some(Boolean));
  // Count upward crossings over a full second away from fades.
  const data = new Int16Array(sample.buffer, sample.byteOffset + 44, (sample.length - 44) / 2);
  let crossings = 0;
  for (let i = 12000; i < 36000; i++) if (data[i - 1] < 0 && data[i] >= 0) crossings++;
  assert(Math.abs(crossings - 220 * 2 ** (-0.46 / 12)) < 1);
  assert(data.every((x) => Math.abs(x) <= 30000));
});

test('A short window gives up the pause before speeding up, and an overlong take stops', media, async (t) => {
  const { dir, beat, job } = reviewFixture(t);
  const take = toneFixture(dir);
  const ctx = { dir, uploads: dir, job, task: {}, checkpoint() {}, speak: async () => take };
  const render = (end, tone) => narrate(ctx, [{ ...beat, start: 0, end, tone, line: 'Which is me.' }], 2);
  const short = await render(1.6, 'dry');
  assert(short.cues[0][0] < 0.06);
  assert(short.cues[0][1] <= 1.6);
  const fitted = await render(1.38, 'natural');
  assert(fitted.cues[0][1] <= 1.38);
  assert.equal(fs.statSync(fitted.file).size, 44 + 48000 * 2);
  await assert.rejects(render(1.3, 'natural'), /Line 1 needs more time/);
  await assert.rejects(render(2, 'fake'), /supported delivery/);
});

test('Review offers quiet replay slots without moving the script or overlapping other lines', () => {
  const { creative, s } = example();
  s.chapters[0].events.push(
    { replay: true, start: 30, end: 38 },
    { replay: true, start: 38, end: 39 },
    { replay: true, start: 12, end: 19 },
  );
  const extended = withReplayWindows(creative, s);
  assert.equal(extended.script.length, 5);
  assert.equal(creative.script.length, 4);
  assert.deepEqual(extended.script.slice(0, 4), creative.script);
  assert.deepEqual(
    extended.script.slice(-1).map((b) => [b.role, b.line, b.start, b.end, b.cap]),
    [['replay', '', 30.3, 37.65, 15]],
  );
  assert.equal(withReplayWindows(extended, s), extended);
});

function pauseExample() {
  const words = [
    { w: 'Who?', start: 0.09, end: 0.68 },
    { w: 'Me!', start: 1.9, end: 2.56 },
  ];
  const raw = Buffer.alloc(3 * rate * 2);
  for (const w of words) {
    for (let i = Math.round(rate * w.start); i < rate * w.end; i++)
      raw.writeInt16LE(Math.round(4000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 2 * i);
  }
  return { words, raw, lines: words.map((w) => w.w) };
}

test('Batched commentary requires both matching words and a quiet cut between them', () => {
  const { raw, words, lines } = pauseExample();
  const chunks = splitPerformance(raw, words, lines);
  assert.equal(chunks.length, 2);
  assert(chunks.every((x) => x.audio.toString('ascii', 8, 12) === 'WAVE'));
  assert(Math.abs(chunks[1].timing[0].start - 0.07) < 0.004);
  assert(chunks[0].audio.length < rate * 2);
  assert.deepEqual(splitPerformance(raw, words, ['What?', 'Me!']), []);
  const splitWord = [words[0], { ...words[1], start: words[1].start - 0.21 }];
  assert.equal(splitPerformance(raw, splitWord, lines).filter(Boolean).length, 0);
  const earlySound = [words[0], { ...words[1], start: words[1].start + 0.14 }];
  assert.equal(splitPerformance(raw, earlySound, lines).filter(Boolean).length, 0);
  assert.equal(splitPerformance(Buffer.alloc(raw.length, 40), words, lines).filter(Boolean).length, 0);
  const restart = Buffer.from(raw);
  for (let i = Math.round(2.89 * rate); i < 3 * rate; i++)
    restart.writeInt16LE(Math.round(3500 * Math.sin(i / 10)), i * 2);
  const retry = splitPerformance(restart, words, lines);
  assert(retry[0]);
  assert.equal(retry[1], undefined);
  const rows = Array.from({ length: 37 }, (_, i) => ({
    line: 'w'.repeat(20 + 3 * i),
    tone: i % 3 ? 'dry' : 'urgent',
  }));
  const groups = packs(rows);
  assert.equal(groups.flat().length, rows.length);
  assert(
    groups.every(
      (g) =>
        g.length <= 10 &&
        g.map((x) => x.line).join('\n\n').length <= 540 &&
        g.every((b) => b.tone === g[0].tone),
    ),
  );
});

test(
  'A grouped read caches its clean splits, with no extra orders for repeats or previews',
  media,
  async (t) => {
    const { dir, job } = reviewFixture(t);
    const { raw, words, lines } = pauseExample();
    fs.writeFileSync(path.join(dir, 'pack.wav'), Buffer.concat([wavHeader(raw.length / 2), raw]));
    fs.writeFileSync(path.join(dir, 'pack.json'), JSON.stringify({ words }));
    const ctx = { job, task: {}, uploads: dir, voiceSettings: { speed: 1, stability: 0.35 } };
    let calls = 0;
    const provider = async (text, template, log, cancelled, { delivery }) => {
      calls++;
      assert.equal(text, 'Who? {{pause=1.25}}\n\nMe!');
      assert.equal(template, 'fixture');
      assert.equal(delivery, undefined);
      return { audio: 'pack.wav', timing: 'pack.json' };
    };
    const rows = [...lines, lines[0]].map((line) => ({ line, tone: 'natural' }));
    const request = (reader, line) =>
      reader(
        line,
        'fixture',
        () => {},
        () => false,
        {},
      );
    const read = takeReader(ctx, rows, provider);
    const first = await request(read, lines[0]),
      second = await request(read, lines[1]);
    assert.notEqual(first.audio, second.audio);
    assert.deepEqual(await request(read, lines[0]), first);
    assert.deepEqual(await request(takeReader(ctx, [rows[1]], provider), lines[1]), second);
    assert.equal(calls, 1);
    assert.equal(job.warnings, undefined);
    assert(fs.existsSync(path.join(dir, second.timing)));
  },
);

test('Missing group word times fall back to separate lines once', async (t) => {
  const { dir, job } = reviewFixture(t);
  const ctx = { job, task: {}, uploads: dir, voiceSettings: { speed: 1, stability: 0.35 } };
  const scripts = ['Who?', 'Me!'];
  const requests = [];
  const read = takeReader(
    ctx,
    scripts.map((line) => ({ line, tone: 'natural' })),
    async (text) => {
      requests.push(text);
      return { audio: 'cached.mp3', timing: '' };
    },
  );
  for (const line of scripts)
    await read(
      line,
      'fixture',
      () => {},
      () => false,
      {},
    );
  assert.deepEqual(requests, ['Who? {{pause=1.25}}\n\nMe!', ...scripts]);
  assert.match(job.warnings[0], /separately/);
});

test('A saved cut keeps vocal cues separate and respects the director’s exact word', async () => {
  const p = { id: 'p' },
    w = { state: { renders: [{ project: p.id, ref: 'film' }] } };
  const request = {
    mode: 'voice',
    source: 'film',
    template: 'luke',
    commentary: 'streamer',
    acting: true,
    rewrite: true,
  };
  assert.equal(options(request, w, p).acting, true);
  assert.throws(() => options({ ...request, commentary: 'classic' }, w, p), /Vocal acting/);
  assert.throws(() => options({ ...request, template: '' }, w, p), /Vocal acting/);
  const { ctx, creative, s } = example();
  ctx.job.youtube = options(request, w, p);
  ctx.ask = async (prompt) => {
    assert.match(prompt, /chuckle, gasp/);
    return JSON.stringify({
      beats: creative.script.map(({ line, id }) => ({
        id,
        line,
        tone: 'natural',
        ...(id === 1
          ? { acting: { reaction: 'sigh', before: 'touched', word: 'touched', shape: 'fall' } }
          : {}),
      })),
    });
  };
  const result = await scriptForCut(ctx, s, creative);
  assert.deepEqual(result.script[1].acting, {
    reaction: { kind: 'sigh', at: 1 },
    words: [{ at: 1, shape: 'fall', strength: 2 }],
  });
  assert.deepEqual(
    result.script.map((b) => b.line),
    creative.script.map((b) => b.line),
  );
  assert(!creative.script.some((b) => b.acting));
});

test('Cues are validated before a voice lookup, survive a save and clear when words change', async (t) => {
  const { w, id, job, body } = reviewFixture(t);
  const acting = { reaction: { kind: 'chuckle', at: 2 }, words: [{ at: 0, shape: 'rise', strength: 2 }] };
  const edit = { revision: 0, lines: [body.line], tones: ['natural'], acting: [acting] };
  assert.throws(() => saveSpeech(w, id, edit), /vocal acting/i);
  job.youtube.acting = true;
  const disallowed = {
    templates: async () => assert.fail('No lookup'),
    speak: async () => assert.fail('No speech'),
  };
  for (const bad of [
    { reaction: { kind: 'laugh] malicious', at: 0 } },
    { reaction: { kind: 'constructor', at: 0 } },
    { reaction: { kind: 'chuckle', at: 4 } },
    { words: [{ at: 0, shape: '__proto__' }] },
    { words: [{ at: 1.2, shape: 'accent' }] },
    { words: [{ at: 2, shape: 'fall', strength: 4 }] },
    {
      words: [
        { at: 2, shape: 'fall' },
        { at: 2, shape: 'rise' },
      ],
    },
    { model: 'override' },
  ]) {
    await assert.rejects(speechSample(w, id, { ...body, acting: bad }, disallowed), /vocal acting/i);
    assert.throws(() => saveSpeech(w, id, { ...edit, acting: [bad] }), /vocal acting/i);
  }
  await assert.rejects(
    speechSample(
      w,
      id,
      { ...body, acting },
      { ...disallowed, templates: async () => [{ id: 'fixture', name: 'other' }] },
    ),
    /compatible/,
  );
  assert.throws(() => saveSpeech(w, id, { ...edit, lines: [''] }), /vocal acting/i);
  saveSpeech(w, id, edit);
  assert.deepEqual(speechDraft(w, id).lines[0].acting, acting);
  saveSpeech(w, id, { ...edit, revision: 1, acting: undefined });
  assert.deepEqual(speechDraft(w, id).lines[0].acting, acting);
  saveSpeech(w, id, { revision: 2, lines: ['Completely different.'] });
  assert.equal(speechDraft(w, id).lines[0].acting, undefined);
  saveSpeech(w, id, { ...edit, revision: 3 });
  acceptSpeech(w, id, { ...edit, revision: 4, acting: [null] });
  assert.equal(speechDraft(w, id).lines[0].acting, undefined);
});

test(
  'A long acting sample plays to the end with a warning and cannot spill into the actual cut',
  media,
  async (t) => {
    const { w, id, job, body, dir, beat } = reviewFixture(t);
    job.youtube.acting = true;
    const take = toneFixture(dir);
    const script = {
      ...beat,
      start: 0,
      end: 1,
      line: body.line,
      tone: 'natural',
      acting: { reaction: { kind: 'gasp', at: 0 } },
    };
    fs.writeFileSync(path.join(dir, 'draft.json'), JSON.stringify({ creative: { script: [script] } }));
    const services = {
      templates: async () => [{ id: 'fixture', name: 'Fixture', canAct: true }],
      speak: async (text) => {
        assert.equal(text, '[gasps] Which is me.');
        return take;
      },
      uploads: dir,
    };
    const before = speechDraft(w, id);
    const result = await speechSample(w, id, { ...body, tone: 'natural', acting: script.acting }, services);
    const wav = Buffer.from(result.audio, 'base64');
    assert.equal(result.overrun, true);
    assert.match(result.notes[0], /1.50 s.*1.00 s.*Line 1 needs more time/);
    assert.equal(wav.length, 44 + 1.5 * 48000);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert(wav.subarray(-1200).some(Boolean));
    assert.deepEqual(speechDraft(w, id), before);
    assert(!job.approved);
    const ctx = { ...services, dir, job, task: {}, checkpoint() {} };
    await checkVoice(ctx);
    await assert.rejects(narrate(ctx, [script], 2), /Line 1 needs more time/);
    assert(!fs.existsSync(path.join(dir, 'voice.wav')));
  },
);
