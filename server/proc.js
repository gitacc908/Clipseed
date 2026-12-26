// Запуск внешних процессов (ffmpeg, python, Remotion) и их остановка.
import { spawn } from "child_process";
import fs from "fs";
import { StringDecoder } from "node:string_decoder";
import { ROOT } from "./config.js";
import { throwIfStopped } from "./operation.js";

function killTree(child) {
  if (typeof child?.abort === "function") { child.abort(); return; }
  if (!child || !child.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      windowsHide: true,
    });
  } else {
    child.kill("SIGKILL");
  }
}

export const killAll = (job) => {
  job.controller?.abort();
  for (const c of new Set([job.child, ...(job.children ?? [])])) killTree(c);
};

export const waitForRuns = (job) => Promise.allSettled([...(job.runs ?? [])]);

// Запуск процесса без shell (никаких проблем с кавычками). job нужен для отмены.
// ffmpeg на «склеить звук / вырезать отрезок» работает секунды; если завис — сборка не ждёт 90 минут, а падает с понятной ошибкой
const FFMPEG_TIMEOUT_MS = 10 * 60000;

// У каждого потока свой декодер и остаток: data может оборваться посреди строки или буквы UTF-8.
function readLines(stream, onLine) {
  const decoder = new StringDecoder("utf8");
  let rest = "", ended = false;
  stream.on("data", (buf) => {
    const lines = (rest + decoder.write(buf)).split(/\r|\n/);
    rest = lines.pop();
    for (const line of lines) onLine(line);
  });
  const flush = () => {
    if (ended) return;
    ended = true;
    onLine(rest + decoder.end()); // последняя строка может не иметь перевода строки
    rest = "";
  };
  stream.on("end", flush);
  return flush;
}

export function run(job, cmd, args, onLine, timeoutMs = FFMPEG_TIMEOUT_MS, env = undefined, cwd = ROOT, binary = undefined) {
  const finished = new Promise((resolve, reject) => {
    throwIfStopped(job);
    const child = spawn(cmd, args, { cwd, windowsHide: true, env: env && { ...process.env, ...env } });
    const watchdog = ["ffmpeg", "ffprobe"].includes(cmd) && timeoutMs ? setTimeout(() => { child.hung = true; killTree(child); }, timeoutMs) : null;
    child.on("close", () => watchdog && clearTimeout(watchdog));
    job.child = child;
    (job.children ??= new Set()).add(child); // параллельные процессы (рендер кусками)
    const tail = [];
    const emitLine = (line) => {
      if (!line.trim()) return;
      tail.push(line);
      if (tail.length > 60) tail.shift();
      if (onLine) onLine(line);
    };
    let readError;
    const flushOut = binary ? () => {} : readLines(child.stdout, emitLine);
    if (binary) child.stdout.on("data", data => {
      if (readError) return;
      try { binary(data); } catch (error) { readError = error; killTree(child); }
    });
    const flushErr = readLines(child.stderr, emitLine);
    child.on("error", (e) =>
      reject(
        Object.assign(
          new Error(`Не удалось запустить "${cmd}": ${e.message}`),
          { tail },
        ),
      ),
    );
    child.on("close", (code) => {
      flushOut();
      flushErr();
      if (job.child === child) job.child = null;
      job.children?.delete(child);
      try { throwIfStopped(job); } catch (e) { return reject(e); }
      if (readError) return reject(readError);
      if (child.hung) return reject(Object.assign(new Error(`${cmd}: превышено время выполнения (${Math.round(timeoutMs / 1000)} с)`), { tail }));
      if (code === 0) return resolve(tail);
      reject(
        Object.assign(new Error(`${cmd} завершился с кодом ${code}`), { tail }),
      );
    });
  });
  (job.runs ??= new Set()).add(finished);
  const cleanup = () => job.runs.delete(finished);
  finished.then(cleanup, cleanup);
  return finished;
}

// Stream media on stdout while retaining cancellation, timeouts and stderr.
export function runBinary(job, cmd, args, onData) {
  return run(job, cmd, args, undefined, FFMPEG_TIMEOUT_MS, undefined, ROOT, onData);
}

export function capture(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let out = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => (out += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`code ${code}`)),
    );
  });
}

export async function audioDuration(file) {
  try {
    const out = await capture("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=nw=1:nk=1",
      file,
    ]);
    const d = parseFloat(out);
    if (d > 0) return d;
  } catch {}
  return fs.statSync(file).size / 6000; // запасной вариант: edge-tts даёт 48 кбит/с
}
