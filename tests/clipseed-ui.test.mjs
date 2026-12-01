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
    async function make(path) {
      const count = requests.length;
      await page.click('#make');
      await page.waitForFunction(
        () =>
          document.querySelector('#renderStatus').textContent === 'Stopped' &&
          !document.querySelector('#make').disabled,
      );
      assert.equal(requests.length, count + 1);
      assert.equal(requests.at(-1).path, path);
      return requests.at(-1).data;
    }
    await replaceBrief('How to pace a repetition');
    const topic = await make('/api/claude/auto');
    assert.equal(topic.animeCharacter, 'mira');
    assert.equal(topic.voiceMode, 'chatterbox');
    assert.equal(topic.fromTopic, true);
    await page.click('[data-input="premise"]');
    await replaceBrief('A ferry ticket to an impossible destination.');
    const story = await make('/api/claude/auto');
    assert.equal(story.theme, 'secondlook');
    assert.equal(story.format, '9:16');
    await page.click('[data-style="chalkgym"]');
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
