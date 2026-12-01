// Local installation check: no API keys, paid requests, or remote update access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { ensureChrome } from '../server/pult/chrome.js';
import { PYTHON, ROOT, PULT_CHROME_BUILD } from '../server/config.js';
import { Browser, computeExecutablePath, detectBrowserPlatform } from '@puppeteer/browsers';

function command(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000, windowsHide: true });
  assert.equal(r.status, 0, `${cmd}: ${r.error?.message || ''}\n${r.stderr || ''}\n${r.stdout || ''}`);
  return r.stdout;
}
assert.ok(fs.existsSync(path.join(ROOT, 'updates-disabled.flag')));
command(PYTHON, ['-c', 'import edge_tts, numpy, scipy, cv2, rembg, onnxruntime, PIL, faster_whisper, ctranslate2; print("Python OK")']);
command('ffmpeg', ['-version']); command('ffprobe', ['-version']);
// An interrupted extraction leaves a directory that the browser installer refuses
// to reuse. Only remove that known incomplete dependency directory, never app data.
const expectedBrowser = computeExecutablePath({ cacheDir: path.join(ROOT, '.cache', 'chrome'),
  browser: Browser.CHROMEHEADLESSSHELL, buildId: PULT_CHROME_BUILD, platform: detectBrowserPlatform() });
const browserDirectory = path.dirname(path.dirname(expectedBrowser));
if (fs.existsSync(browserDirectory) && !fs.existsSync(expectedBrowser)) {
  console.log('Removing incomplete rendering-browser download before retrying.');
  fs.rmSync(browserDirectory, { recursive: true, force: true });
}
const chrome = await ensureChrome();
const { default: puppeteer } = await import('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
await browser.close();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-check-'));
let log = '';
// Pick a free port for a completely independent server without using port 3000.
const net = await import('node:net');
const socket = net.createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, windowsHide: true,
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), STUDIO_RENDERS: path.join(tmp, 'renders'), STUDIO_JOBS: path.join(tmp, 'jobs') }, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
try {
  const url = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { ready = (await fetch(url + '/api/options', { signal: AbortSignal.timeout(500) })).ok; } catch {}
    if (ready || server.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(ready, log);
  const info = await (await fetch(url + '/api/version?check=1')).json();
  assert.equal(info.disabled, true); assert.equal(info.available, false);
  for (const endpoint of ['/api/update', '/api/update/recover']) {
    const response = await fetch(url + endpoint, { method: 'POST' });
    assert.ok(response.status >= 400); assert.match((await response.json()).message, /disabled/);
  }
  if (process.argv.includes('--render')) {
    const props = path.join(tmp, 'props.json');
    fs.writeFileSync(props, JSON.stringify({ serverUrl: url, width: 640, height: 360, fps: 30, durationInSeconds: 2 }));
    const out = path.join(tmp, 'check.mp4');
    const cli = path.join(ROOT, 'node_modules/@remotion/cli/remotion-cli.js');
    // Async so the local server can answer the renderer's requests.
    await new Promise((resolve, reject) => {
      const c = spawn(process.execPath, [cli, 'render', 'src/demos/index.tsx', 'PilotTech', out,
        '--frames=0-29', '--concurrency=1', '--log=error', `--browser-executable=${chrome}`, `--props=${props}`], { cwd: ROOT, windowsHide: true });
      let output = ''; const timer = setTimeout(() => { c.kill(); reject(new Error('Render check timed out')); }, 240000);
      c.stdout.on('data', d => output += d); c.stderr.on('data', d => output += d);
      c.on('error', e => { clearTimeout(timer); reject(e); });
      c.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(output)); });
    });
    assert.ok(fs.statSync(out).size > 1000);
    command('ffmpeg', ['-v', 'error', '-i', out, '-f', 'null', '-']);
  }
  console.log('PASS: Python, FFmpeg, browser, app startup, update protection' + (process.argv.includes('--render') ? ', video rendering and decoding.' : '.'));
} finally {
  server.kill();
  if (server.exitCode === null) await new Promise(resolve => server.once('close', resolve));
  fs.rmSync(tmp, { recursive: true, force: true });
}
