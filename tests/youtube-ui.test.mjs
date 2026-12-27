import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import express from 'express';
import puppeteer from 'puppeteer-core';
import { longFormRoutes } from '../server/routes/long-form.js';

test(
  'YouTube planning in Chrome preserves manual controls, renders safely, and saves choices across reloads',
  { skip: !process.env.PULT_CHROME, timeout: 70000 },
  async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-yt-browser-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    const app = express();
    const ui = fileURLToPath(new URL('../ui', import.meta.url));
    app.use(express.json({ limit: '10mb' }));
    app.use(
      '/api/long-form',
      longFormRoutes(Object.fromEntries(['home', 'game', 'obs', 'beam'].map((k) => [k, path.join(root, k)]))),
    );
    app.get('/long-form', (_, res) => res.sendFile(path.join(ui, 'long-form/index.html')));
    app.use(express.static(ui));
    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    t.after(() => server.close());
    const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const action = (op) => page.click('[data-do="' + op + '"]');
    const origin = 'http://127.0.0.1:' + server.address().port;
    await page.goto(origin + '/long-form?tab=YouTube');
    await page.waitForSelector('[data-yt=mode]');
    assert.equal(await page.$eval('[data-yt=mode]', (el) => el.value), 'plan');
    assert(await page.$eval('[data-yt=idea]', (el) => el.checked));
    assert.equal(await page.$eval('[data-yt=commentary]', (el) => el.value), 'streamer');
    await page.select('[data-yt=commentary]', 'classic');
    await page.reload();
    await page.waitForSelector('[data-yt=commentary]');
    assert.equal(await page.$eval('[data-yt=commentary]', (el) => el.value), 'classic');
    await page.select('[data-yt=commentary]', 'streamer');
    assert(await page.$('[data-key=description]'));
    const sample = path.join(root, 'sample.json');
    fs.writeFileSync(
      sample,
      JSON.stringify(
        [10, 20, 15, 300].map((views, i) => ({
          channel: 'Comparisons',
          views,
          title: 'Can the Pigeon jump ' + i + ' buses? <img src=x onerror="window.pwned=1">',
        })),
      ),
    );
    await page.click('[data-section=inputs] summary');
    const videoList = await page.$('[data-upload=videos]');
    await videoList.uploadFile(sample);
    await page.waitForSelector('[data-do="ytRemove:videos"]');
    await action('ytStart');
    await page.waitForSelector('.yt-option', { timeout: 12000 });
    assert.equal(await page.$$eval('.yt-option', (els) => els.length), 3);
    const choice = await page.$eval('.yt-title', (el) => el.textContent);
    assert.equal(
      await page.$eval('[data-section=rankings] summary', (el) => el.textContent),
      'All 10 title options',
    );
    assert(await page.$('[data-section=research]'));
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    for (const width of [390, 1024, 1366]) {
      await page.setViewport({ width, height: 840 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert(await page.$eval('#panel', (el) => el.scrollWidth <= el.offsetWidth));
    }
    await page.select('[data-yt=opening]', '3');
    await action('ytApply:0');
    await page.click('#dialogBody [data-do^="ytUse:"]');
    await page.waitForSelector('[data-do="tab:Plan"][aria-current]');
    await action('tab:YouTube');
    assert.equal(await page.$eval('[data-key=title]', (el) => el.value), choice);
    assert.equal(await page.$eval('[data-yt=mode]', (el) => el.value), 'produce');
    assert(await page.$eval('[data-yt=plan]', (el) => el.value));
    await page.reload();
    await page.waitForSelector('.yt-option');
    assert.equal(await page.$eval('[data-key=title]', (el) => el.value), choice);
    assert.equal(await page.$eval('[data-yt=opening]', (el) => el.value), '3');
    assert(await page.$eval('[data-yt=plan]', (el) => el.value));
    await page.click('#history');
    await page.click('#dialogBody [data-do^="ytKit:"]');
    await page.waitForSelector('.yt-option');
    assert(!(await page.$eval('#modal', (el) => el.open)));
    // Exercise the real speech review handler using a local draft. No voice service is called.
    const review = await page.evaluate(async () => {
      const { lineEditor, reviewSpeech, progressInfo } = await import('/long-form/youtube.js');
      const root = document.getElementById('dialogBody');
      root.innerHTML = lineEditor('example', {
        revision: 0,
        voice: 'Fixture',
        lines: [
          { start: 0, end: 3, role: 'hook', cap: 4, visual: 'Look at wheels', line: 'Can we jump?' },
          { start: 4, end: 7, role: 'close', cap: 5, visual: 'The landing', line: '' },
        ],
      });
      const inputs = root.querySelectorAll('textarea');
      reviewSpeech(root);
      const summary = () => root.querySelector('[data-speech-total]').textContent;
      const action = root.querySelector('button');
      const before = summary();
      const change = (s) => {
        inputs[0].value = s;
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        return action.disabled;
      };
      const invalid = [change('Three words over the planned word budget'), change('<SSML>'), change('')];
      const valid = !change('Can we stop?');
      const output = document.createElement('div');
      output.innerHTML = progressInfo({
        message: '<img src=x>',
        status: 'running',
        totalTakes: 36,
        verified: 9,
      });
      const meter = output.querySelector('progress');
      return { before, valid, invalid, percent: meter.position, escaped: !output.querySelector('img') };
    });
    assert.deepEqual(review.invalid, [true, true, true]);
    assert.equal(review.valid, true);
    assert.equal(review.percent, 0.25);
    assert.equal(review.escaped, true);
    assert.match(review.before, /3 words.*12 characters/);
    // A directed draft has independent controls for saving, sampling and approving.
    const directed = await page.evaluate(async () => {
      const { lineEditor, reviewSpeech } = await import('/long-form/youtube.js');
      const root = document.getElementById('dialogBody');
      root.innerHTML = lineEditor('fixture', {
        revision: 1,
        voice: 'Test',
        commentary: 'streamer',
        rewritten: true,
        lines: [
          { start: 0, end: 3, role: 'result', visual: 'Bus contact', cap: 5, line: 'Me.', tone: 'dry' },
          { start: 4, end: 8, role: 'replay', visual: 'Slow motion', cap: 7, line: '', tone: 'natural' },
        ],
      });
      reviewSpeech(root);
      const disabled = () => [...root.querySelectorAll('button')].map((el) => el.disabled);
      const first = root.querySelector('[data-speech]');
      const on = disabled();
      first.value = '[laughs]';
      first.dispatchEvent(new Event('input', { bubbles: true }));
      const invalid = disabled();
      first.value = 'Who is driving?';
      root.dataset.sampling = 'fixture';
      reviewSpeech(root);
      const busy = disabled();
      delete root.dataset.sampling;
      const tone = root.querySelector('[data-tone]');
      tone.value = 'urgent';
      tone.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        on,
        invalid,
        busy,
        after: disabled(),
        note: root.querySelector('[data-delivery-note]').textContent,
      };
    });
    assert.equal(directed.on.filter(Boolean).length, 1);
    assert(directed.invalid.every(Boolean));
    assert(directed.busy.every(Boolean));
    assert.deepEqual(directed.on, directed.after);
    assert.match(directed.note, /quicker/);
    const acting = await page.evaluate(async () => {
      const { lineEditor, reviewSpeech, inputsFor } = await import('/long-form/youtube.js');
      const { readActing } = await import('/long-form/acting.js');
      const root = document.getElementById('dialogBody');
      const legacy = root.querySelectorAll('[data-acting]').length;
      const ui = {
        yt: { mode: 'finish', template: 'demo', commentary: 'streamer', acting: true },
        state: {},
        voices: [{ id: 'demo', canAct: true }],
      };
      const enabled = [inputsFor(ui).acting];
      ui.yt.commentary = 'classic';
      enabled.push(inputsFor(ui).acting);
      ui.yt.commentary = 'streamer';
      ui.voices[0].canAct = false;
      enabled.push(inputsFor(ui).acting);
      root.innerHTML = lineEditor('fixture', {
        revision: 2,
        voice: 'Luke',
        commentary: 'streamer',
        acting: true,
        lines: [
          {
            start: 0,
            end: 3.14,
            role: 'result',
            cap: 6,
            visual: 'Score',
            line: 'Nine. Really?',
            tone: 'dry',
            acting: { reaction: { kind: 'chuckle', at: 1 } },
          },
          {
            start: 4,
            end: 8,
            role: 'replay',
            cap: 6,
            visual: 'Last run',
            line: 'Hold hold hold.',
            tone: 'urgent',
          },
        ],
      });
      reviewSpeech(root);
      const [first, row] = root.querySelectorAll('[data-read]');
      const warned = !first.querySelector('[data-timing-risk]').hidden;
      const approve = root.querySelector('[data-do^="ytApprove:"]');
      const save = root.querySelector('[data-do^="ytSave:"]');
      const estimateOnly = !approve.disabled;
      first.querySelector('[data-listen]').append(document.createElement('audio'));
      first.querySelector('[data-listen]').toggleAttribute('data-overrun', true);
      reviewSpeech(root);
      const measured =
        first.querySelector('[data-timing-risk]').hidden &&
        approve.disabled &&
        !save.disabled &&
        root.querySelector('[data-speech-total]').textContent.includes('Shorten line 1');
      first.querySelector('[data-clear-acting]').click();
      const cleared =
        !approve.disabled && first.querySelector('[data-timing-risk]').hidden && !readActing(first);
      const change = (sel, val) => {
        const el = row.querySelector(sel);
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      row.querySelector('[data-at="1"]').click();
      change('[data-contour]', 'rise');
      change('[data-amount]', 3);
      change('[data-reaction]', 'inhale');
      change('[data-before]', 2);
      row.querySelector('[data-at="0"]').click();
      const label = row.querySelector('[data-act-note]').textContent;
      const cues = readActing(row);
      change('textarea', 'Hold, hold HOLD!');
      const kept = readActing(row);
      change('textarea', 'Wait hold hold.');
      const reset = readActing(row);
      change('textarea', '');
      const hidden = row.querySelector('[data-acting]').hidden;
      return { legacy, enabled, warned, estimateOnly, measured, cleared, cues, label, kept, reset, hidden };
    });
    assert.equal(acting.legacy, 0);
    assert.deepEqual(acting.enabled, [true, false, false]);
    assert(acting.warned && acting.estimateOnly && acting.measured && acting.cleared && acting.hidden);
    assert.deepEqual(acting.cues, {
      reaction: { kind: 'inhale', at: 2 },
      words: [{ at: 1, shape: 'rise', strength: 3 }],
    });
    assert.match(acting.label, /#3.*#2.*strong/);
    assert.deepEqual(acting.kept, acting.cues);
    assert.equal(acting.reset, null);
    assert.deepEqual(errors, []);
  },
);
