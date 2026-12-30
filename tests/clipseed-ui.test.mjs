import { test } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

// Style tiles are laid out by ResizeObserver after the viewport and fonts settle.
const layout = page => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
});
const origin =
  process.env.STUDIO_BROWSER_TEST_URL && new URL(process.env.STUDIO_BROWSER_TEST_URL).origin;
test(
  'Clipseed fits the viewport and routes briefs, scripts, long scripts and language editions through Studio',
  { skip: !origin, timeout: 60000 },
  async (t) => {
    const browser = await puppeteer.launch({
      executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome',
      headless: true,
    });
    t.after(() => browser.close());
    const page = await browser.newPage(),
      requests = [],
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path === '/api/productions') return request.respond({contentType:'application/json',body:'{"productions":[]}'});
      if (path === '/api/requirements') return request.respond({ contentType: 'application/json', body: '{"ok":true}' });
      if (path === '/api/lumean/templates') return request.respond({ contentType: 'application/json', body: '{"templates":[]}' });
      if (
        request.method() === 'POST' &&
        ['/api/claude/auto', '/api/batch', '/api/languages'].includes(path)
      ) {
        requests.push({ path, data: JSON.parse(request.postData()) });
        return request.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'test-compact' }),
        });
      }
      if (path.endsWith('/test-compact'))
        return request.respond({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'cancelled', stage: 'End of test' }),
        });
      return request.continue();
    });
    await page.goto(origin);
    await page.waitForSelector('.style-tile');
    for (const [width, height] of [
      [1280, 720],
      [1024, 640],
      [390, 844],
    ]) {
      await page.setViewport({ width, height });
      await layout(page);
      assert.equal(
        await page.evaluate(() => {
          const e = document.documentElement,
            c = document.querySelector('.cards'),
            b = document.querySelector('#make').getBoundingClientRect();
          return (
            e.scrollHeight === innerHeight &&
            e.scrollWidth === innerWidth &&
            c.scrollHeight === c.clientHeight &&
            b.bottom <= innerHeight &&
            b.width > 0
          );
        }),
        true,
        'Studio layout at ' + width + '×' + height,
      );
    }
    await page.setViewport({ width: 1280, height: 720 });
    await layout(page);
    async function pick(style) {
      const tile = '[data-style="' + style + '"]';
      if (!(await page.$('#styleCards ' + tile))) {
        await page.click('#browseStyles');
        await page.click('#styleLibrary ' + tile);
      } else await page.click('#styleCards ' + tile);
      await page.waitForSelector('#styleCards ' + tile + '[aria-pressed="true"]');
    }
    for (const style of ['gymmotion', 'gymcomic', 'stickstory', 'gainscan']) {
      const tile = `[data-style="${style}"]`;
      await pick(style);
      assert.equal(await page.$eval(tile + ' img', (image) => image.getAttribute('src')), '/examples/' + style + '.jpg');
      assert.deepEqual(
        await page.$eval('#player', (video) => [video.getAttribute('poster'), video.getAttribute('src')]),
        ['/examples/' + style + '.jpg', '/examples/' + style + '.mp4'],
      );
    }
    async function replaceBrief(text) {
      await page.$eval(
        '#brief',
        (el, value) => {
          el.value = value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        },
        text,
      );
    }
    async function make(path, button = '#make') {
      const count = requests.length;
      await Promise.all([
        page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === path, { timeout: 5000 }),
        page.click(button),
      ]);
      await page.waitForFunction(
        () =>
          document.querySelector('#renderStatus').textContent === 'Stopped' &&
          !document.querySelector('#make').disabled,
      );
      assert.equal(requests.length, count + 1);
      assert.equal(requests.at(-1).path, path);
      return requests.at(-1).data;
    }
    await page.click('button[data-form=long]');
    await pick('whatif');
    await page.select('#targetLength', '480');
    await replaceBrief('A surprise at the airport');
    const fiction = await make('/api/claude/auto');
    assert.deepEqual([fiction.theme, fiction.format, fiction.fps, fiction.durationSeconds], ['whatif', '16:9', 24, 480]);
    await page.click('button[data-form=short]');
    await pick('gymmotion');
    await replaceBrief('How to pace a repetition');
    const topic = await make('/api/claude/auto', '#headerRender');
    assert.equal(topic.theme, 'gymmotion');
    assert.equal(topic.voiceMode, 'chatterbox');
    assert.equal(topic.fromTopic, true);
    assert.equal(await page.$('[data-input="premise"]'), null);
    await pick('gymcomic');
    await page.click('[data-input="script"]');
    await replaceBrief('FIRST SET\n\nCount each rep.');
    const batch = await make('/api/batch');
    assert.equal(batch.script, 'FIRST SET\n\nCount each rep.');
    assert.equal(batch.fromTopic, false);
    await page.click('[data-dialog="languageDialog"]');
    await page.click('#languageList input[value="ja"]');
    await page.click('#languageDialog .primary');
    const editions = await make('/api/languages');
    assert.deepEqual(editions.outputLanguages, ['ja']);
    assert.equal(editions.languageSource, 'generate');
    await page.select('#uiLocale', 'ru');
    await page.waitForFunction(
      () =>
        document.documentElement.lang === 'ru' && document.querySelector('#styleCards .style-tile') &&
        document.querySelector('#make span')?.textContent === 'Создать видео',
    );
    assert.equal(await page.$eval('#brief', (e) => e.value), 'FIRST SET\n\nCount each rep.');
    assert.deepEqual(errors, []);
  },
);

test('Style library searches the whole catalog and keeps the editor compact', { skip: !origin }, async (t) => {
  const browser = await puppeteer.launch({
    executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome',
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const options = await (await fetch(origin + '/api/options')).json();
  const extra = Array.from({ length: 1000 }, (_, index) => ({
    id: 'test-style-' + index,
    label: 'Illustrated style ' + index,
    format: '9:16',
  }));
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/productions') return request.respond({contentType:'application/json',body:'{"productions":[]}'});
    if (url.pathname === '/api/options') return request.respond({
      contentType: 'application/json',
      body: JSON.stringify({ ...options, themes: options.themes.concat(extra) }),
    });
    if (url.pathname.startsWith('/examples/test-style-')) {
      const extension = url.pathname.split('.').at(-1);
      return request.continue({ url: origin + '/examples/gymmotion.' + extension });
    }
    return request.continue();
  });
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(origin);
  await page.waitForSelector('#styleCards .style-tile');
  await layout(page);
  assert.equal((await page.$$('#styleCards button')).length, 3);
  await page.click('#browseStyles');
  assert.equal((await page.$$('#styleLibrary button')).length, 24);
  await page.click('#moreStyles');
  assert.equal((await page.$$('#styleLibrary button')).length, 48);
  await page.click('#styleSearch');
  await page.type('#styleSearch', 'absent-style');
  assert.ok(await page.$eval('#noStyles', el => !el.hidden));
  await page.$eval('#styleSearch', el => {
    el.value = '999 illustrated';
    el.dispatchEvent(new Event('input'));
  });
  assert.equal((await page.$$('#styleLibrary button')).length, 1);
  await page.click('#styleLibrary [data-style="test-style-999"]');
  assert.ok(await page.$eval('#styleDialog', el => !el.open));
  assert.equal(await page.$eval('#styleCards [aria-pressed="true"]', el => el.dataset.style), 'test-style-999');
  assert.equal(await page.$eval('#player', el => el.getAttribute('src')), '/examples/test-style-999.mp4');
  await page.reload();
  await page.waitForSelector('#styleCards [data-style="test-style-999"][aria-pressed="true"]');
  await page.click('#browseStyles');
  await page.keyboard.press('Escape');
  assert.ok(await page.$eval('#browseStyles', el => document.activeElement === el));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
});

test('Video forms keep independent drafts, styles, previews and output settings', { skip: !origin }, async t => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', r => ['/api/requirements', '/api/productions'].includes(new URL(r.url()).pathname)
    ? r.respond({ contentType: 'application/json', body: '{"ok":true}' }) : r.continue());
  await page.evaluateOnNewDocument(() => localStorage.setItem('clipseed.draft.v1', JSON.stringify({
    theme: 'chronicle', briefs: { topic: 'An old draft', script: '', premise: '' }, durationMode: 'manual', durationSeconds: 480,
  })));
  await page.goto(origin);
  const active = form => page.waitForSelector('button[data-form="' + form + '"][aria-pressed=true]:enabled');
  await active('long');
  assert.equal(await page.$eval('#brief', e => e.value), 'An old draft');
  assert.equal(await page.$eval('#targetLength', e => e.value), '480');
  await page.select('#targetLength', '600');
  await page.click('button[data-form=short]');
  await active('short');
  await page.type('#brief', 'A short topic');
  await page.click('#browseStyles');
  assert.equal(await page.$('#styleLibrary [data-style=chronicle]'), null);
  await page.keyboard.press('Escape');
  await page.click('button[data-form=long]');
  await page.reload();
  await active('long');
  assert.equal(await page.$eval('#brief', e => e.value), 'An old draft');
  assert.equal(await page.$eval('#targetLength', e => e.value), '600');
  assert.deepEqual(await page.evaluate(() => ['format', 'fps'].map(id => {
    const el = document.getElementById(id);
    return [el.value, el.disabled];
  })), [['16:9', true], ['24', true]]);
  assert.equal(await page.$eval('#player', e => e.getAttribute('src')), '/examples/chronicle.mp4');
  await page.click('#browseStyles');
  assert.equal(await page.$('#styleLibrary [data-style=gymmotion]'), null);
  await page.keyboard.press('Escape');
  await page.click('#newProject');
  await page.click('#confirmNew');
  await page.setViewport({ width: 390, height: 844 });
  await page.click('button[data-form=short]');
  assert.equal(await page.$eval('#brief', e => e.value), 'A short topic');
  assert.deepEqual(errors, []);
});

test('Full Studio restores each form and shows its own style list', { skip: !origin }, async t => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/studio/');
  await page.waitForSelector('#styles .tile');
  const change = form => page.$eval('#contentForms [data-form=' + form + ']', el => el.click());
  const styles = () => page.$$eval('#styles .tile:not([hidden])', tiles => tiles.map(tile => tile.dataset.id));
  const write = value => page.$eval('#text', (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event('input', {bubbles:true}));
  }, value);
  const read = () => page.$eval('#text', el => el.value);
  await change('short');
  assert.ok((await styles()).includes('gymmotion'));
  assert.ok(!(await styles()).includes('whatif'));
  assert.ok((await styles()).includes('flatscience'));
  await page.$eval('#styles [data-id=flatscience]', tile => tile.click());
  assert.equal(await page.$eval('#stylePreview', video => video.getAttribute('src')), '/examples/flatscience.mp4');
  assert.equal(await page.$eval('#fps', el => el.value), '30');
  assert.deepEqual(await page.$eval('#format', el => [el.value, el.disabled]), ['9:16', true]);
  assert.equal(await page.$eval('#quality', el => el.value), '1080');
  await write('Short script');
  await change('long');
  // Weekly use determines both the order and the first style of a fresh form.
  const catalog = (await (await fetch(origin + '/api/options')).json()).themes.filter(s => s.contentForm === 'long');
  assert.deepEqual(await styles(), catalog.map(s => s.id));
  assert.equal(await page.$eval('#theme', el => el.value), catalog[0].id);
  assert.equal(await page.$eval('#fps', el => el.value), String(catalog[0].fps));
  await write('Long script');
  await change('short');
  assert.equal(await read(), 'Short script');
  assert.equal(await page.$eval('#theme', el => el.value), 'flatscience');
  await change('long');
  assert.ok(!(await styles()).includes('flatscience'));
  assert.equal(await read(), 'Long script');
  assert.deepEqual(errors, []);
});

test('Full Studio restores a published video and review warning from one history request', { skip: !origin }, async t => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  const item = {
    name: 'saved.mp4', url: '/renders/saved.mp4', style: 'gymmotion', jobId: 'saved-reel', size: 4096, time: Date.now(),
    review: { status: 'flagged', reason: 'Check the opening pose.' },
  };
  await page.evaluateOnNewDocument(() => localStorage.setItem('motion-last', '{"video":"saved.mp4"}'));
  await page.setRequestInterception(true);
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    requests.push(path);
    if (path === '/api/history') return req.respond({ contentType: 'application/json', body: JSON.stringify([item]) });
    if (path === item.url) return req.continue({ url: origin + '/examples/gymmotion.mp4' });
    return req.continue();
  });
  await page.goto(origin + '/studio/');
  await page.waitForSelector('#download:not(.hidden)');
  assert.equal(await page.$eval('#download', a => a.getAttribute('href')), item.url);
  assert.match(await page.$eval('#warnings', el => el.textContent), /Check the opening pose/);
  assert.equal(requests.filter(p => p === '/api/history').length, 1);
  assert.ok(!requests.some(p => p.includes('motion-lab')));
});
