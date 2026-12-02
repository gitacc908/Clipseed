import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { releaseFile } from './release-files.mjs';

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8', timeout: 120000, maxBuffer: 16 << 20, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}
const paths = value => value.split('\0').filter(Boolean);
const branch = root => git(root, 'symbolic-ref', '--short', 'HEAD').trim();
const head = root => git(root, 'rev-parse', 'HEAD').trim();

export function planCheckout(root, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('Missing release commit for git checkout.');
  if (branch(root) !== 'main') throw Error('Switch to main before installing a GitHub release.');
  const base = head(root);
  try { git(root, 'merge-base', '--is-ancestor', base, commit); }
  catch { throw Error('Your branch has diverged from this release. Your local commits have been preserved.'); }
  if (git(root, 'diff', '--cached', '--name-only', '-z')) throw Error('Finish staging your local commit before updating.');
  const touched = new Set(paths(git(root, 'diff', '--no-renames', '--name-only', '-z', base, commit)));
  for (const file of touched) {
    if (!releaseFile(file) && !/^(?:\.github\/|tests\/|\.gitignore$|updates-disabled\.flag$)/.test(file)) {
      throw Error('This release changes a local library or workspace path: ' + file);
    }
  }
  const edited = paths(git(root, 'diff', '--name-only', '-z'));
  const conflict = edited.find(file => touched.has(file));
  if (conflict) throw Error('Your local edits overlap this update: ' + conflict);
  for (const file of paths(git(root, 'diff', '--no-renames', '--diff-filter=A', '--name-only', '-z', base, commit))) {
    if (fs.existsSync(path.join(root, file))) throw Error('A local file already exists at ' + file);
  }
  return { base, commit };
}
export function applyCheckout(root, plan) {
  if (head(root) !== plan.base) throw Error('The checkout changed during update preparation.');
  planCheckout(root, plan.commit);
  git(root, '-c', 'merge.autostash=false', 'merge', '--ff-only', '--no-overwrite-ignore', plan.commit);
}
export function restoreCheckout(root, plan) {
  if (branch(root) !== 'main') throw Error('The checkout branch changed during installation.');
  const current = head(root);
  if (current === plan.base) return;
  if (current !== plan.commit) throw Error('The checkout changed after installation. Your changes have been preserved.');
  git(root, 'reset', '--keep', plan.base);
}
