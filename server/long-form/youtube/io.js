import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { PYTHON } from '../../config.js';
import { run } from '../../proc.js';
import { throwIfStopped } from '../../operation.js';
import { assert, atomic, read } from '../store.js';

export const tools = fileURLToPath(new URL('.', import.meta.url));
export const skills = path.join(tools, 'vendor/youtube-agent-skill/skills');
export const REVISION = 'a2feb2104981a375ffd4f87ee04f4f5344ac43c6';
export const clean = (x, n = 200) =>
  typeof x === 'string'
    ? x
        .replace(/[\u0000-\u001f\u007f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, n)
    : '';
export const writeJSON = (file, obj) => atomic(file, JSON.stringify(obj, null, 2));
export const unique = (rows) => [...new Set(rows.filter(Boolean))];
export const issue = (ctx, message) => {
  ctx.job.warnings = unique([...(ctx.job.warnings || []), message]).slice(-20);
};
export const folder = (w, id) => {
  assert(/^[a-f0-9-]{36}$/.test(id), 'Unknown production.', 404);
  return path.join(w.paths.home, 'youtube', id);
};
export function complete(w, id) {
  const job = w.state.jobs.find((j) => j.id === id && j.kind === 'youtube' && j.status === 'done');
  assert(job, 'This production is not available.', 404);
  const dir = folder(w, job.id);
  const report = read(path.join(dir, 'report.json'));
  assert(report?.id === id, 'Production report is offline.', 404);
  return { job, dir, report };
}

export async function python(task, file, dir, args = [], isolated = false) {
  let out = '';
  const options = [...(isolated ? ['-I'] : []), '-B', '-X', 'utf8', path.join(tools, file)];
  const pending = run(
    task,
    PYTHON,
    [...options, ...args],
    undefined,
    0,
    { PYTHONHASHSEED: '0', OMP_NUM_THREADS: '2', OPENBLAS_NUM_THREADS: '1' },
    dir,
    (chunk) => {
      out += chunk.toString('latin1');
      if (out.length > 8_000_000) throw Error('The YouTube analysis was too large.');
    },
  );
  const child = task.child;
  const limit = file === 'transcribe.py' ? 45 * 60000 : file === 'artwork.py' ? 8 * 60000 : 60000;
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    if (child?.exitCode === null) child.kill('SIGKILL');
  }, limit);
  try {
    await pending;
  } catch (e) {
    throwIfStopped(task);
    if (expired) throw Error('The YouTube ' + file.split('.')[0] + ' step timed out. Resume to retry.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
  throwIfStopped(task);
  const result = JSON.parse(Buffer.from(out, 'latin1').toString('utf8'));
  if (result.error) throw Error(result.error);
  return result;
}

export async function agent(ctx, input) {
  const dir = path.join(ctx.dir, '.analysis-' + randomUUID());
  fs.mkdirSync(dir, { recursive: true });
  try {
    writeJSON(path.join(dir, 'request.json'), input);
    return await python(ctx.task, 'agent.py', dir, [], true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function timecode(t, ms = false) {
  const n = Math.max(0, ms ? Math.round(t * 1000) : Math.floor(t) * 1000);
  const pad = (x) => String(x).padStart(2, '0');
  const h = Math.floor(n / 3600000);
  return (
    (ms || h ? pad(h) + ':' : '') +
    pad(Math.floor(n / 60000) % 60) +
    ':' +
    pad(Math.floor(n / 1000) % 60) +
    (ms ? ',' + String(n % 1000).padStart(3, '0') : '')
  );
}
export const srt = (cues) =>
  cues
    .map(([a, b, t], i) => i + 1 + '\n' + timecode(a, true) + ' --> ' + timecode(b, true) + '\n' + t + '\n')
    .join('\n');

export function plain(value, limit, name) {
  if (value == null) return '';
  assert(typeof value === 'string' && value.length <= limit && !value.includes('\0'), 'Check ' + name + '.');
  return value.trim();
}

export const part = (t, a, b) => Math.min(Math.max(t, a), b);
export const sentence = (t) => (/[.!?…]$/.test(t) ? t : t + '.');
export const countWords = (s) => s.trim().split(/\s+/).filter(Boolean).length;
export function fixedFiles(dir, names) {
  return unique(names).filter((name) =>
    fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false })?.isFile(),
  );
}
