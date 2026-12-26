import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { assert, read } from '../store.js';

const file = (w) => path.join(w.paths.home, 'windows.json');
const script = fs.readFileSync(new URL('./session.ps1', import.meta.url), 'utf8');
export const configured = (w) => process.platform === 'linux' && fs.existsSync(file(w));
const regular = (f) => fs.lstatSync(f, { throwIfNoEntry: false })?.isFile();
function windowsPath(p) {
  assert(
    typeof p === 'string' && /^\/mnt\/[a-z]\/[^"\r\n\\]+$/.test(p) && path.resolve(p) === p,
    'Review the local WSL paths in windows.json.',
  );
  return p[5].toUpperCase() + ':' + p.slice(6).replaceAll('/', '\\');
}

// This file is machine configuration. Project data and client requests cannot supply paths.
export function profiles(w) {
  assert(configured(w), 'This machine has no dedicated Windows filming setup.');
  const { root, game, obs } = read(file(w));
  const windows = { root: windowsPath(root), game: windowsPath(game), obs: windowsPath(obs) };
  const user = path.join(root, 'Filming/current');
  const control = path.join(root, 'ClipseedControl');
  const basic = path.join(obs, 'config/obs-studio/basic');
  const recordings = path.join(root, 'Recordings');
  for (const f of [
    path.join(game, 'Bin64/BeamNG.drive.x64.exe'),
    path.join(obs, 'bin/64bit/obs64.exe'),
    path.join(user, 'lua/ge/extensions/clipseedbus.lua'),
    path.join(user, 'scripts/clipseedbus/director.lua'),
    path.join(control, 'capture.lua'),
    path.join(basic, 'scenes/BeamNG.json'),
    path.join(basic, 'profiles/BeamNG/basic.ini'),
  ])
    assert(regular(f), 'The dedicated Windows filming setup is missing ' + path.basename(f) + '.');
  const source = fs.readFileSync(path.join(basic, 'scenes/BeamNG.json'), 'utf8').replace(/^\uFEFF/, '');
  const scene = JSON.parse(source);
  const window = scene.sources?.find((x) => x.id === 'window_capture');
  assert(
    scene.current_scene === 'Gameplay' &&
      window?.name === 'BeamNG Window' &&
      window.settings.capture_audio &&
      /BeamNG\.drive\.x64\.exe$/i.test(window.settings.window) &&
      scene.sources.every((x) => x === window || x.id === 'scene') &&
      !Object.keys(scene).some((k) => /AudioDevice/i.test(k)),
    'The portable Gameplay scene must capture only the BeamNG window and its audio.',
  );
  const ini = fs.readFileSync(path.join(basic, 'profiles/BeamNG/basic.ini'), 'utf8').replaceAll('\r', '');
  assert(
    ini.includes('FilePath=' + recordings.slice(5, 6).toUpperCase() + ':' + recordings.slice(6) + '\n') &&
      ['Mode=Simple', 'RecFormat2=mkv', 'OutputCX=1920', 'OutputCY=1080', 'FPSCommon=60'].every((v) =>
        ini.split('\n').includes(v),
      ),
    'Check the portable OBS profile. Use a 1080p60 MKV file in the filming Recordings folder.',
  );
  return { windows, control, recordings, tmp: path.join(user, 'temp/clipseed') };
}

export async function control(setup, action, owners) {
  // Use a fixed script and a separate JSON input stream. Never interpolate project text in PowerShell.
  const starting = action === 'game' || action === 'obs';
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    timeout: starting ? 0 : action === 'close' ? 65000 : 20000,
  });
  let data = '',
    error = '';
  const done = new Promise((resolve, reject) => {
    let owner;
    p.stdout.on('data', (d) => {
      data += d;
      if (starting && data.includes('\n') && !owner) {
        try {
          owner = JSON.parse(data.trim());
          if (!owner.id || !owner.birth) throw Error('Missing process ID.');
          resolve(owner);
        } catch {
          reject(Error('Invalid response from the Windows launcher.'));
        }
      }
    });
    p.stderr.on('data', (d) => (error += d));
    p.stdin.on('error', reject);
    p.on('error', reject);
    p.on('close', (code) => {
      if (owner) {
        owner.exited = true;
        return;
      }
      if (code !== 0) return reject(Error(error.trim().split(/\r?\n/)[0] || 'Windows did not respond.'));
      try {
        resolve(JSON.parse(data.replace(/^\uFEFF/, '')));
      } catch {
        reject(Error('No response from the Windows launcher.'));
      }
    });
  });
  p.stdin.end(JSON.stringify({ ...setup.windows, action, owners }));
  return done;
}
