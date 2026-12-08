// Локальные замеры: монотонные часы, отдельная запись каждого запуска, без текста/кода/ключей.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { performance } from "node:perf_hooks";
import * as config from "./config.js";

const LABELS = { voice: "Озвучка", props: "Подготовка материалов", visual: "Проект и кадры", blender: "Кадры Blender (Фитнес)", browser: "Подготовка браузера", build: "Сборка проекта", frames: "Рендер кадров", audio: "Сведение звука", checks: "Проверки и контактные листы", sheets: "Контактные листы", framecheck: "Проверка готовых кадров", "artwork selection": "Проверка подбора кадров", "artwork review": "Проверка кадров по тексту", "story frame review": "Проверка улики и финала", publish: "Проверка и выпуск видео", typecheck: "Проверка типов", stock: "Подбор стоков", probe: "Проверка исходных частей", montage: "Склейка частей" };
const CONTEXT = new Set(["theme", "niche", "renderer", "fps", "width", "height", "videoSeconds", "frames", "parts", "voiceMode", "trim", "output"]);
const TERMINAL = new Set(["done", "error", "cancelled", "timed_out"]);
const FILE = /^\d{13}-[a-f0-9-]{36}\.json$/;
const ms = (n) => Math.max(0, Math.round(n * 10) / 10);
const alive = (pid) => { if (!Number.isSafeInteger(pid) || pid < 1) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code !== "ESRCH"; } };

export function createRecorder({ directory, now = () => performance.now(), wall = () => Date.now(), write, flushTimeout = 1000 } = {}) {
  const tasks = new WeakMap(), live = new Set(), session = crypto.randomUUID();
  const folder = () => typeof directory === "function" ? directory() : directory;
  async function store(file, record) {
    if (write) return write(file, record);
    const dir = folder(); await fs.mkdir(dir, { recursive: true });
    if ((await fs.lstat(dir)).isSymbolicLink()) throw new Error("Ссылка вместо каталога замеров");
    const target = path.join(dir, file), tmp = target + "." + crypto.randomUUID() + ".tmp";
    try { await fs.writeFile(tmp, JSON.stringify(record), { flag: "wx", mode: 0o600 }); await fs.rename(tmp, target); }
    finally { await fs.rm(tmp, { force: true }); }
  }
  function view(task) {
    const s = tasks.get(task); if (!s) return null;
    const end = s.end ?? now(), r = s.record;
    return { ...r, context: { ...r.context }, counters: { ...r.counters },
      queueMs: ms((s.start ?? end) - s.created), totalMs: ms(end - s.created), activeMs: s.start == null ? 0 : ms(end - s.start),
      stages: s.spans.map((p) => ({ key: p.key, label: LABELS[p.key], parent: p.parent, parallel: p.parallel, status: p.status,
        offsetMs: ms(p.start - s.created), durationMs: ms((p.end ?? end) - p.start) })),
      persistence: s.failed ? "error" : s.delayed && s.pending ? "pending" : "local", reportUrl: `/api/metrics/${r.file}` };
  }
  function schedule(task) {
    const s = tasks.get(task); if (!s || s.failed) return;
    s.latest = view(task);
    if (s.pending) return;
    s.pending = (async () => {
      try { while (s.latest) { const record = s.latest; s.latest = null; await store(s.record.file, record); } }
      catch (e) { s.failed = true; s.latest = null; console.warn("⚠ Замеры не сохранены: " + (e.code || e.message)); }
      finally { s.pending = null; }
    })();
  }
  function context(task, data) {
    const s = tasks.get(task); if (!s || s.end != null) return;
    for (const [k, v] of Object.entries(data)) if (CONTEXT.has(k) && ((typeof v === "number" && Number.isFinite(v) && v >= 0) || typeof v === "boolean" || (typeof v === "string" && v.length <= 100))) s.record.context[k] = v;
  }
  function begin(task, kind, data = {}) {
    const prior = tasks.get(task); if (prior && prior.end == null) return;
    const created = now(), at = wall(), id = crypto.randomUUID();
    live.add(id);
    tasks.set(task, { created, start: null, end: null, spans: [], pending: null, latest: null, failed: false,
      record: { schema: 1, id, taskId: String(task.id || "").slice(0, 100), kind, session, pid: process.pid,
        file: `${String(at).padStart(13, "0")}-${id}.json`, createdAt: new Date(at).toISOString(), startedAt: null, finishedAt: null, status: "queued", context: {}, counters: {} } });
    context(task, data);
  }
  function start(task) {
    const s = tasks.get(task); if (!s || s.start != null || s.end != null) return;
    s.start = now(); s.record.startedAt = new Date(wall()).toISOString(); s.record.status = "running"; schedule(task);
  }
  const status = (task, failed = false) => task.cancelled ? "cancelled" : task.timedOut ? "timed_out" : failed || task.failure ? "error" : "done";
  async function measure(task, key, fn, { parent = null, parallel = false } = {}) {
    const s = tasks.get(task);
    if (!s || s.end != null || !LABELS[key] || s.spans.length >= 128) return fn();
    const p = { key, parent, parallel, start: now(), end: null, status: "running" }; s.spans.push(p); schedule(task);
    let failed = false;
    try { return await fn(); }
    catch (e) { failed = true; throw e; }
    finally { if (s.end == null) { p.end = now(); p.status = status(task, failed); schedule(task); } }
  }
  function count(task, key, n = 1) {
    const s = tasks.get(task); if (!s || s.end != null || !["ttsHit", "ttsMiss"].includes(key) || !Number.isFinite(n) || n < 0) return;
    s.record.counters[key] = (s.record.counters[key] || 0) + n;
  }
  async function finish(task) {
    const s = tasks.get(task); if (!s || s.end != null) return;
    s.end = now(); s.record.status = status(task, task.status === "error"); s.record.finishedAt = new Date(wall()).toISOString();
    for (const p of s.spans) if (p.end == null) { p.end = s.end; p.status = s.record.status === "done" ? "interrupted" : s.record.status; }
    schedule(task);
    if (s.pending) {
      let timer;
      try { await Promise.race([s.pending, new Promise((resolve) => { timer = setTimeout(() => { s.delayed = true; resolve(); }, flushTimeout); })]); }
      finally { clearTimeout(timer); }
    }
    live.delete(s.record.id);
  }
  function validate(record, file) {
    if (!record || record.schema !== 1 || record.file !== file || !["render", "montage"].includes(record.kind) || !Array.isArray(record.stages) || record.stages.length > 128 || !record.context || !Number.isFinite(record.totalMs)) throw new Error("Повреждён отчёт замеров");
    if (!TERMINAL.has(record.status) && (record.pid === process.pid ? record.session !== session || !live.has(record.id) : !alive(record.pid))) {
      return { ...record, status: "interrupted", partial: true, stages: record.stages.map((p) => p.status === "running" ? { ...p, status: "interrupted" } : p) };
    }
    return record;
  }
  async function read(file) {
    if (!FILE.test(file)) throw Object.assign(new Error("Отчёт не найден"), { code: "ENOENT" });
    const dir = folder();
    if ((await fs.lstat(dir)).isSymbolicLink()) throw new Error("Ссылка вместо каталога замеров");
    const target = path.join(dir, file), stat = await fs.lstat(target);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 256 * 1024) throw new Error("Недопустимый отчёт замеров");
    return validate(JSON.parse(await fs.readFile(target, "utf8")), file);
  }
  async function list(limit = 30) {
    const take = Math.min(100, Math.max(1, Math.trunc(Number(limit)) || 30));
    let files;
    try { if ((await fs.lstat(folder())).isSymbolicLink()) throw new Error("Ссылка вместо каталога замеров"); files = await fs.readdir(folder()); }
    catch (e) { if (e.code === "ENOENT") return { records: [], invalid: 0 }; throw e; }
    const records = []; let invalid = 0;
    for (const file of files.filter((f) => FILE.test(f)).sort().reverse().slice(0, take)) {
      try { records.push(await read(file)); } catch { invalid++; }
    }
    return { records, invalid };
  }
  return { begin, start, measure, context, count, finish, view, read, list };
}

export const metrics = createRecorder({ directory: () => process.env.STUDIO_METRICS || path.join(config.RENDERS, ".metrics") });
