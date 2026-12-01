// Настоящие маршруты, параметры, состояние и задачи студии; только рендер и ffmpeg заменены исполнителями.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-part-edit-"));
const renders = path.join(root, "renders"), voices = path.join(root, "voices");
fs.mkdirSync(renders); fs.mkdirSync(voices);
const config = await import("../../server/config.js");
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...config, ROOT: root, RENDERS: renders, VOICE_UPLOADS: voices } });
const jobs = new Map(), montages = new Map();
let seq = 0, pendingMontage, montageRefs;
const deferred = () => { let resolve; const promise = new Promise((r) => resolve = r); return { promise, resolve }; };
mock.module(new URL("../../server/queue.js", import.meta.url), { namedExports: {
  jobs,
  enqueue(params) {
    const d = deferred(), job = { id: "j" + ++seq, params, progress: 12, status: "running", stage: "Тестовая сборка", warnings: [], finished: d.promise, complete: d.resolve };
    jobs.set(job.id, job); return job;
  },
  cancel(job) { job.cancelled = true; },
  view: (job) => ({ stage: job.stage, warnings: job.warnings, sheetUrl: "/screenshots/test.jpg" }),
} });
mock.module(new URL("../../server/montage.js", import.meta.url), { namedExports: {
  montages,
  async runMontage(m) {
    montageRefs = [...m.refs]; pendingMontage = deferred();
    await pendingMontage.promise;
    if (m.cancelled) { m.status = "cancelled"; throw new Error("Отменено"); }
    m.outName = "full-new"; m.url = "/renders/full-new.mp4"; m.progress = 100; m.status = "done";
    fs.writeFileSync(path.join(renders, "full-new.mp4"), "новая склейка");
  },
  cancelMontage(m) { m.cancelled = true; },
} });
const { writes, cancelWrite } = await import("../../server/writer.js");
const { loadBatch, saveBatch, BATCHES } = await import("../../server/batch-state.js");
const edit = await import("../../server/batch-edit.js");
const { default: router } = await import("../../server/routes/batch-edit.js");
const app = express(); app.use(express.json()); app.use(router);
app.post("/api/claude/write/:id/cancel", (req, res) => { cancelWrite(writes.get(req.params.id)); res.json({ ok: true }); });
const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); fs.rmSync(root, { recursive: true, force: true }); });
const tick = () => new Promise((r) => setImmediate(r));
const code = (s) => `import React from "react"; export const Scene = () => { return <div>${s}</div>; };`;
async function req(url, body) {
  const r = await fetch(base + url, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json(); return { status: r.status, data };
}
function fixture() {
  writes.clear(); jobs.clear(); montages.clear();
  for (const name of ["one.mp4", "two.mp4", "full-old.mp4"]) fs.writeFileSync(path.join(renders, name), name);
  fs.writeFileSync(path.join(voices, "original.mp3"), "озвучка"); fs.writeFileSync(path.join(voices, "original.json"), "{}");
  const b = { id: "wexample", created: "2026-11-04T00:00:00.000Z", status: "running", phase: "done", params: { theme: "paper", voiceMode: "file", voiceAudio: "original.mp3", voiceTiming: "original.json", title: "Ролик", music: "", quality: "720", format: "9:16" },
    parts: [{ index: 1, text: "Первый текст", sceneText: "Первый текст", heading: "ПЕРВАЯ ГЛАВА", seconds: 15, code: code("one"), video: "one.mp4", rounds: 1, left: 0 }, { index: 2, text: "Второй текст", sceneText: "Второй текст", heading: "ВТОРАЯ ГЛАВА", seconds: 20, code: code("two"), video: "two.mp4" }],
    final: { name: "full-old.mp4", url: "/renders/full-old.mp4" } };
  saveBatch(b); return b;
}
async function finish(t, status = "done") {
  const task = writes.get(t.id), job = task.job;
  Object.assign(job, { status, error: status === "error" ? "Ошибка кода" : null, videoUrl: "/renders/edited.mp4" });
  if (status === "done") fs.writeFileSync(path.join(renders, "edited.mp4"), "вариант");
  job.complete(); await tick(); return task;
}
async function renderPart() {
  const p = edit.editablePart("wexample", 1);
  const r = await req("/api/batch/wexample/parts/1/render", { code: code("edited"), revision: p.revision, text: "НЕ ИСПОЛЬЗОВАТЬ" });
  assert.equal(r.status, 200); return r.data;
}
test("готовый пакет виден после перезапуска; пути и индексы проверяются", async () => {
  fixture();
  const r = await req("/api/batches/editable"); assert.equal(r.status, 200); assert.equal(r.data[0].id, "wexample");
  const p = await req("/api/batch/wexample/parts/1"); assert.equal(p.data.text, "Первый текст"); assert.equal(p.data.params, undefined);
  assert.throws(() => edit.editablePart("../outside", 1), /Неверный номер/);
  assert.throws(() => edit.editablePart("wexample", "1.5"), /Часть не найдена/);
  writes.set("wexample", { status: "running" }); assert.equal(edit.editableBatches().length, 0);
});
test("сборка одной части сохраняет голос, текст, формат и заставку; принятие меняет только выбранную часть", async () => {
  const original = fixture();
  writes.set(original.id, { ...structuredClone(original), kind: "batch", status: "done" });
  const t = await renderPart(), task = writes.get(t.id);
  assert.equal(task.job.params.text, original.parts[0].sceneText);
  assert.equal(task.job.params.voiceMode, "file"); assert.equal(task.job.params.voiceAudio, "original.mp3");
  assert.equal(task.job.params.voiceTiming, "original.json"); assert.equal(task.job.params.format, "9:16");
  assert.equal(task.job.params.intro, 3.5); assert.equal(task.job.params.chapter, "01 / 02"); assert.equal(task.job.params.stockSeries, "wexample:0");
  assert.deepEqual(loadBatch(original.id), original);
  assert.equal((await req("/api/batch/wexample/parts/1/accept", { taskId: t.id })).status, 400);
  await finish(t);
  const preview = await req(`/api/batch-edit/${t.id}`); assert.equal(preview.data.preview.url, "/renders/edited.mp4");
  assert.deepEqual(loadBatch(original.id), original);
  assert.equal((await req("/api/batch/wexample/parts/2/accept", { taskId: t.id })).status, 400);
  const accepted = await req("/api/batch/wexample/parts/1/accept", { taskId: t.id }); assert.equal(accepted.status, 200);
  const saved = loadBatch(original.id);
  assert.equal(saved.parts[0].video, "edited.mp4"); assert.equal(saved.parts[0].history[0].video, "one.mp4");
  assert.deepEqual(saved.parts[1], original.parts[1]); assert.deepEqual(saved.final, original.final); assert.equal(saved.needsMontage, true);
  assert.equal(writes.get(original.id).parts[0].video, "edited.mp4");
  assert.equal((await req("/api/batch/wexample/parts/1/accept", { taskId: t.id })).status, 400);
});
test("устаревший вариант не затирает новые изменения; возврат версии сохраняется на диске", async () => {
  fixture(); const first = await renderPart(); await finish(first);
  const second = await renderPart(); await finish(second);
  edit.acceptPartEdit("wexample", 1, first.id);
  assert.throws(() => edit.acceptPartEdit("wexample", 1, second.id), /Пакет изменился/);
  assert.throws(() => edit.startPartEdit("wexample", 1, code("old"), writes.get(first.id).baseRevision), /Пакет изменился/);
  const p = edit.editablePart("wexample", 1);
  const restored = await req("/api/batch/wexample/parts/1/restore", { revision: p.revision }); assert.equal(restored.status, 200);
  assert.equal(loadBatch("wexample").parts[0].video, "one.mp4");
  assert.throws(() => edit.restorePart("wexample", 1, p.revision), /Пакет изменился/);
  edit.restorePart("wexample", 1, restored.data.revision);
  assert.equal(loadBatch("wexample").parts[0].video, "edited.mp4");
});
test("ошибка и отмена рендера оставляют исходные части и полное видео", async () => {
  const original = fixture(); const failed = await renderPart(); await finish(failed, "error");
  assert.equal(edit.editView(writes.get(failed.id)).status, "error"); assert.deepEqual(loadBatch(original.id), original);
  const stopped = await renderPart(); await req(`/api/claude/write/${stopped.id}/cancel`, {});
  assert.equal(writes.get(stopped.id).status, "running"); assert.equal(writes.get(stopped.id).job.cancelled, true);
  await finish(stopped); assert.equal(writes.get(stopped.id).status, "cancelled");
  assert.equal(writes.get(stopped.id).preview, undefined); assert.deepEqual(loadBatch(original.id), original);
});
test("повторная склейка использует принятые части, не перерендеривает их и сохраняет старое полное видео", async () => {
  const original = fixture(); const t = await renderPart(); await finish(t); edit.acceptPartEdit(original.id, 1, t.id);
  const r = await req("/api/batch/wexample/rejoin", {}); assert.equal(r.status, 200);
  assert.deepEqual(montageRefs, ["edited.mp4", "two.mp4"]); assert.equal(jobs.size, 1);
  assert.equal(loadBatch(original.id).final.name, "full-old.mp4"); pendingMontage.resolve(); await tick();
  assert.equal(writes.get(r.data.id).status, "done");
  const saved = loadBatch(original.id); assert.equal(saved.final.name, "full-new.mp4"); assert.equal(saved.needsMontage, false);
  assert.deepEqual(saved.finalHistory, [original.final]); assert.equal(fs.readFileSync(path.join(renders, "full-old.mp4"), "utf8"), "full-old.mp4");
});
test("отмена склейки ждёт исполнителя и не меняет финальный ролик", async () => {
  const original = fixture(); const t = edit.startBatchJoin(original.id); cancelWrite(t);
  assert.equal(t.status, "running"); pendingMontage.resolve(); await tick();
  assert.equal(t.status, "cancelled"); assert.deepEqual(loadBatch(original.id), original);
});
test("нет исходного голоса или таймингов — рендер не начинается; отсутствующую часть нельзя склеить", () => {
  fixture(); fs.rmSync(path.join(voices, "original.json"));
  assert.throws(() => edit.startPartEdit("wexample", 1, code("new"), edit.editablePart("wexample", 1).revision), /таймингов/);
  assert.equal(jobs.size, 0); assert.equal(writes.size, 0);
  fs.rmSync(path.join(renders, "two.mp4")); assert.throws(() => edit.startBatchJoin("wexample"), /Файл части не найден/);
});
test("сбой сохранения не повреждает прошлый JSON и не оставляет временный файл", () => {
  const original = fixture(), broken = structuredClone(original); broken.parts.push(broken);
  assert.throws(() => saveBatch(broken), /circular/i); assert.deepEqual(loadBatch(original.id), original);
  assert.deepEqual(fs.readdirSync(BATCHES), ["wexample.json", "wexample.json.bak"]);
});

test("редактор и список пакетов читают backup при потере основного файла; принятие восстанавливает основной", async () => {
  fixture(); const file = path.join(BATCHES, "wexample.json"); fs.rmSync(file);
  const list = await req("/api/batches/editable"); assert.equal(list.data.length, 1); assert.match(list.data[0].recovery, /резервная копия/);
  const detail = await req("/api/batch/wexample/parts/1"); assert.equal(detail.status, 200); assert.ok(detail.data.recovery);
  const t = await renderPart(); await finish(t); edit.acceptPartEdit("wexample", 1, t.id);
  assert.equal(loadBatch("wexample").parts[0].video, "edited.mp4"); assert.equal(loadBatch("wexample").recovery, undefined);
  assert.equal(fs.existsSync(file), true);
});

test("оба сохранения повреждены — API редактора возвращает понятную ошибку", async () => {
  fixture(); const file = path.join(BATCHES, "wexample.json"); fs.writeFileSync(file, "{}"); fs.writeFileSync(file + ".bak", "{}");
  const r = await req("/api/batch/wexample/edit"); assert.equal(r.status, 400); assert.match(r.data.message, /корректной резервной копии нет/);
});
