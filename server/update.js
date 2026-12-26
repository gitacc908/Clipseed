// Clipseed uses GitHub Releases by default. Explicit offline and legacy update sources are supported.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn, execFile } from "child_process";
import { promisify } from "node:util";
import { latestRelease, repository } from "./github-update.js";
import { planCheckout } from "../scripts/git-update.mjs";
import { releaseFile } from "../scripts/release-files.mjs";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { ROOT, PORT } from "./config.js";
import { jobs } from "./queue.js";
import { montages } from "./montage.js";
import { longFormBusy } from "./long-form/jobs.js";
import { writes } from "./writer.js";
import { readActive, readManifest, portableFilePlan, TERMINAL, transactionDir, updateResult } from "../scripts/update-transaction.mjs";
import { materialsWorking } from "./material-archive.js";

export const updatesDisabled = () => process.env.STUDIO_UPDATES_DISABLED === "1" || fs.existsSync(path.join(ROOT, "updates-disabled.flag"));
const DISABLED_MESSAGE = "Updates are disabled to preserve this customized Clipseed installation.";
function requireUpdatesEnabled() {
  if (updatesDisabled()) throw new Error(DISABLED_MESSAGE);
}

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
// папка «MotionStudio» на Google Диске автора (доступ «читатель» по ссылке)
export const UPDATE_FOLDER = process.env.STUDIO_UPDATE_FOLDER || "1-9MENENaJXlRAlCiOZqScAAZ1fqoG0_e";
// вместо Диска — обычная папка (проверка обновления, или пакет, принесённый на флешке)
const LOCAL = process.env.STUDIO_UPDATE_DIR || "";
export const VERSION_FILE = "version.json";
export const ZIP_FILE = "MotionStudio-update.zip";
export const UPD = path.join(ROOT, ".cache", "update");
export const RESULT = path.join(UPD, "result.json"); // итог прошлого обновления (пишет updater.mjs)

/** Рабочая копия с git (компьютер автора): обновляется через git, кнопка «Обновить» выключена. */
export const isDevCopy = () => fs.existsSync(path.join(ROOT, ".git"));

/** a новее b? Версии вида 2.1.0. */
export function newer(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

/** Идёт сборка, склейка или работа Claude — обновлять нельзя (и ярлык не гасит сервер). */
export function busyState() {
  const builds = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running").length;
  const joins = longFormBusy() + [...montages.values()].filter((m) => m.status === "running").length;
  const claude = [...writes.values()].filter((t) => t.status === "running").length;
  const materials = materialsWorking();
  return { busy: builds + joins + claude > 0 || materials, builds, joins, claude, materials };
}

const unescape = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Файлы публичной папки Диска: имя → id (страница embeddedfolderview, без ключа API). Чистая функция разбора — для тестов. */
export function parseFolder(html) {
  const out = new Map();
  for (const m of html.matchAll(/id="entry-([\w-]+)"[\s\S]*?class="flip-entry-title">([^<]*)</g)) out.set(unescape(m[2]).trim(), m[1]);
  return out;
}

const driveFile = (id) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "follow" });
  if (!r.ok) throw new Error(`Google Диск ответил ${r.status}`);
  return r;
}

/** Где лежат version.json и пакет: { meta, zip } — адреса или пути. */
async function locate() {
  if (LOCAL) return { meta: path.join(LOCAL, VERSION_FILE), zip: path.join(LOCAL, ZIP_FILE), local: true };
  if (!process.env.STUDIO_UPDATE_FOLDER) {
    const release = await latestRelease();
    return { github: true, meta: release, zip: release?.zip };
  }
  const files = parseFolder(await (await get(`https://drive.google.com/embeddedfolderview?id=${UPDATE_FOLDER}`)).text());
  if (!files.has(VERSION_FILE)) throw new Error("В папке обновлений пока нет version.json");
  return { meta: driveFile(files.get(VERSION_FILE)), zip: files.has(ZIP_FILE) ? driveFile(files.get(ZIP_FILE)) : "" };
}

async function readMeta(where) {
  if (where.github) return where.meta;
  const raw = where.local ? fs.readFileSync(where.meta, "utf8") : await (await get(where.meta)).text();
  try { return JSON.parse(raw.replace(/^﻿/, "")); } catch { throw new Error("version.json в папке обновлений не читается"); }
}

function lastResult() {
  return updateResult(ROOT);
}
const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code !== "ESRCH"; } };
export const retryUpdate = (latest, current, last) => last?.ok === false && last.version === latest && !newer(current, latest);
function installationState() {
  const active = readActive(ROOT);
  return active && !TERMINAL.has(active.status) ? { ...active, recoveryRequired: !isAlive(active.pid) } : null;
}
// Во время подготовки и проверки новой версии новые задания не принимаются; GET и восстановление остаются доступны.
export function updateGuard(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS" || !req.path.startsWith("/api/") || req.path === "/api/update/recover") return next();
  try {
    if ((state.stage && !state.error) || installationState()) return res.status(503).json({ message: "Идёт обновление или требуется его восстановление — новые задания пока недоступны" });
  } catch (e) { return res.status(503).json({ message: e.message }); }
  next();
}

let cache = null;
/** Есть ли новая версия. Ответ Диска запоминается на 10 минут (force — спросить заново). */
export async function checkUpdate(force = false) {
  if (updatesDisabled()) return { current: VERSION, dev: isDevCopy(), disabled: true, available: false, retry: false, recoveryRequired: false, reason: DISABLED_MESSAGE };
  const installation = installationState();
  const base = { current: VERSION, repository, dev: isDevCopy() && !!(LOCAL || process.env.STUDIO_UPDATE_FOLDER), last: lastResult(), installation, recoveryRequired: !!installation?.recoveryRequired, state: state.stage ? { ...state } : null };
  if (!force && cache && Date.now() - cache.at < 10 * 60e3) return { ...cache.info, ...base, retry: retryUpdate(cache.info.latest, VERSION, base.last), available: !!cache.info.available || !!base.recoveryRequired || retryUpdate(cache.info.latest, VERSION, base.last) };
  const info = {};
  try {
    const meta = await readMeta(await locate());
    if (!meta) info.noRelease = true;
    else Object.assign(info, { latest: meta.version, notes: meta.notes || [], date: meta.date || "", size: meta.size || 0, available: newer(meta.version, VERSION) });
  } catch (e) {
    info.error = e.name === "TimeoutError" || /fetch failed/.test(e.message) ? "Could not reach the update source." : e.message;
  }
  cache = { at: Date.now(), info };
  return { ...info, ...base, retry: retryUpdate(info.latest, VERSION, base.last), available: !!info.available || !!base.recoveryRequired || retryUpdate(info.latest, VERSION, base.last) };
}

// ход текущего обновления (окно опрашивает /api/update/status)
const state = { stage: "", error: "", progress: 0 };

/** Скачать, проверить и запустить замену файлов. Сервер после ответа выключается — его поднимет updater.mjs. */
export async function startUpdate(version) {
  requireUpdatesEnabled();
  if (isDevCopy() && (LOCAL || process.env.STUDIO_UPDATE_FOLDER)) throw new Error("Это рабочая копия с git — обновляйте её через git pull.");
  if (busyState().busy) throw new Error("Идёт сборка, склейка или работа Claude — дождитесь конца и обновите.");
  if (state.stage && !state.error) throw new Error("Обновление уже идёт.");
  if (installationState()) throw new Error("Сначала восстановите незавершённое обновление");
  Object.assign(state, { stage: "Ищу обновление…", error: "", progress: 0 });
  run(version).catch((e) => Object.assign(state, { stage: "Ошибка", error: e.message }));
}

async function run(version) {
  requireUpdatesEnabled();
  const where = await locate();
  const meta = await readMeta(where);
  if (!meta) throw new Error("No Clipseed release has been published yet.");
  if (version && version !== meta.version) throw new Error("A different release is available. Check again before installing.");
  const retry = retryUpdate(meta.version, VERSION, lastResult());
  if (!newer(meta.version, VERSION) && !retry) throw new Error(`Новой версии нет: у вас ${VERSION}, в папке ${meta.version}.`);
  if (!where.zip) throw new Error(`В папке обновлений нет ${ZIP_FILE}`);
  fs.rmSync(UPD, { recursive: true, force: true });
  fs.mkdirSync(UPD, { recursive: true });
  const zip = path.join(UPD, "update.zip");
  state.stage = `Скачиваю версию ${meta.version}…`;
  if (where.local) fs.copyFileSync(where.zip, zip);
  else {
    const r = await fetch(where.zip, { headers: where.github ? { Accept: "application/octet-stream" } : {}, signal: AbortSignal.timeout(15 * 60e3), redirect: "follow" });
    if (!r.ok) throw new Error(`Update download failed (HTTP ${r.status}).`);
    const total = Number(r.headers.get("content-length")) || meta.size || 0;
    let got = 0;
    const body = Readable.fromWeb(r.body);
    body.on("data", (c) => { got += c.length; if (total) state.progress = Math.min(99, Math.round((got / total) * 100)); });
    await pipeline(body, fs.createWriteStream(zip));
  }
  state.stage = "Проверяю пакет…";
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(zip)) hash.update(chunk);
  const sum = hash.digest("hex");
  if (meta.sha256 && sum !== meta.sha256)
    throw new Error("The downloaded update failed its SHA-256 check. Check again to retry.");
  const src = path.join(UPD, "new");
  fs.mkdirSync(src, { recursive: true });
  // tar из Windows 10+ распаковывает zip (GNU tar из Git — нет, поэтому полный путь)
  const tar = where.github && process.platform !== "win32" ? "tar" : process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "bsdtar";
  await new Promise((ok, bad) => {
    const p = spawn(tar,["-xf", zip, "-C", src], { windowsHide: true });
    p.on("error", bad);
    p.on("close", (c) => (c === 0 ? ok() : bad(new Error("Не удалось распаковать пакет обновления"))));
  });
  const pkg = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
  if (pkg.version !== meta.version || !fs.existsSync(path.join(src, "update-manifest.json")))
    throw new Error("Пакет обновления повреждён или от другой версии");
  for (const name of ["updater.mjs", "update-runner.mjs", "update-transaction.mjs", "python-runtime.mjs"]) {
    if (!fs.existsSync(path.join(src, "scripts", name))) throw new Error("В пакете нет исполнителя безопасного обновления: " + name);
  }
  let checkoutArgs = [];
  if (where.github) {
    const manifest = readManifest(src);
    const required = ["server.js", "package.json", "package-lock.json", "requirements.txt",
      ...["updater", "update-runner", "update-transaction", "python-runtime", "release-files", "git-update"].map(name => "scripts/" + name + ".mjs")];
    if (required.some(file => !manifest.files.includes(file) || !fs.existsSync(path.join(src, file))))
      throw new Error("The release package is incomplete.");
    if (pkg.name !== "clipseed" || manifest.version !== meta.version || !manifest.files.every(releaseFile))
      throw new Error("Invalid Clipseed application manifest.");
    if (fs.existsSync(path.join(ROOT, ".git"))) {
      if (!/^[0-9a-f]{40}$/.test(manifest.commit)) throw new Error("Invalid release commit.");
      await promisify(execFile)("git", ["-C", ROOT, "fetch", "--no-tags", "https://github.com/" + repository + ".git", manifest.commit],
        { timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
      planCheckout(ROOT, manifest.commit);
      checkoutArgs = ["--checkout", manifest.commit];
    } else portableFilePlan(ROOT, src, manifest);
  }
  if (busyState().busy) throw new Error("Появилась новая задача — дождитесь её завершения и повторите обновление");
  state.stage = "Устанавливаю — студия перезапустится сама…";
  await handoff(path.join(src, "scripts", "updater.mjs"), ["--src", src, "--from", VERSION, ...checkoutArgs, ...(retry ? ["--retry"] : [])]);
}
async function handoff(script, args) {
  fs.mkdirSync(UPD, { recursive: true });
  const log = fs.openSync(path.join(UPD, "update.log"), "a");
  const flag = path.join(UPD, "updating.flag");
  try {
    fs.writeFileSync(flag, String(Date.now()));
    const child = spawn(process.execPath, [script, ...args, "--dest", ROOT, "--pid", String(process.pid), "--port", String(PORT)],
      { cwd: UPD, detached: true, stdio: ["ignore", log, log], windowsHide: true, env: { ...process.env, PORT: String(PORT) } });
    await new Promise((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    child.unref(); setTimeout(() => process.exit(0), 1500);
  } catch (e) { fs.rmSync(flag, { force: true }); throw e; }
  finally { fs.closeSync(log); }
}
export async function startRecovery() {
  requireUpdatesEnabled();
  if (busyState().busy) throw new Error("Сначала дождитесь завершения текущих задач");
  const active = installationState();
  if (!active?.recoveryRequired) throw new Error("Нет прерванного обновления для восстановления");
  const script = path.join(transactionDir(ROOT, active.id), "runner", "updater.mjs");
  if (!fs.existsSync(script)) throw new Error("Не найдена сохранённая копия исполнителя восстановления");
  Object.assign(state, { stage: "Восстанавливаю прежнюю версию…", progress: 0, error: "" });
  try { await handoff(script, ["--recover"]); } catch (e) { state.error = e.message; throw e; }
}

export const updateStatus = () => ({ disabled: updatesDisabled(), ...state, current: VERSION, last: lastResult(), installation: installationState() });

// ───────────────────────── ДАННЫЕ КАРТ ─────────────────────────
// Пакет обновления — только код. Данные не из git (Natural Earth для карт, модель лиц) кладёт установщик (data.zip);
// студии, поставленные раньше или обновлённые кнопкой, докачивают недостающее из той же папки Диска (MotionStudio-data.zip,
// кладёт installer/build.ps1 -Publish). Существующие файлы не трогаются. Тот же список — $data в installer/build.ps1.
export const DATA_FILES = [".cache/ne/ne_10m_admin_0_countries.geojson", ".cache/ne/ne_10m_land.geojson", ".cache/ne/ne_10m_lakes.geojson",
  ".cache/ne/ne_10m_rivers_lake_centerlines.geojson", ".cache/ne/ne_10m_rivers_europe.geojson", ".cache/ne/ne_10m_roads.pkl", ".cache/ne/ne_10m_railroads.pkl",
  ".cache/models/face_detection_yunet_2023mar.onnx"];
export const DATA_ZIP = "MotionStudio-data.zip";
let dataJob = null;
/** Недостающие файлы данных — докачать и разложить (один раз за запуск; повторный вызов ждёт тот же). */
export function ensureData(log = (s) => console.log(s)) {
  if (updatesDisabled() || (!LOCAL && !process.env.STUDIO_UPDATE_FOLDER)) return Promise.resolve(0);
  const missing = DATA_FILES.filter((f) => !fs.existsSync(path.join(ROOT, f)));
  if (!missing.length) return Promise.resolve(0);
  if (dataJob) return dataJob;
  dataJob = (async () => {
    log(`⏳ Нет данных карт (${missing.length} файлов) — докачиваю ${DATA_ZIP} из папки обновлений…`);
    const dir = path.join(ROOT, ".cache", "data-download");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const zip = path.join(dir, "data.zip");
    if (LOCAL) fs.copyFileSync(path.join(LOCAL, DATA_ZIP), zip);
    else {
      const files = parseFolder(await (await get(`https://drive.google.com/embeddedfolderview?id=${UPDATE_FOLDER}`)).text());
      if (!files.has(DATA_ZIP)) throw new Error(`в папке обновлений нет ${DATA_ZIP}`);
      const r = await fetch(driveFile(files.get(DATA_ZIP)), { signal: AbortSignal.timeout(15 * 60e3), redirect: "follow" });
      if (!r.ok) throw new Error(`Google Диск ответил ${r.status}`);
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(zip));
    }
    const out = path.join(dir, "x");
    fs.mkdirSync(out, { recursive: true });
    const tar = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "bsdtar";
    await new Promise((ok, bad) => {
      const p = spawn(tar, ["-xf", zip, "-C", out], { windowsHide: true });
      p.on("error", bad);
      p.on("close", (c) => (c === 0 ? ok() : bad(new Error("не удалось распаковать " + DATA_ZIP))));
    });
    let n = 0;
    for (const f of missing) {
      const src = path.join(out, f);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true });
      fs.copyFileSync(src, path.join(ROOT, f));
      n++;
    }
    fs.rmSync(dir, { recursive: true, force: true });
    log(`✅ Данные карт докачаны: ${n} из ${missing.length}`);
    return n;
  })().catch((e) => { log(`⚠ Данные карт не докачались (${e.message}) — карты «Тактики» будут без берега, рек и дорог; проверьте интернет и перезапустите студию`); return 0; })
    .finally(() => { dataJob = null; });
  return dataJob;
}
