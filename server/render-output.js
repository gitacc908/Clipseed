// Выпуск результата: постоянная бронь номера → скрытый MP4 → проверка → атомарное появление готового файла.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { RENDERS } from "./config.js";
import { RENDER_META, RENDER_SOURCES } from "./renders.js";
import { run } from "./proc.js";
import { throwIfStopped } from "./operation.js";
import { cleanVideo } from "./clean-video.js";

/** The metadata clean-up every published video goes through; tests that use fake video files replace it. */
export const videoCleaner = { clean: cleanVideo };

const PENDING = path.join(RENDERS, ".pending"), CLAIMS = path.join(PENDING, "claims"), WORK = path.join(PENDING, "jobs");
const files = (dir) => { try { return fs.readdirSync(dir); } catch (e) { if (e.code === "ENOENT") return []; throw e; } };
export function reserveRender(prefix) {
  if (!/^[a-z][a-z0-9_]{0,70}$/i.test(prefix)) throw new Error("Некорректный префикс ролика");
  fs.mkdirSync(CLAIMS, { recursive: true }); fs.mkdirSync(WORK, { recursive: true });
  const taken = [...files(RENDERS), ...files(CLAIMS), ...files(RENDER_META), ...files(RENDER_SOURCES)];
  let number = taken.reduce((max, file) => {
    const stem = file.replace(/(?:\.mp4|\.sources\.txt|\.json)$/i, "");
    const n = stem.startsWith(prefix + "_") ? stem.slice(prefix.length + 1) : "";
    return /^\d+$/.test(n) && Number.isSafeInteger(Number(n)) ? Math.max(max, Number(n)) : max;
  }, 0);
  for (;;) {
    if (!Number.isSafeInteger(++number)) throw new Error("Закончились номера роликов");
    const name = `${prefix}_${String(number).padStart(3, "0")}`, token = crypto.randomUUID();
    let fd;
    try { fd = fs.openSync(path.join(CLAIMS, name + ".json"), "wx"); }
    catch (e) { if (e.code === "EEXIST") continue; throw e; }
    try { fs.writeFileSync(fd, JSON.stringify({ token, at: new Date().toISOString() })); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    // Бронь остаётся и после сбоя/удаления видео: номер больше не выдаётся другому результату.
    const dir = path.join(WORK, token); fs.mkdirSync(dir);
    return { name, dir, file: path.join(dir, "video.mp4"), target: path.join(RENDERS, name + ".mp4"), assets: new Map(), published: false, closed: false };
  }
}
export function stageRenderText(output, target, text) {
  if (output.closed || output.published) throw new Error("Результат уже завершён");
  const file = output.assets.get(target) || path.join(output.dir, crypto.randomUUID() + ".txt");
  fs.writeFileSync(file, text, "utf8"); output.assets.set(target, file);
}
export async function probeRender(file, job = {}) {
  let raw = "";
  await run(job, "ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration", "-of", "json", file], (line) => { raw += line + "\n"; }, 30000);
  const data = JSON.parse(raw), streams = data.streams || [], v = streams.find((s) => s.codec_type === "video");
  const [a, b] = String(v?.r_frame_rate || "30/1").split("/").map(Number);
  return { duration: Number(data.format?.duration) || 0, width: Number(v?.width) || 0, height: Number(v?.height) || 0,
    fps: b ? a / b : 30, audio: streams.some((s) => s.codec_type === "audio") };
}
export async function publishRender(output, job, expectedSeconds) {
  if (!output || output.closed || output.published) throw new Error("Нет незавершённого результата");
  throwIfStopped(job);
  if (!fs.statSync(output.file).isFile() || fs.statSync(output.file).size === 0) throw new Error("Результат рендера пуст");
  const info = await probeRender(output.file, job);
  throwIfStopped(job);
  if (![info.duration, info.width, info.height].every((v) => Number.isFinite(v) && v > 0) || !info.audio)
    throw new Error("Готовый MP4 не содержит корректных видео и звука");
  if (expectedSeconds > 0 && Math.abs(info.duration - expectedSeconds) > Math.max(1, expectedSeconds * 0.01))
    throw new Error(`Длительность MP4 (${info.duration.toFixed(2)} с) не совпала с ожидаемой (${expectedSeconds.toFixed(2)} с)`);
  // Standing rule: no published video carries metadata (server/clean-video.js). The clean copy must still be the same video.
  await videoCleaner.clean(output.file, job);
  throwIfStopped(job);
  const clean = await probeRender(output.file, job);
  if (Math.abs(clean.duration - info.duration) > 0.2 || clean.width !== info.width || clean.height !== info.height || !clean.audio)
    throw new Error("Видео без метаданных не совпало с исходным");
  const created = [];
  try {
    // Файлы сведений малы; запись только с wx, до появления MP4. Чужой существующий файл не заменяем.
    for (const [target, source] of output.assets) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const fd = fs.openSync(target, "wx"); created.push(target);
      try { fs.writeFileSync(fd, fs.readFileSync(source)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    }
    const fd = fs.openSync(output.file, "r+");
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    throwIfStopped(job);
    // link создаёт полное видео одним действием и отказывает при совпадении имени; rename мог бы затереть чужой файл.
    fs.linkSync(output.file, output.target);
    output.published = true;
  } catch (e) {
    for (const file of created) fs.rmSync(file, { force: true });
    throw e;
  }
  return `/renders/${encodeURIComponent(output.name)}.mp4`;
}
export function discardRender(output) {
  if (!output || output.closed) return;
  const relative = path.relative(WORK, path.resolve(output.dir));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || !/^[a-f0-9-]{36}$/.test(relative))
    throw new Error("Небезопасный путь временного результата");
  output.closed = true;
  try { fs.rmSync(output.dir, { recursive: true, force: true }); }
  catch (e) { output.cleanupError = e.message; } // готовое видео не становится ошибкой из-за уборки скрытого каталога
}
