// Журнал и откат обновления. Только Node API: модуль работает при частично заменённом приложении.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { styleAsset } from "./release-files.mjs";
import { planCheckout, applyCheckout, restoreCheckout } from "./git-update.mjs";
export const TERMINAL = new Set(["committed", "rolled_back", "preparation_failed"]);
const STATUSES = new Set([...TERMINAL, "preparing", "backed_up", "applying", "validating", "rolling_back", "rollback_failed"]);
const PROTECTED = new Set([".git", ".cache", ".jobs", ".long-form", "node_modules", "renders", "screenshots", "people", "characters", "backgrounds", "clipart", "footage", "memes", "music", "sfx", "agent-workspace", "feedback", ".claude", ".claude-memory", ".codex", ".agents", ".aws"]);
const PRIVATE = new Set(["stock-keys.json", "voice-keys.json", "studio-private.json", "demo.json"]);
export function atomicJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    const fd = fs.openSync(tmp, "wx");
    try { fs.writeFileSync(fd, JSON.stringify(data, null, 1)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}
export const digest = (file) => { try { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); } catch (e) { if (e.code === "ENOENT") return ""; throw e; } };
export function lockDigest(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8")); delete data.version;
    if (data.packages?.[""]) delete data.packages[""].version;
    return crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
  } catch (e) { if (e instanceof SyntaxError || e.code === "ENOENT") return digest(file); throw e; }
}
export function programPath(root, rel, internal = false) {
  if (typeof rel !== "string" || !rel || /[\\:\0]/.test(rel) || path.isAbsolute(rel)) throw new Error("Недопустимый путь обновления");
  const parts = rel.split("/");
  if (parts.some((p) => !p || p === "." || p === ".." || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(p))) throw new Error("Недопустимый путь обновления: " + rel);
  const first = parts[0].toLowerCase();
  const preview = /^public\/(voiceover\.mp3|music\.(mp3|wav|m4a|ogg|aac|flac|opus))$/i.test(rel);
  if (!(internal && rel === ".cache/python-runtime.json") && (PROTECTED.has(first) || PRIVATE.has(first) || first.startsWith(".env") || preview)) throw new Error("Обновление не может менять пользовательские данные: " + rel);
  const target = path.resolve(root, ...parts), relative = path.relative(path.resolve(root), target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Путь обновления вне программы");
  let existing = target;
  while (!fs.existsSync(existing)) { const parent = path.dirname(existing); if (parent === existing) throw new Error("Нет корня обновления"); existing = parent; }
  const real = path.relative(fs.realpathSync(root), fs.realpathSync(existing));
  if (real.startsWith("..") || path.isAbsolute(real)) throw new Error("Путь обновления выходит через ссылку: " + rel);
  return target;
}
export function readManifest(root) {
  const data = JSON.parse(fs.readFileSync(path.join(root, "update-manifest.json"), "utf8"));
  if (!data || !/^\d+\.\d+\.\d+$/.test(data.version) || !Array.isArray(data.files) || !data.files.length) throw new Error("Повреждён манифест обновления");
  const seen = new Set();
  for (const rel of data.files) {
    programPath(root, rel);
    const key = rel.toLowerCase(); if (seen.has(key) || key === "update-manifest.json") throw new Error("Повтор файла в манифесте"); seen.add(key);
  }
  return data;
}
export const activeFile = (root) => path.join(root, ".cache", "update-active.json");
export function readActive(root) {
  let active;
  try { active = JSON.parse(fs.readFileSync(activeFile(root), "utf8")); }
  catch (e) { if (e.code === "ENOENT") return null; throw new Error("Не читается журнал обновления — автоматическая замена остановлена"); }
  if (!active || !/^[a-f0-9-]{36}$/.test(active.id) || !Number.isSafeInteger(active.pid) || active.pid < 1) throw new Error("Повреждён указатель обновления");
  const dir = transactionDir(root, active.id), state = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  if (state.id !== active.id || path.resolve(state.root) !== path.resolve(root) || !STATUSES.has(state.status)) throw new Error("Повреждён журнал обновления");
  // Журнал записывается первым: сбой перед обновлением указателя не должен отменить уже завершённую установку.
  return { ...active, status: state.status, from: state.from, target: state.target, at: state.updatedAt, error: state.error };
}
export function transactionDir(root, id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Некорректный номер обновления");
  const dir = path.join(root, ".cache", "update-transactions", id);
  const relative = path.relative(fs.realpathSync(root), fs.realpathSync(dir));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Журнал обновления вне программы");
  return dir;
}
export function saveTransaction(tx) {
  tx.updatedAt = new Date().toISOString();
  atomicJson(path.join(tx.dir, "state.json"), tx);
  atomicJson(activeFile(tx.root), { id: tx.id, pid: process.pid, status: tx.status, from: tx.from, target: tx.target });
}
export function loadTransaction(root) {
  const active = readActive(root); if (!active) return null;
  const dir = transactionDir(root, active.id), tx = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
  if (path.resolve(tx.root) !== path.resolve(root) || tx.id !== active.id || path.resolve(tx.dir) !== path.resolve(dir) || !Array.isArray(tx.records)) throw new Error("Повреждён журнал восстановления");
  for (const r of tx.records) programPath(root, r.rel, true);
  return tx;
}
function copyAtomic(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true }); const tmp = target + "." + crypto.randomUUID() + ".tmp";
  try { fs.copyFileSync(source, tmp, fs.constants.COPYFILE_EXCL); const fd = fs.openSync(tmp, "r+"); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, target); }
  finally { fs.rmSync(tmp, { force: true }); }
}
function artworkBlob(file) {
  if (!fs.existsSync(file)) return undefined;
  const bytes = fs.readFileSync(file);
  return crypto.createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}

// Only replace or retire art that is still the version previously shipped.
// Unknown files in these directories belong to the user.
export function portableFilePlan(root, src, incoming) {
  const previous = fs.existsSync(path.join(root, "update-manifest.json")) ? readManifest(root) : null;
  const keep = new Set(incoming.files.map(file => process.platform === "win32" ? file.toLowerCase() : file));
  function changeArt(file, next) {
    const base = previous?.artwork?.[file];
    const local = artworkBlob(programPath(root, file));
    if (local === next || (base !== undefined && base === next)) return false;
    if (local === undefined || local === base) return true;
    throw new Error("Local style artwork conflicts with this release: " + file + ". Move your copy aside before updating.");
  }
  const files = incoming.files.filter(file => {
    if (!styleAsset(file)) return true;
    const next = artworkBlob(programPath(src, file));
    if (!next || next !== incoming.artwork?.[file]) throw new Error("Invalid release artwork fingerprint: " + file);
    return changeArt(file, next);
  });
  const old = (previous?.files || []).filter(file => !keep.has(process.platform === "win32" ? file.toLowerCase() : file)
    && (!(styleAsset(file) || previous.artwork?.[file]) || changeArt(file, undefined)));
  return { files, old };
}
export function createTransaction(root, src, from, retry = false, prepare = () => {}, commit = "") {
  root = path.resolve(root); src = path.resolve(src);
  if (root === src || root.startsWith(src + path.sep)) throw new Error("Папка пакета должна отличаться от активной установки");
  if (fs.existsSync(path.join(root, ".git")) && !commit) throw new Error("Рабочая копия с git не обновляется установщиком");
  const active = readActive(root);
  if (active && !TERMINAL.has(active.status)) throw new Error("Сначала восстановите незавершённое обновление");
  const manifest = readManifest(src), pkg = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
  if (pkg.version !== manifest.version || !manifest.files.includes("package.json") || !manifest.files.includes("server.js")) throw new Error("Пакет обновления не соответствует манифесту");
  for (const rel of manifest.files) if (!fs.statSync(programPath(src, rel)).isFile()) throw new Error("Нет файла пакета: " + rel);
  // Older offline packages predate artwork fingerprints. Record the staged stock
  // bytes before applying the package so later updates can recognize them.
  if (!manifest.artwork && manifest.files.some(styleAsset)) {
    manifest.artwork = Object.fromEntries(manifest.files.filter(styleAsset).map(file =>
      [file, artworkBlob(programPath(src, file))]));
    atomicJson(path.join(src, "update-manifest.json"), manifest);
  }
  const checkout = commit ? planCheckout(root, commit) : null;
  const id = crypto.randomUUID(), dir = path.join(root, ".cache", "update-transactions", id);
  fs.mkdirSync(dir, { recursive: true }); transactionDir(root, id);
  const tx = { id, root, src, dir, from, checkout, target: manifest.version, status: "preparing", records: [], files: manifest.files, old: [],
    nodeChanged: retry || !fs.existsSync(path.join(root, "node_modules")) || lockDigest(path.join(src, "package-lock.json")) !== lockDigest(path.join(root, "package-lock.json")),
    pythonChanged: retry || digest(path.join(src, "requirements.txt")) !== digest(path.join(root, "requirements.txt")), hadNode: fs.existsSync(path.join(root, "node_modules")) };
  // Восстановитель должен быть целиком сохранён до публикации указателя активной операции.
  prepare(tx); saveTransaction(tx); return tx;
}
export function backupTransaction(tx) {
  if (!tx.checkout) Object.assign(tx, portableFilePlan(tx.root, tx.src, readManifest(tx.src)));
  const paths = new Set(tx.checkout ? [] : [...tx.files, ...tx.old, "update-manifest.json"]);
  if (tx.pythonChanged) paths.add(".cache/python-runtime.json");
  tx.records = [...paths].map((rel) => {
    const file = programPath(tx.root, rel, true), exists = fs.existsSync(file);
    if (exists && !fs.statSync(file).isFile()) throw new Error("Вместо файла программы обнаружена папка: " + rel);
    const backup = path.join(tx.dir, "backup", rel);
    if (exists) copyAtomic(file, backup);
    return { rel, exists, hash: exists ? digest(backup) : "" };
  });
  tx.status = "backed_up"; saveTransaction(tx);
}
function archive(tx, file, rel) {
  if (!fs.existsSync(file)) return;
  const dest = path.join(tx.dir, "preserved", crypto.randomUUID(), rel); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.renameSync(file, dest);
}
export function applyTransaction(tx, point = () => {}) {
  for (const record of tx.records) {
    if (styleAsset(record.rel) && digest(programPath(tx.root, record.rel)) !== record.hash)
      throw new Error("Style artwork changed during installation: " + record.rel);
  }
  tx.status = "applying"; saveTransaction(tx); point("before-apply", tx);
  if (tx.nodeChanged) {
    if (tx.hadNode) fs.renameSync(path.join(tx.root, "node_modules"), path.join(tx.dir, "old-node_modules"));
    point("old-node-moved", tx);
    fs.renameSync(path.join(tx.src, "node_modules"), path.join(tx.root, "node_modules"));
  }
  if (tx.checkout) applyCheckout(tx.root, tx.checkout);
  else {
    for (const rel of tx.files) { copyAtomic(programPath(tx.src, rel), programPath(tx.root, rel)); point("file:" + rel, tx); }
    const key = (rel) => process.platform === "win32" ? rel.toLowerCase() : rel;
    const keep = new Set(tx.files.map(key));
    for (const rel of tx.old) if (!keep.has(key(rel))) archive(tx, programPath(tx.root, rel), rel);
    copyAtomic(path.join(tx.src, "update-manifest.json"), path.join(tx.root, "update-manifest.json"));
  }
  if (tx.pythonChanged) atomicJson(programPath(tx.root, ".cache/python-runtime.json", true), { directory: tx.pythonDirectory, version: tx.target });
  tx.status = "validating"; saveTransaction(tx);
}
export function rollbackTransaction(tx, point = () => {}) {
  if (TERMINAL.has(tx.status)) return;
  if (["preparing", "backed_up"].includes(tx.status)) { tx.status = "preparation_failed"; saveTransaction(tx); return; }
  tx.status = "rolling_back"; saveTransaction(tx);
  // Все резервные файлы проверяем до восстановления первого из них.
  for (const r of tx.records) if (r.exists && digest(path.join(tx.dir, "backup", r.rel)) !== r.hash) throw new Error("Повреждена резервная копия: " + r.rel);
  if (tx.nodeChanged) {
    const old = path.join(tx.dir, "old-node_modules"), active = path.join(tx.root, "node_modules");
    if (fs.existsSync(old)) { archive(tx, active, "node_modules"); fs.renameSync(old, active); }
    else if (!tx.hadNode) archive(tx, active, "node_modules");
    else if (!fs.existsSync(active)) throw new Error("Не найдены прежние Node-пакеты");
  }
  if (tx.checkout) restoreCheckout(tx.root, tx.checkout);
  for (const r of tx.records) {
    const target = programPath(tx.root, r.rel, true); archive(tx, target, r.rel);
    if (r.exists) copyAtomic(path.join(tx.dir, "backup", r.rel), target);
    point("restored:" + r.rel, tx);
  }
  tx.status = "rolled_back"; saveTransaction(tx);
}
export function updateResult(root) {
  let result;
  try { result = JSON.parse(fs.readFileSync(path.join(root, ".cache", "update", "result.json"), "utf8")); } catch { result = null; }
  const active = readActive(root);
  if (!active || !TERMINAL.has(active.status)) return result;
  const ok = active.status === "committed";
  if (result?.transaction === active.id && result.ok === ok && !result.recoveryRequired) return result;
  return { ok, from: active.from, version: active.target, transaction: active.id, at: active.at,
    rolledBack: !ok, retryable: !ok, notes: ok ? [] : [active.error || "Обновление прервано", "Прежняя версия восстановлена. Обновление можно повторить."] };
}
