// Compare the sibling checkout and the two running local Studio interfaces.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const script = fileURLToPath(import.meta.url),
  root = path.dirname(path.dirname(script));
if (process.argv[2] === '--registered') {
  // Mount the real routers without binding a port or running the server's startup callback.
  const folder = process.cwd(),
    require = createRequire(path.join(folder, 'package.json'));
  let app;
  require('express').application.listen = function () {
    app = this;
    return {
      on() {
        return this;
      },
    };
  };
  await import(pathToFileURL(path.join(folder, 'server.js')).href);
  const routes = [];
  function walk(layers) {
    for (const layer of layers) {
      if (layer.route) {
        for (const p of [layer.route.path].flat())
          for (const method of Object.keys(layer.route.methods))
            routes.push(method.toUpperCase() + ' ' + p);
      } else if (layer.handle.stack) {
        if (!layer.regexp.fast_slash)
          throw new Error('Inspect the new router prefix ' + layer.regexp);
        walk(layer.handle.stack);
      }
    }
  }
  walk(app._router.stack);
  process.stdout.write(JSON.stringify(routes.sort()));
  process.exit();
}
const source = path.resolve(process.argv[2] || path.join(root, '..', 'ReelPilot'));
const originalUrl = new URL(process.argv[3] || 'http://127.0.0.1:3000/'),
  compactUrl = new URL(process.argv[4] || 'http://127.0.0.1:3210/');
function registered(folder) {
  const r = spawnSync(process.execPath, [script, '--registered'], {
    cwd: folder,
    encoding: 'utf8',
  });
  if (r.error || r.status !== 0) throw r.error || Error(r.stderr);
  return JSON.parse(r.stdout);
}
function missing(original, clone) {
  const rest = clone.slice(),
    gaps = [];
  for (const value of original) {
    const index = rest.indexOf(value);
    if (index < 0) gaps.push(value);
    else rest.splice(index, 1);
  }
  return gaps;
}
let gaps = 0;
function compare(name, a, b) {
  const absent = missing(a, b);
  gaps += absent.length;
  console.log(name + ' — ' + (a.length - absent.length) + '/' + a.length + ' matched');
  for (const item of absent) console.log('  Missing ' + item);
}
const a = registered(source),
  b = registered(root);
compare('Registered method/path pairs', a, b);
compare(
  'API method/path pairs',
  a.filter((p) => p.includes(' /api/')),
  b.filter((p) => p.includes(' /api/')),
);
const { ensureChrome } = await import('../server/pult/chrome.js');
const { default: puppeteer } = await import('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: await ensureChrome(), headless: true });
async function snapshot(url) {
  const page = await browser.newPage();
  try {
    const response = await page.goto(url.href);
    if (!response.ok()) throw Error('Could not read ' + url.href);
    await page.waitForSelector('#styles .tile');
    return await page.evaluate(async () => {
      const html = new DOMParser().parseFromString(
        await (await fetch(location.href)).text(),
        'text/html',
      );
      const elements = [...html.querySelectorAll('[id]')].map((e) =>
        [e.id, e.tagName, e.getAttribute('type') || ''].join(' '),
      );
      const controls = [
        ...html.querySelectorAll('button,select,input,textarea,details,summary,a'),
      ].map((e) =>
        [
          e.tagName,
          e.id,
          e.getAttribute('type') || '',
          e.dataset.go || e.dataset.dir || e.dataset.m || '',
        ].join(' '),
      );
      const steps = [...document.querySelectorAll('section[data-step]')].map((e) => e.dataset.step);
      const [options, library] = await Promise.all(
        ['/api/options', '/motion-lab/library.json'].map(async (p) => {
          const r = await fetch(p);
          if (!r.ok) throw Error(p + ' returned ' + r.status);
          return r.json();
        }),
      );
      return {
        elements,
        controls,
        steps,
        options,
        gym: library.gym,
        characters: library.characters,
        rules: library.rules,
      };
    });
  } finally {
    await page.close();
  }
}
try {
  const [a, b] = await Promise.all([
    snapshot(originalUrl),
    snapshot(new URL('/studio/', compactUrl)),
  ]);
  compare('Full Studio element IDs and types', a.elements, b.elements);
  compare('Full Studio controls', a.controls, b.controls);
  compare('Workflow sections', a.steps, b.steps);
  for (const character of a.characters) {
    const current = b.characters.find((c) => c.id === character.id);
    const { moves, ...base } = character;
    const { moves: currentMoves, ...currentBase } = current || {};
    if (!isDeepStrictEqual(base, currentBase)) {
      console.log(character.id + ' character definition differs');
      gaps++;
    }
    const mismatches = Object.keys(moves).filter(
      (id) => !isDeepStrictEqual(moves[id], currentMoves?.[id]),
    );
    gaps += mismatches.length;
    console.log(
      character.id +
        ' published movements — ' +
        (Object.keys(moves).length - mismatches.length) +
        '/' +
        Object.keys(moves).length +
        ' matched',
    );
    for (const id of mismatches) console.log('  Missing or changed ' + id);
  }
  for (const k of ['options', 'gym', 'rules']) {
    if (isDeepStrictEqual(a[k], b[k])) console.log(k + ' catalog matches');
    else {
      console.log(k + ' catalog differs');
      gaps++;
    }
  }
} finally {
  await browser.close();
}
process.exitCode = gaps ? 1 : 0;
