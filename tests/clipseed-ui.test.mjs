import { test } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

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
      );
    }
    await page.setViewport({ width: 1280, height: 720 });
    // Quick picks depend on weekly usage, the viewport and recent selections.
    async function chooseStyle(tile) {
      if (!(await page.$('#styleCards ' + tile))) await page.click('#browseStyles');
      await page.click(tile);
      await page.waitForSelector('#styleCards ' + tile + '[aria-pressed="true"]');
    }
    for (const style of ['chalkgym', 'secondlook', 'anime', 'gymmotion', 'gymcomic', 'stickstory', 'gainscan']) {
      const tile = `[data-style="${style}"]`;
      await chooseStyle(tile);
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
        page.waitForRequest(req => req.method() === 'POST' && new URL(req.url()).pathname === path),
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
    await chooseStyle('[data-style="anime"]');
    await replaceBrief('How to pace a repetition');
    const topic = await make('/api/claude/auto', '#headerRender');
    assert.equal(topic.animeCharacter, 'mira');
    assert.equal(topic.voiceMode, 'chatterbox');
    assert.equal(topic.fromTopic, true);
    await page.click('[data-input="premise"]');
    await replaceBrief('A ferry ticket to an impossible destination.');
    const story = await make('/api/claude/auto');
    assert.equal(story.theme, 'secondlook');
    assert.equal(story.format, '9:16');
    await chooseStyle('[data-style="chalkgym"]');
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
        document.documentElement.lang === 'ru' &&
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
    if (url.pathname === '/api/options') return request.respond({
      contentType: 'application/json',
      body: JSON.stringify({ ...options, themes: options.themes.concat(extra) }),
    });
    if (url.pathname.startsWith('/examples/test-style-')) {
      const extension = url.pathname.split('.').at(-1);
      return request.continue({ url: origin + '/examples/anime.' + extension });
    }
    return request.continue();
  });
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(origin);
  await page.waitForSelector('#styleCards .style-tile');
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
