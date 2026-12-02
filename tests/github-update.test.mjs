import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { latestRelease, archiveName } from '../server/github-update.js';
import { portableFilePlan, readManifest } from '../scripts/update-transaction.mjs';
import { planCheckout } from '../scripts/git-update.mjs';
import { installUpdate, startServer, stopChild } from '../scripts/update-runner.mjs';
import net from 'node:net';

test('GitHub release discovery requires a stable version and a checksummed package', async () => {
  const asset = { id: 12, state: 'uploaded', name: archiveName, digest: 'sha256:' + 'a'.repeat(64), size: 123 };
  const release = { tag_name: 'v3.1.0', assets: [asset], body: 'Release notes' };
  const get = async () => Response.json(release);
  assert.equal((await latestRelease(get)).version, '3.1.0');
  assert.equal(await latestRelease(async () => new Response(null, { status: 404 })), null);
  await assert.rejects(latestRelease(async () => new Response(null, { status: 503 })), /503/);
  release.prerelease = true;
  await assert.rejects(latestRelease(get), /verified/);
  release.prerelease = false;
  delete asset.digest;
  await assert.rejects(latestRelease(get), /verified/);
});

const packager = fileURLToPath(new URL('../scripts/clipseed-release.mjs', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
function put(root, file, data) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), data);
}
function commit(root, message) {
  git(root, 'add', '.');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', message);
}
test('Published app package upgrades a git installation, preserves user work, and rolls back a failed restart', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-release-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const source = path.join(tmp, 'source'), root = path.join(tmp, 'installation'), staged = path.join(tmp, 'staged');
  fs.mkdirSync(source); fs.mkdirSync(staged);
  git(source, 'init', '-qb', 'main');
  const app = 'require("node:http").createServer((q,r)=>r.end(JSON.stringify({current:require("./package.json").version,instance:process.env.STUDIO_UPDATE_TOKEN}))).listen(+process.env.PORT,"127.0.0.1")';
  put(source, 'server.js', app);
  const version = value => put(source, 'package.json', JSON.stringify({ name: 'clipseed', version: value }));
  version('1.0.0');
  const pose = 'public/anime/mira/point.webp';
  put(source, pose, 'original');
  put(source, 'agent-workspace/Scene.tsx', 'shipped example');
  put(source, '.gitignore', 'renders/\n.cache/\nnode_modules/\n');
  commit(source, 'initial version');
  git(tmp, 'clone', '-q', source, root);
  git(root, 'branch', '-m', 'main');
  fs.mkdirSync(path.join(root, 'node_modules'));
  put(root, 'renders/my.mp4', 'private render');
  put(root, 'agent-workspace/Scene.tsx', 'local agent edit');

  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  put(root, '.cache/launcher.json', JSON.stringify({ port, pid: 10, token: 'old' }));
  const children = [];
  try {
    for (const [next, fail] of [['1.0.1', false], ['1.0.2', true]]) {
      const from = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
      version(next);
      put(source, pose, next);
      if (fail) put(source, 'server.js', 'process.exit(12)');
      commit(source, 'version ' + next);
      const target = git(source, 'rev-parse', 'HEAD');
      git(root, 'fetch', '-q', 'origin');
      const tar = path.join(tmp, archiveName);
      execFileSync(process.execPath, [packager, tar], { cwd: source });
      execFileSync('tar', ['-xf', tar, '-C', staged]);
      const manifest = JSON.parse(fs.readFileSync(path.join(staged, 'update-manifest.json')));
      assert.equal(manifest.commit, target);
      assert.ok(!manifest.files.includes('agent-workspace/Scene.tsx'));
      assert.ok(!fs.existsSync(path.join(staged, 'agent-workspace')));
      const before = git(root, 'rev-parse', 'HEAD');
      const result = await installUpdate({ root, src: staged, from, port, checkout: target }, {
        startServer(...args) { const child = startServer(...args); children.push(child); return child; },
      });
      assert.equal(result.ok, !fail);
      assert.equal(git(root, 'rev-parse', 'HEAD'), fail ? before : target);
      const live = await (await fetch('http://127.0.0.1:' + port + '/api/update/health')).json();
      assert.equal(live.current, fail ? from : next);
      assert.equal(fs.readFileSync(path.join(root, pose), 'utf8'), live.current);
      assert.equal(live.instance, JSON.parse(fs.readFileSync(path.join(root, '.cache/launcher.json'))).token);
      assert.equal(fs.readFileSync(path.join(root, 'agent-workspace/Scene.tsx'), 'utf8'), 'local agent edit');
      assert.equal(fs.readFileSync(path.join(root, 'renders/my.mp4'), 'utf8'), 'private render');
      await stopChild(children.at(-1));
    }
    put(source, 'agent-workspace/Scene.tsx', 'upstream edit');
    commit(source, 'workspace conflict');
    git(root, 'fetch', '-q', 'origin');
    assert.throws(() => planCheckout(root, git(source, 'rev-parse', 'HEAD')), /workspace/);
  } finally { for (const child of children) await stopChild(child); }
});

test('Portable release distributes registered style art and preserves private and custom artwork', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-style-update-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const source = path.join(tmp, 'source'), root = path.join(tmp, 'installed'), next = path.join(tmp, 'release');
  for (const dir of [source, root, next]) fs.mkdirSync(dir);
  git(source, 'init', '-qb', 'main');
  const moves = 'public/chalkgym/moves/bfa183fe9951791b/';
  const strip = moves + 'standing-curl/strip.webp', meta = moves + 'standing-curl/move.json';
  const pose = 'public/anime/mira/high.webp', rig = 'public/anime/mira/rig.json';
  const story = 'assets/secondlook/library/' + 'a'.repeat(32);
  const pending = moves + '_pending/rejected/strip.webp';
  const own = moves + 'personal-curl/strip.webp';
  for (const file of [strip, meta, pose, rig, pending, 'public/secondlook/reel/scene.webp']) put(source, file, 'original');
  put(source, 'server.js', '');
  function pack(version, dest) {
    put(source, 'package.json', JSON.stringify({ name: 'clipseed', version }));
    commit(source, version);
    const tar = path.join(tmp, archiveName);
    execFileSync(process.execPath, [packager, tar], { cwd: source });
    execFileSync('tar', ['-xf', tar, '-C', dest]);
  }
  pack('1.0.0', root);
  assert.ok(!fs.existsSync(path.join(root, pending)));
  assert.ok(!fs.existsSync(path.join(root, 'public/secondlook/reel/scene.webp')));
  fs.mkdirSync(path.join(root, 'node_modules'));
  put(root, pose, 'local custom pose'); // This release changes a different image.
  put(root, own, 'personal movement');
  put(source, strip, 'improved artwork');
  put(source, story + '/scene.webp', 'new mystery');
  put(source, story + '/art.json', '{}');
  pack('1.0.1', next);
  const manifest = readManifest(next);
  assert.ok(manifest.files.includes(strip) && manifest.files.includes(meta));
  put(root, story + '/scene.webp', 'local collision');
  assert.throws(() => portableFilePlan(root, next, manifest), /Local style artwork conflicts/);
  fs.unlinkSync(path.join(root, story + '/scene.webp'));
  put(root, strip, 'user-edited curl');
  assert.throws(() => portableFilePlan(root, next, manifest), /standing-curl/);
  put(root, strip, 'original');
  const result = await installUpdate({ root, src: next, from: '1.0.0' }, {
    portBusy: async () => false, startServer: () => ({ pid: 123 }), health: async () => {},
  });
  assert.equal(result.ok, true);
  for (const [file, expected] of [[strip, 'improved artwork'], [pose, 'local custom pose'], [own, 'personal movement'],
    [story + '/scene.webp', 'new mystery'], [story + '/art.json', '{}']]) {
    assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), expected);
  }
});
