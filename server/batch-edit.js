// Ручная правка одной части: отдельный вариант → принятие → новая склейка. Claude и синтез голоса не вызываются.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { RENDERS, VOICE_UPLOADS, MAX_RENDER_MIN } from "./config.js";
import { loadBatch, savedBatches, saveBatch, partRenderParams } from "./batch-state.js";
import { writes, newTask, runTask } from "./writer.js";
import { enqueue, cancel, view } from "./queue.js";
import { montages, runMontage, cancelMontage } from "./montage.js";
import { normalize } from "./params.js";
import { throwIfStopped } from "./operation.js";

const revision = (b) => crypto.createHash("sha256").update(JSON.stringify({ params: b.params, parts: b.parts, final: b.final })).digest("hex");
// Other productions may run in parallel; only work on this same batch (its own run, a part edit, a join) blocks changes to it.
const batchBusy = (id) => [...writes.values()].some((t) => t.status === "running" && (t.id === id || t.batchId === id));
function idle(id) {
  if (batchBusy(id)) throw new Error("Этот пакет сейчас занят — дождитесь завершения его задачи или отмените её");
}
function editable(id) {
  const b = loadBatch(id);
  if (writes.get(id)?.status === "running") throw new Error("Этот пакет ещё собирается");
  return b;
}
function partOf(b, index) {
  const i = Number(index) - 1;
  if (!/^\d+$/.test(String(index)) || !Number.isSafeInteger(i) || !b.parts[i]) throw new Error("Часть не найдена");
  const p = b.parts[i];
  if (!p.code || !p.video) throw new Error("Сначала соберите эту часть пакета");
  return { p, i };
}
function videoFile(name) {
  if (typeof name !== "string" || path.basename(name) !== name || !/\.mp4$/i.test(name) || !fs.existsSync(path.join(RENDERS, name)))
    throw new Error("Файл части не найден в папке renders: " + String(name || ""));
  return name;
}
const videoUrl = (name) => "/renders/" + encodeURIComponent(name);
function persist(b) {
  saveBatch(b); // память меняем только после успешной записи
  const live = writes.get(b.id);
  if (live?.kind === "batch") Object.assign(live, { parts: b.parts, final: b.final, phase: b.phase, needsMontage: b.needsMontage, finalHistory: b.finalHistory });
}
function editableSummary(b) {
  return { id: b.id, created: b.created, theme: b.params?.theme, title: b.params?.title || "", final: b.final, needsMontage: !!b.needsMontage, recovery: b.recovery,
    parts: b.parts.map((p, i) => ({ index: i + 1, heading: p.heading || "", seconds: p.seconds, ready: !!(p.code && p.video), video: p.video ? videoUrl(p.video) : "", versions: p.history?.length || 0 })) };
}
export function editableBatch(id) { return editableSummary(editable(id)); }
export function editableBatches() {
  return savedBatches().flatMap(({ id, state }) => {
    if (!state || writes.get(id)?.status === "running") return [];
    const b = editableSummary(state);
    return b.parts.some((p) => p.ready) ? [b] : [];
  }).sort((a, b) => String(b.created || "").localeCompare(String(a.created || "")));
}
export function editablePart(id, index) {
  const b = editable(id), { p } = partOf(b, index);
  return { ...editableBatch(id), index: Number(index), code: p.code, text: p.sceneText || p.text, video: videoUrl(p.video), revision: revision(b), versions: p.history?.length || 0 };
}
export function editView(task) {
  if (!task || !["part-edit", "batch-join"].includes(task.kind)) throw new Error("Задача правки не найдена — после перезапуска выберите часть заново");
  return { id: task.id, kind: task.kind, batchId: task.batchId, index: task.index, status: task.status, stage: task.stage, error: task.error,
    progress: task.job ? Math.round(task.job.progress || 0) : task.montage?.progress || 0,
    preview: task.preview, final: task.final, accepted: !!task.accepted,
    job: task.job ? view(task.job) : undefined };
}
export function startPartEdit(id, index, code, baseRevision) {
  let b, i, params;
  const { task } = newTask("part-edit", () => {
    idle(id); // a second edit or a join of this batch would build on a revision the first one is about to change
    b = editable(id); ({ i } = partOf(b, index));
    if (baseRevision !== revision(b)) throw new Error("Пакет изменился — откройте часть заново перед сборкой");
    // Нельзя молча распознать или синтезировать голос: используем только сохранённые файлы пакета.
    for (const [key, label] of [["voiceAudio", "озвучки"], ["voiceTiming", "таймингов"]]) {
      const name = b.params?.[key];
      if (!name || path.basename(name) !== name || !fs.existsSync(path.join(VOICE_UPLOADS, name)))
        throw new Error(`Не найден исходный файл ${label} пакета. Восстановите его в папке voice_uploads`);
    }
    params = normalize({ ...partRenderParams(b, i), code }, { savedScene: true });
    return "";
  });
  Object.assign(task, { batchId: id, index: i + 1, baseRevision, code: params.code, stage: `Сборка части ${i + 1} с прежней озвучкой` });
  return runTask(task, async () => {
    task.job = enqueue(params);
    task.cancelJob = () => cancel(task.job);
    await task.job.finished;
    if (task.job.status === "cancelled") task.cancelled = true;
    throwIfStopped(task);
    if (task.job.status !== "done") throw new Error(task.job.error || "Часть не собралась");
    const name = videoFile(path.basename(task.job.videoUrl || ""));
    task.preview = { name, url: videoUrl(name) };
    task.stage = "Вариант готов — просмотрите и примите замену";
  });
}
const snapshot = (p) => ({ code: p.code, video: p.video, rounds: p.rounds, left: p.left, at: new Date().toISOString() });
export function acceptPartEdit(id, index, taskId) {
  idle(id);
  const b = editable(id), { p } = partOf(b, index), t = writes.get(taskId);
  if (!t || t.kind !== "part-edit" || t.status !== "done" || t.batchId !== id || t.index !== Number(index) || !t.preview || t.accepted)
    throw new Error("Нет готового непринятого варианта этой части");
  if (revision(b) !== t.baseRevision) throw new Error("Пакет изменился — соберите новый вариант части");
  videoFile(t.preview.name);
  p.history = [...(p.history || []), snapshot(p)];
  Object.assign(p, { code: t.code, video: t.preview.name, rounds: 0, left: t.job?.warnings?.length || 0 });
  b.needsMontage = true;
  persist(b); t.accepted = true;
  return editablePart(id, index);
}
export function restorePart(id, index, baseRevision) {
  idle(id);
  const b = editable(id), { p } = partOf(b, index), old = p.history?.at(-1);
  if (revision(b) !== baseRevision) throw new Error("Пакет изменился — откройте часть заново перед возвратом");
  if (!old) throw new Error("Предыдущей версии этой части нет");
  videoFile(old.video);
  p.history = [...p.history.slice(0, -1), snapshot(p)];
  Object.assign(p, { code: old.code, video: old.video, rounds: old.rounds, left: old.left });
  b.needsMontage = true; persist(b);
  return editablePart(id, index);
}
export function startBatchJoin(id) {
  let b, baseRevision;
  const { task } = newTask("batch-join", () => {
    idle(id);
    b = editable(id);
    b.parts.forEach((p) => videoFile(p.video));
    baseRevision = revision(b);
    return "";
  });
  Object.assign(task, { batchId: id, stage: "Повторная склейка частей" });
  return runTask(task, async () => {
    let final;
    if (b.parts.length === 1) {
      const name = b.parts[0].video, src = name.replace(/\.mp4$/i, ".sources.txt");
      final = { name, url: videoUrl(name), sources: fs.existsSync(path.join(RENDERS, src)) ? videoUrl(src) : undefined };
    } else {
      const m = { id: "e" + task.id, refs: b.parts.map((p) => p.video), trim: true, status: "running", progress: 0 };
      task.montage = m; montages.set(m.id, m);
      task.cancelJob = () => cancelMontage(m);
      const timer = setTimeout(() => { task.timedOut = true; cancelMontage(m); }, MAX_RENDER_MIN * 60000);
      try { await runMontage(m); } catch (e) { throwIfStopped(task); throw e; } finally { clearTimeout(timer); }
      throwIfStopped(task);
      final = { name: m.outName + ".mp4", url: m.url, sources: m.sources ? videoUrl(m.outName + ".sources.txt") : undefined };
    }
    throwIfStopped(task);
    if (revision(editable(id)) !== baseRevision) throw new Error("Пакет изменился во время склейки — повторите её");
    if (b.final) b.finalHistory = [...(b.finalHistory || []), b.final];
    b.final = final; b.needsMontage = false; b.phase = "done";
    persist(b); task.final = final; task.stage = "Готов новый ролик целиком";
  });
}
