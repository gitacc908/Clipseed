import { test } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { activity } from '../ui/clipseed/progress.js';

test('Progress scopes batch and edition counts to their actual work', () => {
  const parts = [{ video: 'one.mp4' }, {}];
  assert.deepEqual(activity({ phase: 'montage', montagePct: 14, parts }, null),
    { title: 'Joining video parts', reading: 'Parts ready 1/2 · Assembly 14%', percent: 14 });
  const outputs = [{ status: 'done' }, { status: 'translating' }];
  assert.deepEqual(activity({ outputs }, null),
    { title: 'Translating narration', reading: 'Editions ready 1/2', percent: undefined });
  assert.equal(activity({ stage: 'Codex image generation · move' }, { status: 'done', progress: 100 }).percent, undefined);
});

const origin = process.env.STUDIO_BROWSER_TEST_URL;
test('The preview panel follows a generation through refresh, render frames and export', { skip: !origin }, async t => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  let step = 'write';
  const stages = {
    write: { status: 'running', stage: 'Hook audition · drafting' },
    art: { status: 'running', stage: 'Storyboard · Codex image generation', artworkPreview: {
      url: '/test/rough-strip.webp', frames: 3, size: [200, 160], line: 'Pause the replay.', shot: 2, total: 4,
    } },
    frames: { status: 'running', stage: 'Building video', jobId: 'test-job' },
    done: { status: 'done', jobId: 'test-job' },
  };
  await page.setRequestInterception(true);
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    let data;
    if (path === '/test/rough-strip.webp') return req.continue({ url: origin + '/examples/anime.jpg' });
    if (path === '/api/claude/auto') data = { id: 'test-progress' };
    if (path === '/api/claude/write/test-progress') data = stages[step];
    if (path === '/api/jobs/test-job') data = step === 'done'
      ? { status: 'done', videoUrl: '/renders/test-progress.mp4' }
      : { status: 'running', stage: 'Рендер кадров', progress: 45, rendered: 40, totalFrames: 100,
          previewUrl: '/examples/anime.jpg', metrics: { stages: [{ key: 'frames', status: 'running' }] } };
    return data ? req.respond({ contentType: 'application/json', body: JSON.stringify(data) }) : req.continue();
  });
  const title = label => page.waitForFunction(value => document.querySelector('#activityTitle').textContent === value,
    { timeout: 10000 }, label);
  await page.goto(origin);
  await page.waitForSelector('.style-tile');
  await page.type('#brief', 'How to pace a repetition');
  await page.click('#make');
  await title('Writing narration');
  assert.equal(await page.$eval('body', el => el.dataset.pane), 'stage');
  assert.equal(await page.$eval('#renderProgress', el => el.hasAttribute('value')), false);
  assert.equal(await page.$eval('#compositionKind', el => el.textContent), 'Character reference');
  assert.equal(await page.$eval('#renderFrame', el => el.getAttribute('src')), '/motion-lab/public/anime/mira/host.webp');
  step = 'art';
  await title('Preparing artwork');
  assert.equal(await page.$eval('#compositionShot', el => el.textContent), 'Scene 2 / 4');
  assert.equal(await page.$eval('#compositionLine', el => el.textContent), 'Pause the replay.');
  assert.equal(await page.$eval('#renderFrame', el => el.parentElement.classList.contains('strip')), true);
  await page.click('[data-view="preview"]');
  await page.click('#progressTab');
  step = 'frames';
  await page.reload();
  await title('Rendering frames');
  assert.equal(await page.$eval('#renderView', el => el.hidden), false);
  assert.equal(await page.$eval('#renderReading', el => el.textContent), 'Frames 40/100 · Render 45%');
  assert.equal(await page.$eval('#renderProgress', el => el.value), 45);
  assert.equal(await page.$eval('#renderFrame', el => el.hidden), false);
  assert.equal(await page.$eval('#compositionKind', el => el.textContent), 'Rendered frame');
  assert.equal(await page.$eval('#renderFrame', el => el.parentElement.classList.contains('strip')), false);
  assert.ok(await page.$eval('#activityHistory', el => el.textContent.includes('Preparing artwork')));
  step = 'done';
  await title('Export ready');
  assert.equal(await page.$eval('#watchResult', el => el.hidden), false);
  assert.equal(await page.$eval('#jobLab', el => el.getAttribute('href')), '/motion-lab/?job=test-job');
});

test('A restored voice preparation follows its own batch without submitting again', { skip: !origin }, async t => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requestId = 'test-voice-request';
  let prepared = false;
  let submitted = 0;
  await page.evaluateOnNewDocument(id => localStorage.setItem('clipseed.task.v1', JSON.stringify({
    kind: 'batch', status: 'submitting', voiceRequestId: id, submittedAt: Date.now(),
  })), requestId);
  await page.setRequestInterception(true);
  page.on('request', req => {
    const url = new URL(req.url());
    let data;
    if (url.pathname === '/api/batch/voice-status' && url.searchParams.get('requestId') === requestId) {
      data = prepared ? { requestId, status: 'done', batchId: 'test-batch' }
        : { requestId, id: 'test-voice', status: 'running', line: 'Synthesizing paragraph 3' };
    }
    if (url.pathname === '/api/batch/test-batch') data = {
      status: 'running', phase: 'montage', montagePct: 39, parts: [{ video: 'part.mp4' }],
    };
    if (url.pathname === '/api/batch' && req.method() === 'POST') {
      submitted++;
      return req.abort();
    }
    return data ? req.respond({ contentType: 'application/json', body: JSON.stringify(data) }) : req.continue();
  });
  await page.goto(origin);
  await page.waitForFunction(() => document.querySelector('#renderDetail').textContent === 'Synthesizing paragraph 3');
  assert.equal(await page.$eval('#cancelTask', el => el.hidden), false);
  prepared = true;
  await page.waitForFunction(() => document.querySelector('#renderReading').textContent === 'Parts ready 1/1 · Assembly 39%');
  assert.equal(await page.$eval('#activityTitle', el => el.textContent), 'Joining video parts');
  assert.equal(submitted, 0);
});

test('An idle browser discovers a server-side writer and follows its child render without replacing its draft', { skip: !origin }, async t => {
  const { default: express } = await import('express');
  const { default: writerRoutes } = await import('../server/routes/claude.js');
  const { default: jobRoutes } = await import('../server/routes/jobs.js');
  const { newTask, writes } = await import('../server/writer.js');
  const { newJob, jobs } = await import('../server/job.js');
  const { UI } = await import('../server/config.js');
  const app = express();
  app.get('/', (_, res) => res.sendFile('clipseed/index.html', { root: UI }));
  app.get('/api/claude/status', (_, res) => res.json({}));
  app.get('/api/history', (_, res) => res.json([]));
  app.use(express.static(UI), writerRoutes, jobRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.closeAllConnections(); server.close(); writes.clear(); jobs.clear(); });
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || '/opt/google/chrome/chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.waitForSelector('.style-tile');
  await page.type('#brief', 'Keep my draft');
  assert.equal(await (await fetch(base + '/api/production/active')).json(), null);

  const { task } = newTask('auto', () => '');
  task.previewContext = { theme: 'anime', cast: 'ren', text: 'Server-side bench press brief' };
  task.stage = 'Hook audition';
  await page.waitForFunction(() => document.querySelector('#activityTitle').textContent === 'Writing narration');
  assert.equal(await page.$eval('#renderView', el => el.hidden), false);
  assert.equal(await page.$eval('#cancelTask', el => el.hidden), true);
  await page.waitForFunction(() => document.querySelector('#compositionLine').textContent === 'Server-side bench press brief');
  const job = newJob({ theme: 'anime' });
  task.jobId = job.id;
  Object.assign(job, { status: 'running', progress: 42, rendered: 37, totalFrames: 100 });
  assert.equal((await (await fetch(base + '/api/production/active')).json()).id, task.id);
  await page.waitForFunction(() => document.querySelector('#renderReading').textContent.includes('Frames 37/100'));
  Object.assign(job, { status: 'done', videoUrl: '/renders/test-result.mp4' });
  Object.assign(task, { status: 'done', text: 'Generated narration', code: 'Generated scene' });
  await page.waitForFunction(() => document.querySelector('#activityTitle').textContent === 'Export ready');
  assert.equal(await page.$eval('#watchResult', el => el.hidden), false);
  assert.equal(await page.$eval('#brief', el => el.value), 'Keep my draft');
  assert.equal(await page.evaluate(() => localStorage.getItem('clipseed.generated-scene.v1')), null);
  assert.deepEqual(errors, []);
});
