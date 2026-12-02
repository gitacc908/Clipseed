// Portable launcher. No machine-specific paths or account credentials.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const cache = path.join(root, '.cache');
fs.mkdirSync(cache, { recursive: true });
const stateFile = path.join(cache, 'launcher.json');
const token = crypto.createHash('sha256').update(root).digest('hex').slice(0, 24);
const action = process.argv[2] || '';
if (!['', '--no-open', '--stop', '--status', '--check-gpu'].includes(action)) throw new Error('Usage: start [--no-open|--stop|--status|--check-gpu]');
// Use the same Blender installation for the desktop server and its compute check.
if (win && !process.env.BLENDER) {
  const parent = path.join(process.env.ProgramFiles || 'C:/Program Files', 'Blender Foundation');
  if (fs.existsSync(parent)) {
    const candidates = fs.readdirSync(parent).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const name of candidates) {
      const exe = path.join(parent, name, 'blender.exe');
      if (fs.existsSync(exe)) { process.env.BLENDER = exe; break; }
    }
  }
}
if (action === '--check-gpu') {
  const { blenderPath } = await import('../server/fitness.js');
  const { chatterboxPython } = await import('../server/chatterbox.js');
  const { run } = await import('../server/proc.js');
  const checks = [
    ['Blender', blenderPath({ workout: true }), ['-b', '--factory-startup', '--python-exit-code', '3', '-P', path.join(root, 'server/fitness/cycles_device.py')]],
    ['Chatterbox', chatterboxPython, [path.join(root, 'scripts/chatterbox_voice.py'), '--check-gpu']],
  ];
  for (const [name, command, args] of checks) {
    try {
      const lines = await run({}, command, args, line => {
        if (line.startsWith('[COMPUTE] ')) console.log(line.slice(10));
      });
      if (!lines.some(line => line.startsWith('[COMPUTE] Rendered on ') || line.startsWith('[COMPUTE] Chatterbox CUDA'))) {
        throw new Error('The runtime exited without confirming a compute device.');
      }
    } catch (error) {
      const detail = error.tail?.findLast(line => line.includes('RuntimeError:'));
      console.error(`${name} GPU check failed. ${detail || error.message}`);
      process.exitCode = 1;
    }
  }
  process.exit(process.exitCode || 0);
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// Serialize double-clicks so two launchers cannot replace each other's PID record.
const lock = path.join(cache, 'launcher.lock');
let locked = false;
for (let attempt = 0; attempt < 240 && !locked; attempt++) {
  try {
    const fd = fs.openSync(lock, 'wx');
    fs.writeFileSync(fd, String(process.pid)); fs.closeSync(fd); locked = true;
    process.on('exit', () => { try { fs.unlinkSync(lock); } catch {} });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    let pid;
    try { pid = Number(fs.readFileSync(lock, 'utf8')); } catch {}
    if (Number.isInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); } catch (error) { if (error.code === 'ESRCH') { try { fs.unlinkSync(lock); } catch {} } }
    }
    await pause(500);
  }
}
if (!locked) throw new Error('Another Clipseed launcher is still working. Please try again shortly.');
async function health(port, expected = token) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/update/health`, { signal: AbortSignal.timeout(1000) });
    return r.ok && (await r.json()).instance === expected;
  } catch { return false; }
}
function open(url) {
  const command = win ? 'rundll32.exe' : 'xdg-open';
  const args = win ? ['url.dll,FileProtocolHandler', url] : [url];
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => console.log(`Open ${url} in your browser.`));
  child.unref();
}
async function free(port) {
  return new Promise(resolve => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });
}
let previous;
try { previous = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
let running = previous && Number.isInteger(previous.port) && await health(previous.port, previous.token);
if (action === '--status') {
  console.log(running ? `Clipseed is running: http://127.0.0.1:${previous.port}` : 'Clipseed is stopped.');
  process.exit(0);
}
const journal = path.join(cache, 'update-active.json');
const heartbeat = path.join(cache, 'update', 'updating.flag');
if (fs.existsSync(journal)) {
  const active = JSON.parse(fs.readFileSync(journal, 'utf8'));
  if (!['committed', 'rolled_back', 'preparation_failed'].includes(active.status)) {
    let alive = true;
    try { process.kill(active.pid, 0); } catch (e) { alive = e.code !== 'ESRCH'; }
    if (alive || running) throw new Error('An update is active or needs recovery. Check App updates in Clipseed.');
    if (!/^[a-f0-9-]{36}$/.test(active.id)) throw new Error('Invalid update transaction ID.');
    const runner = path.join(cache, 'update-transactions', active.id, 'runner', 'updater.mjs');
    execFileSync(process.execPath, [runner, '--recover', '--no-start', '--dest', root, '--port', String(previous?.port || 3210)], { stdio: 'inherit' });
  }
}
if (fs.existsSync(heartbeat) && Date.now() - fs.statSync(heartbeat).mtimeMs < 45000)
  throw new Error('Clipseed is restarting for an update. Try again in a moment.');
if (action === '--stop') {
  if (!running) { console.log('Clipseed is already stopped.'); process.exit(0); }
  const busy = await (await fetch(`http://127.0.0.1:${previous.port}/api/busy`, { signal: AbortSignal.timeout(3000) })).json();
  if (busy.busy) throw new Error('A video or background task is running. Wait until it finishes before stopping Clipseed.');
  process.kill(previous.pid, 'SIGTERM');
  console.log('Clipseed stopped.');
  process.exit(0);
}
let port = previous?.port;
if (!running) {
  port = Number(process.env.CLIPSEED_PORT || 3210);
  if (!Number.isInteger(port) || port < 1024 || port > 65515) throw new Error('Invalid CLIPSEED_PORT');
  let attempts = 0;
  while (!(await free(port)) && attempts++ < 20) port++;
  if (attempts > 20) throw new Error('No available port. Set CLIPSEED_PORT to an unused port.');
  const python = path.join(root, '.venv', win ? 'Scripts/python.exe' : 'bin/python');
  if (!fs.existsSync(python)) throw new Error('Python environment is missing. Run the installer first.');
  const tools = [path.dirname(process.execPath), path.dirname(python), path.join(root, '.runtime', 'ffmpeg', 'bin')];
  const env = { ...process.env, PATH: [...tools, process.env.PATH || ''].join(path.delimiter),
    PYTHON: python, HOST: '127.0.0.1', PORT: String(port), STUDIO_UPDATE_TOKEN: token,
    RENDER_PARTS: process.env.RENDER_PARTS || '2', RENDER_CONCURRENCY: process.env.RENDER_CONCURRENCY || '1' };
  const log = fs.openSync(path.join(cache, 'clipseed.log'), 'a');
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  fs.writeFileSync(stateFile, JSON.stringify({ pid: child.pid, port, token }));
  child.unref();
  for (let i = 0; i < 120 && !(running = await health(port)); i++) {
    try { process.kill(child.pid, 0); } catch { break; }
    await pause(500);
  }
  if (!running) throw new Error(`Clipseed did not start. See ${path.join(cache, 'clipseed.log')}`);
}
const url = `http://127.0.0.1:${port}`;
console.log(`Clipseed: ${url}`);
if (action !== '--no-open') open(url);
