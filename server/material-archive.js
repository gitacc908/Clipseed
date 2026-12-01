// Владение долгими архивными операциями: загрузка потоком, дедлайн Python, busy и восстановление.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ROOT, PYTHON } from "./config.js";

export const MAX_ARCHIVE = Number(process.env.STUDIO_MATERIAL_MAX_ARCHIVE_BYTES) || 16 * 1024 ** 3;
const TIMEOUT = Number(process.env.STUDIO_MATERIAL_TIMEOUT_MS) || 30 * 60000;
const TERMINAL = new Set(["committed", "rolled_back", "preparation_failed"]);
const STATUSES = new Set([...TERMINAL, "preparing", "applying", "rolling_back", "rollback_failed"]);
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SCRIPT = fileURLToPath(new URL("../scripts/materials_zip.py", import.meta.url));
let operation = null, lastError = "";
const alive = (pid) => { if (!Number.isSafeInteger(pid) || pid < 1) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code !== "ESRCH"; } };

export function materialPath(rel) {
  const file = path.resolve(ROOT, rel), parts = path.relative(ROOT, file).split(path.sep);
  if (!parts.length || parts.some((s) => !s || s === "..") || path.isAbsolute(path.relative(ROOT, file))) throw new Error("Путь архива вне студии");
  let current = ROOT;
  for (const p of parts) {
    current = path.join(current, p);
    try { if (fs.lstatSync(current).isSymbolicLink()) throw new Error("Ссылка вместо папки архива"); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  return file;
}
export function materialArchiveState() {
  let tx = null;
  const pointer = materialPath(".cache/material-import-active.json");
  try {
    const { id } = JSON.parse(fs.readFileSync(pointer, "utf8"));
    if (!UUID.test(id)) throw new Error("Повреждён указатель импорта материалов");
    tx = JSON.parse(fs.readFileSync(materialPath(`.cache/material-imports/${id}/state.json`), "utf8"));
    if (tx.format !== 1 || tx.id !== id || !STATUSES.has(tx.status)) throw new Error("Повреждён журнал импорта материалов");
  } catch (e) { if (e.code !== "ENOENT" || fs.existsSync(pointer)) throw e; }
  const pending = !!tx && !TERMINAL.has(tx.status), worker = pending && alive(tx.pid), busy = !!operation || worker;
  return { busy, kind: operation?.kind || (worker ? "import" : ""), phase: operation?.phase || (worker ? "Импорт выполняется отдельным процессом" : ""), error: lastError,
    recoveryRequired: pending && !busy, transaction: tx?.id, status: tx?.status, maxArchiveBytes: MAX_ARCHIVE };
}
export function materialsWorking() { try { return materialArchiveState().busy; } catch { return true; } }

export function materialGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  try {
    const s = materialArchiveState();
    const archiveRoute = /^\/api\/materials-(import|export|recover)$/.test(req.path);
    if (archiveRoute) return next(); // собственная проверка эксклюзивного владения до чтения тела
    if (s.recoveryRequired || (s.busy && s.kind !== "export") || (s.busy && req.path.startsWith("/api/materials/")))
      return res.status(503).json({ message: "Материалы импортируются или требуют восстановления — дождитесь завершения операции" });
  } catch (e) { return res.status(503).json({ message: e.message }); }
  next();
}
export async function withMaterials(kind, fn) {
  const state = materialArchiveState();
  if (state.busy) throw new Error("С материалами уже выполняется другая операция");
  if (kind !== "recover" && state.recoveryRequired) throw new Error("Сначала восстановите прерванный импорт материалов");
  operation = { kind, phase: kind === "import" ? "Загрузка архива" : kind === "export" ? "Создание архива" : "Восстановление материалов" }; lastError = "";
  try { return await fn(); }
  catch (e) { lastError = e.message; throw e; }
  finally { operation = null; }
}
export function zipScript(args) {
  return new Promise((resolve, reject) => {
    if (operation) operation.phase = args[0] === "import" ? "Проверка и импорт архива" : operation.phase;
    const child = spawn(PYTHON, [SCRIPT, ...args], { cwd: ROOT, windowsHide: true });
    let out = "", err = "", expired = false, spawnError;
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => { out = (out + d).slice(-65536); });
    child.stderr.on("data", (d) => { err = (err + d).slice(-65536); });
    child.once("error", (e) => { spawnError = e; });
    const timer = setTimeout(() => { expired = true; child.kill("SIGKILL"); }, TIMEOUT);
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && !expired && !spawnError) { try { return resolve(JSON.parse(out)); } catch { /* неверный ответ исполнителя */ } }
      reject(new Error(expired ? "Превышено время операции. Проверьте, требуется ли восстановление материалов" : spawnError?.message || err.trim().split(/\r?\n/).pop() || `Архив: код ${code}`));
    });
  });
}
export async function receiveArchive(req) {
  if (Number(req.headers["content-length"]) > MAX_ARCHIVE) { req.resume(); throw Object.assign(new Error("Архив превышает допустимый размер"), { status: 413 }); }
  const folder = materialPath(".cache/imports"); fs.mkdirSync(folder, { recursive: true });
  const file = materialPath(`.cache/imports/${crypto.randomUUID()}.zip`);
  let size = 0;
  const limit = new Transform({ transform(chunk, _encoding, done) {
    size += chunk.length;
    done(size > MAX_ARCHIVE ? Object.assign(new Error("Архив превышает допустимый размер"), { status: 413 }) : null, size > MAX_ARCHIVE ? undefined : chunk);
  } });
  try {
    await pipeline(req, limit, fs.createWriteStream(file, { flags: "wx" }), { signal: AbortSignal.timeout(TIMEOUT) });
    if (!size) throw new Error("Пустой архив");
    return file;
  } catch (e) { fs.rmSync(file, { force: true }); throw e; }
}
