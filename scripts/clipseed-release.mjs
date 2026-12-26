import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { releaseFile, styleAsset } from './release-files.mjs';

// Read committed blobs so an author's working tree never becomes part of a release.
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const pkg = JSON.parse(git('show', 'HEAD:package.json'));
if (pkg.name !== 'clipseed' || !/^\d+\.\d+\.\d+$/.test(pkg.version)) throw Error('Expected a versioned Clipseed checkout.');
const entries = git('ls-tree', '-rz', 'HEAD').split('\0').filter(Boolean);
const files = [];
const artwork = {};
for (const entry of entries) {
  const split = entry.indexOf('\t'), file = entry.slice(split + 1);
  if (!releaseFile(file)) continue;
  if (!/^100(?:644|755) blob /.test(entry)) throw Error('Unsupported release entry: ' + file);
  files.push(file);
  if (styleAsset(file)) artwork[file] = entry.slice(0, split).split(' ')[2];
}
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'clipseed-release-'));
try {
  const manifest = path.join(directory, 'update-manifest.json');
  fs.writeFileSync(manifest, JSON.stringify({ version: pkg.version, commit: git('rev-parse', 'HEAD').trim(), files, artwork }));
  const output = path.resolve(process.argv[2] || 'Clipseed-update.tar.gz');
  execFileSync('git', ['archive', '--format=tar.gz', '-o', output, '--add-file=' + manifest, 'HEAD', '--', ...files]);
  console.log('Packaged Clipseed ' + pkg.version + ' (' + files.length + ' application files) at ' + output);
} finally { fs.rmSync(directory, { recursive: true, force: true }); }
