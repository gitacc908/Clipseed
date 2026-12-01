// Сохранённый пакет: атомарная запись и одинаковые параметры первоначальной и ручной сборки части.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ROOT } from "./config.js";

export const BATCHES = path.join(ROOT, ".cache", "batches");
export const HEADING_SECONDS = 3.5;
const KEEP = ["id", "created", "params", "parts", "script", "status", "stage", "phase", "final", "log", "error", "waiting", "needsMontage", "finalHistory"];
export function batchFile(id) {
  if (!/^w[a-z0-9]+$/.test(String(id))) throw new Error("Неверный номер ролика");
  return path.join(BATCHES, id + ".json");
}
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function parseBatch(raw, id) {
  const b = JSON.parse(raw);
  const textFields = ["code", "sceneText", "video", "heading"];
  if (!object(b) || b.id !== id || !object(b.params) || !Array.isArray(b.parts) || !b.parts.length ||
      b.parts.some((p) => !object(p) || typeof p.text !== "string" || textFields.some((k) => p[k] != null && typeof p[k] !== "string") ||
        (p.history != null && (!Array.isArray(p.history) || p.history.some((h) => !object(h) || typeof h.code !== "string" || typeof h.video !== "string")))) ||
      (b.log != null && !Array.isArray(b.log)) || (b.final != null && !object(b.final)))
    throw new Error("Неверная структура сохранённого пакета");
  return b;
}
function readState(file, id) {
  try { const raw = fs.readFileSync(file, "utf8"); return { raw, state: parseBatch(raw, id) }; }
  catch (e) {
    if (e.code === "ENOENT") return { missing: true };
    if (e instanceof SyntaxError || !e.code) return { invalid: true };
    throw e; // отказ доступа/диска нельзя принимать за повреждение данных
  }
}
function checkDeleted(file) {
  if (fs.existsSync(file + ".deleted")) throw new Error("Этот пакет убран из списка");
}
export function loadBatch(id) {
  const file = batchFile(id); checkDeleted(file);
  const current = readState(file, id);
  if (current.state) return current.state;
  const backup = readState(file + ".bak", id);
  if (backup.state) {
    const b = backup.state;
    // Сообщение не участвует в ревизии и не записывается как содержимое проекта.
    Object.defineProperty(b, "recovery", { value: "Загружена резервная копия. Последнее сохранение могло быть потеряно.", enumerable: false });
    return b;
  }
  if (current.missing && backup.missing) throw new Error("Сохранённый пакет не найден");
  throw new Error("Состояние пакета повреждено; корректной резервной копии нет. Файлы сохранены для восстановления.");
}
function atomicWrite(file, raw) {
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    const fd = fs.openSync(tmp, "wx");
    try {
      fs.writeFileSync(fd, raw, "utf8");
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}
function preserveInvalid(file, state) {
  if (state.invalid) fs.copyFileSync(file, file + ".damaged-" + crypto.randomUUID(), fs.constants.COPYFILE_EXCL);
}
export function saveBatch(b) {
  const file = batchFile(b.id); checkDeleted(file);
  const raw = JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, b[k]])), null, 1);
  parseBatch(raw, b.id); // не заменяем рабочее сохранение синтаксически верным, но непригодным JSON
  fs.mkdirSync(BATCHES, { recursive: true });
  const current = readState(file, b.id), backup = readState(file + ".bak", b.id);
  preserveInvalid(file, current);
  if (current.state || !backup.state) {
    preserveInvalid(file + ".bak", backup);
    atomicWrite(file + ".bak", current.state ? current.raw : raw);
  }
  atomicWrite(file, raw);
}
/** Список включает повреждённые записи и пакеты, у которых осталась только резервная копия. */
export function savedBatches() {
  if (!fs.existsSync(BATCHES)) return [];
  const ids = [...new Set(fs.readdirSync(BATCHES).flatMap((f) => f.match(/^(w[a-z0-9]+)\.json(?:\.bak)?$/)?.slice(1) || []))];
  return ids.filter((id) => !fs.existsSync(batchFile(id) + ".deleted")).map((id) => {
    try { return { id, state: loadBatch(id) }; }
    catch (e) { return { id, error: e.message }; }
  });
}
/** Убираем запись без удаления исходников; маркер исключает и основной файл, и резервную копию. */
export function hideBatch(id) {
  const file = batchFile(id); checkDeleted(file);
  if (!fs.existsSync(file) && !fs.existsSync(file + ".bak")) throw new Error("Пакет не найден");
  atomicWrite(file + ".deleted", JSON.stringify({ id, at: new Date().toISOString() }));
}
export function partRenderParams(b, i) {
  const p = b.parts[i], P = b.params;
  const heads = b.parts.filter((v) => v.heading), pad = (n) => String(n).padStart(2, "0");
  const chapter = p.heading && heads.length > 1 ? `${pad(heads.indexOf(p) + 1)} / ${pad(heads.length)}` : "";
  return { ...P, text: p.sceneText || p.text, code: p.code, voiceMode: "file", stockSeries: `${b.id}:${i}`,
    ...(p.heading ? { title: p.heading, subtitle: "", chapter, introSeconds: HEADING_SECONDS }
      : { title: i === 0 ? P.title : "", subtitle: i === 0 ? P.subtitle : "", chapter: "" }) };
}
