import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';
import { longFormRoutes } from '../server/routes/long-form.js';
import { Workspace, draft } from '../server/long-form/store.js';
import { defaults } from '../ui/long-form/model.js';
import { lukeName } from '../ui/long-form/commentary.js';
import { options } from '../server/long-form/youtube/research.js';

async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'beamng-defaults-'));
  const paths = Object.fromEntries(['home', 'game', 'obs', 'beam'].map((x) => [x, path.join(root, x)]));
  const ui = fileURLToPath(new URL('../ui', import.meta.url));
  const old = process.env.LUMEAN_KEY;
  process.env.LUMEAN_KEY = 'fixture';
  const request = globalThis.fetch;
  const apiCalls = [];
  const account = { names: ['Gym Motion', 'Someone else called Luke', lukeName] };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    apiCalls.push([init.method, new URL(url).pathname]);
    assert.equal(init.method, 'GET');
    assert.equal(new URL(url).pathname, '/api/public/templates');
    const items = account.names.map((name, id) => ({
      name,
      id: 'voice-' + id,
      service_key: 'elevenlabs',
      config: { tts_settings: { model_id: 'eleven_multilingual_v2', voice_id: 'fixture' } },
    }));
    return Response.json({ data: { items } });
  });
  const app = express();
  app.use(express.json());
  app.use('/api/long-form', longFormRoutes(paths));
  app.get('/long-form', (_, res) => res.sendFile(ui + '/long-form/index.html'));
  app.use(express.static(ui));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    server.close();
    if (old === undefined) delete process.env.LUMEAN_KEY;
    else process.env.LUMEAN_KEY = old;
    fs.rmSync(root, { recursive: true, force: true });
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const api = async (route, body, status = 200) => {
    const res = await request(
      origin + '/api/long-form' + route,
      body === undefined
        ? {}
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    );
    const data = await res.json();
    assert.equal(res.status, status, data.message);
    return data;
  };
  return { paths, api, origin, account, apiCalls };
}

test('Luke defaults are verified once and copied only to new BeamNG episodes', async (t) => {
  const { paths, api, account, apiCalls } = await fixture(t);
  const original = await api('/projects', { concept: 'Earlier shoot' });
  const before = await api('/state');
  const on = { ...defaults, defaultLuke: true };
  account.names.pop();
  await api('/settings', on, 400);
  account.names.push(lukeName, lukeName);
  await api('/settings', on, 400);
  assert.deepEqual((await api('/state')).settings, before.settings);
  account.names.pop();
  const saved = await api('/settings', on);
  assert.equal(saved.lukeTemplate, 'voice-2');
  assert.equal((await api('/settings', { ...defaults, fps: 30 })).lukeTemplate, 'voice-2');
  const next = await api('/projects', { concept: 'Future challenge', template: 'bridge-plan' });
  assert.equal(next.lukeTemplate, 'voice-2');
  assert(!draft(next).lukeTemplate);
  const edited = await api('/projects/' + next.id, { ...next, name: 'New name', lukeTemplate: 'wrong' });
  assert.equal(edited.lukeTemplate, next.lukeTemplate);
  const off = await api('/settings', { ...defaults, defaultLuke: false });
  assert(!off.lukeTemplate);
  assert(!(await api('/projects', { concept: 'Game sound' })).lukeTemplate);
  const w = new Workspace(paths);
  assert.deepEqual(w.project(original.id), original);
  assert.equal(w.project(next.id).lukeTemplate, 'voice-2');
  assert.equal(apiCalls.length, 3);
  assert.deepEqual(w.state.jobs, []);
  assert.deepEqual(w.state.renders, []);
  for (const mode of ['produce', 'finish']) {
    const opts = (input = {}) => options({ mode, ...input }, w, edited);
    const o = opts();
    assert.equal(o.template, 'voice-2');
    assert(o.acting && o.reviewVoice && o.commentary === 'streamer');
    assert(opts({ reviewVoice: false }).reviewVoice);
    assert(!opts({ template: 'voice-2', reviewVoice: false }).reviewVoice);
    assert(!opts({ template: '' }).template);
    assert(!opts({ template: 'another' }).acting);
    assert(!opts({ acting: false }).acting);
    assert(!opts({ commentary: 'classic' }).acting);
    assert(!opts({ transcribe: true }).template);
    assert(!opts({ transcript: 'An existing caption' }).template);
    assert(!options({ mode }, w, original).template);
  }
  assert(!options({ mode: 'plan' }, w, edited).template);
  w.state.renders.push({ ref: 'voiced', addedVoice: true, project: edited.id });
  assert(!options({ mode: 'package' }, w, edited).template);
  for (const clip of [{ ref: 'voiced' }, { ref: 'ordinary', audioRef: 'voiced' }]) {
    edited.chapters[0].clips = [clip];
    assert(!options({ mode: 'finish' }, w, edited).template);
  }
});

test(
  'A new episode opens with Luke, live acting and review. Its audio override stays local.',
  { skip: !process.env.PULT_CHROME, timeout: 35000 },
  async (t) => {
    const { api, origin, apiCalls } = await fixture(t);
    const old = await api('/projects', { concept: 'Older project' });
    await api('/settings', { ...defaults, defaultLuke: true });
    const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const open = async (id) => {
      await page.goto(origin + '/long-form?tab=YouTube&project=' + id, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-yt=mode]');
      await page.select('[data-yt=mode]', 'produce');
    };
    await open(old.id);
    assert(await page.$('[data-do=ytVoices]'));
    await page.select('[data-yt=commentary]', 'classic');
    const next = await api('/projects', { concept: 'Barrel challenge' });
    await open(next.id);
    const check = () =>
      page.evaluate(() => [
        document.querySelector('[data-yt=template]').value,
        document.querySelector('[data-yt=commentary]').value,
        !!document.querySelector('[data-yt=acting]')?.checked,
        !!document.querySelector('[data-yt=reviewVoice]')?.checked,
      ]);
    const expected = ['voice-2', 'streamer', true, true];
    assert.deepEqual(await check(), expected);
    await page.select('[data-yt=mode]', 'finish');
    assert.deepEqual(await check(), expected);
    await page.select('[data-yt=template]', '');
    await open(next.id);
    assert.deepEqual(await check(), ['', 'streamer', false, false]);
    const last = await api('/projects', { concept: 'Third project' });
    await open(last.id);
    assert.deepEqual(await check(), expected);
    await page.click('#settings');
    assert(await page.$eval('[data-key=defaultLuke]', (el) => el.checked));
    assert.deepEqual(errors, []);
    assert.equal(apiCalls.length, 1);
    assert.deepEqual(await api('/jobs'), []);
  },
);
