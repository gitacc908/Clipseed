import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  checkedActing,
  actedText,
  dialogueTimings,
  directActing,
  breathWindow,
} from '../server/long-form/youtube/acting.js';
import { narrate, lineCaptions, liftBreath } from '../server/long-form/youtube/narration.js';
import { rate, wavHeader, quietEdges, pcm } from '../server/long-form/youtube/takes.js';
import { lumeanTakeId } from '../server/lumean.js';
import { shapes, reactions, directionNote, actingSeconds } from '../ui/long-form/commentary.js';

test('Only six named reactions become voice instructions. Positions distinguish repeated words.', () => {
  const line = 'Wait. Wait! Again?';
  for (const kind of Object.keys(reactions)) {
    for (const at of [0, 1, 3]) {
      const cues = checkedActing(line, { reaction: { kind, at } }, 0);
      const acted = actedText(line, cues);
      const tag = acted.match(/\[[a-z ]+\]/g);
      assert.equal(tag.length, 1);
      assert.equal(acted.split(tag[0])[0].trim(), line.split(' ').slice(0, at).join(' '));
      assert.equal(acted.replace(tag[0], '').replace(/\s+/g, ' ').trim(), line);
      assert(directionNote(line, cues).includes(reactions[kind]));
    }
  }
  const at = 1;
  const edits = Object.keys(shapes).map((shape) => checkedActing(line, { words: [{ shape, at }] }, 0));
  const delivery = { model: 'eleven_v4', speed: 1, stability: 0.5 };
  const id = (cues) => lumeanTakeId(actedText(line, cues), 'template', delivery);
  assert(edits.every((e) => id(e) === id(null)));
  assert.notEqual(id({ reaction: { at, kind: 'gasp' } }), id({ reaction: { at: 0, kind: 'gasp' } }));
  assert.notEqual(id({ reaction: { at, kind: 'sigh' } }), id({ reaction: { at, kind: 'gasp' } }));
  assert.equal(checkedActing('', {}, 1), undefined);
  assert.throws(() => checkedActing('Oh — no', { words: [{ at: 1, shape: 'rise' }] }, 0), /vocal acting/);
});

test('Vocal direction follows the actual words and does not crowd the hook or neighboring lines', () => {
  const script = [
    ['First one?', 'focus', 0, 4],
    ['Who parked the bus?', 'dry', 6, 11],
    ['Hey!', 'surprise', 12, 15],
    ['Wait!', 'surprise', 39, 39.55],
    ['Can it clear the bank?', 'focus', 41, 48],
    ['Oh! We made it!', 'relief', 70, 75],
    ['', 'natural', 80, 88],
  ].map(([line, tone, start, end], i) => ({ line, tone, start, end, role: i ? 'result' : 'hook' }));
  const out = directActing(script, [
    { reaction: 'laugh' },
    { reaction: 'chuckle', before: 'the', word: 'parked', shape: 'accent' },
    { reaction: 'gasp' },
    { reaction: 'gasp' },
    { word: 'absent', shape: 'accent', reaction: 'sigh', before: 'road' },
  ]);
  assert(!out[0].acting?.reaction);
  assert.deepEqual(out[1].acting.reaction, { kind: 'chuckle', at: 2 });
  assert.equal(out[1].acting.words[0].at, 1);
  for (const i of [2, 3, 4]) assert(!out[i].acting?.reaction);
  assert.equal(out[5].acting.reaction.kind, 'exhale');
  assert(!out[6].acting);
  assert(!script.some((b) => b.acting));
  assert.deepEqual(
    out.map((b) => b.line),
    script.map((b) => b.line),
  );
});

test('Multiword and leading acting cues keep their sound and never become caption words', () => {
  const source = ['[bursts', 'out', 'laughing]', 'One', 'more.', '[gasps]', 'One', 'more!'].map((w, i) => ({
    w,
    start: i * 0.5,
    end: i * 0.5 + 0.4,
  }));
  const line = 'One more. One more!';
  const words = dialogueTimings(line, source, 4);
  assert.deepEqual(
    words.map((w) => w.start),
    [1.5, 2, 3, 3.5],
  );
  assert.deepEqual(dialogueTimings(line, source.slice(0, -1), 4), []);
  assert.deepEqual(dialogueTimings(line, [...source, { w: 'Oops', start: 3.9, end: 4 }], 4), []);
  assert.deepEqual(dialogueTimings('One more. Two more!', source, 4), []);
  const cues = lineCaptions(
    { line, start: 10, end: 14, acting: { reaction: { kind: 'gasp', at: 2 } } },
    words,
    4,
  );
  assert.deepEqual(
    cues.map((c) => c[2]),
    ['One more.', 'One more!'],
  );
  assert(cues[0][0] > 11.4 && cues[0][1] < 12.6 && cues[1][0] > 12.9);
  const split = dialogueTimings(
    "I'm here.",
    ['I', "'m", 'here'].map((w, i) => ({ w, start: i * 0.2, end: (i + 1) * 0.2 })),
    0.6,
  );
  assert.deepEqual(
    split.map((t) => t.w),
    ["I'm", 'here.'],
  );
});

const media = { skip: !process.env.CLIPSEED_YOUTUBE_MEDIA_TEST, timeout: 45000 };
function readFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acting-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const samples = rate * 3;
  const bytes = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++)
    bytes.writeInt16LE(Math.round(7200 * Math.sin((2 * Math.PI * 154 * i) / rate)), 2 * i);
  fs.writeFileSync(path.join(dir, 'take.wav'), Buffer.concat([wavHeader(samples), bytes]));
  const words = ['Hold', 'hold', 'hold.'].map((w, i) => ({ w, start: i, end: i + 1 }));
  fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify({ words }));
  const ctx = {
    task: {},
    checkpoint() {},
    dir,
    uploads: dir,
    job: { youtube: { template: 'fixture', acting: true, commentary: 'streamer' } },
    voiceSettings: { model: 'eleven_v4', speed: 1, stability: 0.5 },
    speak: async (text, template, log, cancelled, { delivery }) => {
      assert.equal(text, 'Hold hold hold.');
      assert.equal(delivery.model, 'eleven_v4');
      return { audio: 'take.wav', timing: 'words.json' };
    },
  };
  const beat = { start: 0.5, end: 3.5, line: 'Hold hold hold.', tone: 'natural' };
  async function render(shape, strength = 2) {
    const acting = shape ? { words: [{ at: 1, shape, strength }] } : undefined;
    const r = await narrate(ctx, [{ ...beat, acting }], 4);
    assert.equal(r.body.includes('[', 0), false);
    const wav = fs.readFileSync(r.file);
    assert.equal(wav.length, 44 + 4 * rate * 2);
    const data = new Int16Array(wav.buffer, wav.byteOffset + 44, rate * 4);
    assert(data.every((n) => Math.abs(n) < 30001));
    return { data, r };
  }
  return { ctx, beat, render };
}

test(
  'Local intonation alters only the second of three identical words with distinct rising and falling curves',
  media,
  async (t) => {
    const { render } = readFixture(t);
    const { data: base, r: first } = await render();
    const crossings = (x, at) => {
      const start = Math.round(at * rate);
      let count = 0;
      for (let i = start; i < start + rate * 0.32; i++) if (x[i] < 0 && x[i + 1] >= 0) count++;
      return count;
    };
    const power = (x) => x.slice(1.6 * rate, 2.4 * rate).reduce((s, n) => s + n * n, 0);
    for (const shape of Object.keys(shapes)) {
      const { data: x, r } = await render(shape, 3);
      assert.deepEqual(r.notes, []);
      assert.equal(r.body, first.body);
      assert.deepEqual(x.slice(0, 1.5 * rate), base.slice(0, 1.5 * rate));
      assert.deepEqual(x.slice(2.5 * rate), base.slice(2.5 * rate));
      const early = crossings(x, 1.56),
        late = crossings(x, 2.12);
      if (shape === 'rise') assert(late - early >= 6);
      if (shape === 'fall') assert(early - late >= 6);
      if (shape === 'higher') assert(early >= 54 && late >= 54);
      if (shape === 'lower') assert(early < 46 && late < 46);
      if (shape === 'accent') assert(power(x) > power(base) * 1.3);
      if (shape === 'soften') assert(power(x) < power(base) * 0.6);
    }
    assert.equal(
      crossings((await render('rise', 1)).data, 2.12) < crossings((await render('rise', 3)).data, 2.12),
      true,
    );
  },
);

test('Bad word timing gives a warning and never shifts a neighboring word', media, async (t) => {
  const { ctx, beat, render } = readFixture(t);
  const { data: base } = await render();
  ctx.speak = async () => ({ audio: 'take.wav' });
  const { data: x, r } = await render('rise');
  assert.deepEqual(x, base);
  assert.match(r.notes[0], /Line 1 .*word 2/);
  const fail = async () => assert.fail('A bad later line must stop before paying for the first');
  const bad = { ...beat, start: 4, end: 7, acting: { reaction: { at: 8, kind: 'gasp' } } };
  await assert.rejects(narrate({ ...ctx, speak: fail }, [beat, bad], 8), /vocal acting on line 2/);
  ctx.voiceSettings = { speed: 1, stability: 0.5 };
  await assert.rejects(narrate({ ...ctx, speak: fail }, [beat], 4), /vocal acting voice/);
});

test('Warn on tight mid-sentence reactions. Keep enough headroom for a quiet breath.', () => {
  assert(actingSeconds('Nine. Really?', 'dry', 'chuckle', 1) > 3.14);
  assert(actingSeconds('Oh!', 'surprise', 'gasp') < 2);
  const samples = Buffer.alloc(2 * rate);
  assert.equal(quietEdges(samples), undefined);
  // Quiet breath, an internal pause and a loud vowel ending at 850 ms.
  samples.writeInt16LE(-33, 2 * 0.12 * rate);
  samples.writeInt16LE(7300, 2 * (0.85 * rate - 1));
  assert.deepEqual(quietEdges(samples), { start: 2280, end: 21480 });
  samples.writeInt16LE(50, 0);
  samples.writeInt16LE(60, samples.length - 2);
  assert.equal(quietEdges(samples), undefined);
});

test(
  'A tight read reclaims outer silence before changing tempo, using the mix sample rate for all edits',
  media,
  async (t) => {
    const { ctx, beat, render } = readFixture(t);
    const take = path.join(ctx.dir, 'take.wav');
    const speed = 48000;
    const samples = speed * 4;
    const header = wavHeader(samples);
    header.writeUInt32LE(speed, 24);
    header.writeUInt32LE(speed * 2, 28);
    const data = Buffer.alloc(samples * 2);
    for (let i = 0.5 * speed; i < 3.5 * speed; i++)
      data.writeInt16LE(
        Math.round(5800 * Math.sin((2 * Math.PI * (i < 2.75 * speed ? 154 : 256) * i) / speed)),
        i * 2,
      );
    fs.writeFileSync(take, Buffer.concat([header, data]));
    const words = ['Hold', 'hold', 'hold.'].map((w, i) => ({ w, start: i + 0.5, end: i + 1.5 }));
    fs.writeFileSync(path.join(ctx.dir, 'words.json'), JSON.stringify({ words }));
    const original = await pcm(ctx.task, take, rate);
    const edges = quietEdges(original);
    const shorter = await pcm(ctx.task, take, rate, 1.04, edges);
    assert(shorter.length / (2 * rate) > 2.9 && shorter.length / (2 * rate) < 3);
    const { data: base, r } = await render();
    assert.equal(r.cues[0][0], beat.start);
    assert(base.slice(3.3 * rate, 3.4 * rate).some((x) => x > 4000));
    const { data: edited, r: result } = await render('fall', 3);
    assert.deepEqual(result.notes, []);
    assert(edited.slice(3.5 * rate).every((x) => x === 0));
    assert.deepEqual(edited.slice(0, 1.45 * rate), base.slice(0, 1.45 * rate));
    assert.deepEqual(edited.slice(2.55 * rate), base.slice(2.55 * rate));
    assert.notDeepEqual(edited.slice(1.6 * rate, 2.3 * rate), base.slice(1.6 * rate, 2.3 * rate));
  },
);

test('A quiet breath lifts within its confirmed timing. Missing tags, noise and adjacent syllables stay untouched.', () => {
  const direction = { reaction: { kind: 'inhale', at: 1 } };
  const words = [
    { w: 'Ready.', start: 0, end: 0.3 },
    { w: '[inhales]', start: 0.35, end: 0.8 },
    { w: 'Go!', start: 0.87, end: 1 },
  ];
  const timing = dialogueTimings('Ready. Go!', words, 1);
  const zone = breathWindow(direction, words, timing);
  assert.deepEqual(zone, { from: 0.35, to: 0.8 });
  assert(!breathWindow(direction, words, []));
  assert(!breathWindow(direction, timing, timing));
  assert(!breathWindow({ reaction: { kind: 'exhale', at: 1 } }, words, timing));
  assert(!breathWindow({ reaction: { kind: 'inhale', at: 0 } }, words, timing));
  for (const volume of [0, 50, 450, 3600]) {
    const raw = Buffer.alloc(2 * rate);
    for (let i = 0; i < rate; i++) raw.writeInt16LE(volume * (i % 2 ? 1 : -1), 2 * i);
    const initial = Buffer.from(raw);
    liftBreath(raw, zone);
    assert.deepEqual(raw.subarray(0, 0.35 * rate * 2), initial.subarray(0, 0.35 * rate * 2));
    assert.deepEqual(raw.subarray(0.8 * rate * 2), initial.subarray(0.8 * rate * 2));
    if (volume === 450) assert(Math.abs(raw.readInt16LE(rate)) === 1650);
    else assert.deepEqual(raw, initial);
  }
});

test('Automatic bowling reactions follow confirmed outcomes and leave room for the next impact', () => {
  const script = [
    ['Another 9.', 9, 0, 'natural'],
    ['One pin short.', 9, 14, 'natural'],
    ['There’s our first strike!', 10, 28, 'surprise'],
    ['Wait. We landed that?', 6, 61, 'surprise'],
    ['Wait. We landed that?', 8, 116, 'surprise'],
  ].map(([line, points, start, tone], i) => ({
    line,
    tone,
    start,
    end: start + (i === 4 ? 5 : 3.14),
    post: true,
    facts: { bowling: { points, inverted: i >= 3 } },
  }));
  assert.deepEqual(
    directActing(script).map((b) => b.acting?.reaction?.kind),
    ['chuckle', undefined, 'gasp', undefined, 'laugh'],
  );
  assert.equal(directActing([script[3]])[0].acting.reaction.kind, 'gasp');
  assert(!directActing([{ ...script[2], post: false }])[0].acting?.reaction);
});

test('A different reaction between two laughs does not reset their spacing', () => {
  const script = [0, 28, 56, 84].map((start) => ({ start, end: start + 6, line: 'Really?', tone: 'dry' }));
  const hints = ['laugh', 'sigh', 'chuckle', 'chuckle'].map((reaction) => ({ reaction }));
  assert.deepEqual(
    directActing(script, hints).map((b) => b.acting?.reaction?.kind),
    ['laugh', 'sigh', undefined, 'chuckle'],
  );
});
