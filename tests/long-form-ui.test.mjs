// Opt in with CLIPSEED_MEDIA_TEST pointing at the local BeamNG archive.
// Only the isolated test workspace receives writes. Never contact the live filming setup.
import test from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

test(
  'Chrome keeps Shorts, Stories and BeamNG drafts separate during a footage check',
  {
    skip: !process.env.CLIPSEED_MEDIA_TEST || !process.env.PULT_CHROME,
    timeout: 90000,
  },
  async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-browser-'));
    const port = 3976,
      origin = 'http://127.0.0.1:' + port;
    const server = spawn(process.execPath, ['server.js'], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: '127.0.0.1',
        CLIPSEED_BEAMNG: process.env.CLIPSEED_MEDIA_TEST,
        CLIPSEED_LONG_FORM: tmp,
        CLIPSEED_OBS: path.join(tmp, 'obs'),
        CLIPSEED_GAME: path.join(tmp, 'game'),
        STUDIO_UPDATE_DIR: tmp,
        STUDIO_UPDATE_TOKEN: 'test-' + process.pid,
        STUDIO_RENDERS: path.join(tmp, 'shorts'),
      },
    });
    t.after(() => {
      server.kill();
      fs.rmSync(tmp, { force: true, recursive: true });
    });
    for (let i = 0; i < 60; i++) {
      if (
        await fetch(origin + '/api/health')
          .then((r) => r.json())
          .then((x) => x.instance === 'test-' + process.pid)
          .catch(() => false)
      )
        break;
      await delay(150);
    }
    assert.equal((await (await fetch(origin + '/api/health')).json()).instance, 'test-' + process.pid);
    const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME });
    t.after(() => browser.close());
    const page = await browser.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewport({ width: 1366, height: 768 });
    await page.goto(origin + '/');
    await page.waitForSelector('#styleCards button');
    await page.type('#brief', 'Shorts test draft');
    async function switchTo(target) {
      if (target === '/long-form') {
        await page.click('.workspaces button[data-form="long"]');
        await page.waitForSelector('.productions a[href="/long-form"]', { visible: true });
      }
      const path = target === '/' ? '/?form=short' : target;
      await Promise.all([page.waitForNavigation(), page.click('a[href="' + path + '"]')]);
      await page.waitForSelector(target === '/long-form' ? '#projects option' : '#styleCards button');
      assert.equal(await page.$$eval('header .workspaces', nav => nav.length), 1);
    }
    await page.click('.workspaces button[data-form="long"]');
    await page.waitForSelector('#styleCards [data-style="whatif"][aria-pressed="true"]');
    await page.type('#brief', 'An animated story');
    await page.select('#targetLength', '480');
    const action = (op) => page.click('[data-do="' + op + '"]');
    await switchTo('/long-form');
    await page.waitForFunction(() => document.querySelector('#preview').duration > 503);
    assert.equal(await page.$$eval('#strip button', (els) => els.length), 6);
    await action('tab:YouTube');
    assert.match(await page.$eval('[data-key="description"]', (e) => e.value), /sounds from other takes/);
    assert.match(await page.$eval('[data-key="tags"]', (e) => e.value), /^#BeamNGDrive/);
    const text = await page.$eval('#txt', (a) => decodeURIComponent(a.href));
    assert.equal((text.match(/00:00 The seesaw/g) || []).length, 1);
    await action('tab:Plan');
    await action('chapter:3');
    await page.waitForFunction(() => Math.abs(document.querySelector('#preview').currentTime - 269.05) < 0.1);
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#preview').currentTime > 269.2);
    await page.click('#play');
    for (const width of [390, 1024, 1440]) {
      await page.setViewport({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.click('#new');
    await page.type('#modal textarea', 'Pickup jumping over buses');
    await action('create');
    await page.waitForFunction(() => document.querySelector('#projects').value !== 'bridge');
    await page.type('#panel textarea', ' in the rain');
    await switchTo('/?form=long');
    assert.equal(await page.$eval('#brief', (e) => e.value), 'An animated story');
    assert.equal(await page.$eval('#targetLength', (e) => e.value), '480');
    await switchTo('/long-form');
    assert.match(await page.$eval('#panel textarea', (e) => e.value), /rain/);
    await switchTo('/');
    assert.equal(await page.$eval('#brief', (e) => e.value), 'Shorts test draft');
    await switchTo('/long-form');
    assert.match(await page.$eval('#panel textarea', (e) => e.value), /rain/);
    await action('tab:Capture');
    assert.equal(await page.$eval('[data-key="c.buses"]', (el) => el.value), '1');
    await page.select('[data-key="c.buses"]', '3');
    await action('health');
    await page.waitForSelector('[data-do="install"]');
    assert.ok(await page.$eval('[data-do="shoot"]', (el) => el.disabled));
    assert.ok(await page.$eval('[data-do="test"]', (el) => el.disabled));
    await page.click('#export');
    assert.ok(await page.$eval('[data-do="export"]', (el) => el.disabled));
    await action('fix:0,-1');
    await page.waitForSelector('[data-take]');
    await action('tab:Footage');
    await page.waitForSelector('[data-take]');
    await page.type('input[type=search]', 'h1');
    if (!(await page.$eval('[data-take]', (el) => el.checked))) await page.click('[data-take]');
    await action('check');
    await page.waitForFunction(() => document.querySelector('#jobCount').textContent === '1');
    await switchTo('/');
    assert.equal(await page.$eval('#brief', (e) => e.value), 'Shorts test draft');
    assert.equal((await (await fetch(origin + '/api/history')).json()).length, 0);
    await switchTo('/long-form');
    await page.waitForFunction(() => document.querySelector('#activity').textContent.includes('done'));
    await page.type('input[type=search]', 'h1');
    await page.waitForSelector('.line .ok');
    assert.equal(await page.$eval('[data-take]', (el) => el.checked), true);
    await action('edit');
    await page.waitForFunction(
      () =>
        document.querySelector('#total').textContent.includes('00:') &&
        !document.querySelector('#total').textContent.endsWith('00:00'),
    );
    await page.click('#edit');
    await action('cut:0');
    await page.waitForFunction(() => document.querySelector('#preview').readyState >= 1);
    await page.focus('[data-key="k.offset"]');
    await page.keyboard.press('End');
    await page.keyboard.type('25');
    await action('previewCut');
    await page.waitForFunction(() => document.querySelector('#preview').videoWidth === 960);
    await page.click('#play');
    await action('tab:Capture');
    assert.equal(await page.$eval('[data-key="c.buses"]', (el) => el.value), '3');
    await action('tab:YouTube');
    await action('thumbnail');
    await page.waitForSelector('#thumbnail');
    await page.waitForFunction(() => document.querySelector('#thumbnail').naturalWidth === 1920);
    assert.deepEqual(errors, []);
  },
);
