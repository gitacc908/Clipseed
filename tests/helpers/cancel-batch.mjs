import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cancel-batch-"));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const writes = new Map(), jobs = new Map(), montages = new Map();
let write, render, cancelled = 0, seq = 0;
const tick = () => new Promise((r) => setImmediate(r));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ROOT: root, RENDERS: root, VOICE_UPLOADS: root } });
mock.module(new URL("../../server/util.js", import.meta.url), { namedExports: { stripComments: (s) => s, sleep: tick } });
mock.module(new URL("../../server/bilingual.js", import.meta.url), { namedExports: { stripMarks: (s) => s } });
mock.module(new URL("../../server/claude.js", import.meta.url), { namedExports: { askClaude() {}, parseAnswer() {}, killTree() {}, spent: { usd: 0 } } });
mock.module(new URL("../../server/lint.js", import.meta.url), { namedExports: { mergeShots: () => null } });
mock.module(new URL("../../server/lint/tactical.js", import.meta.url), { namedExports: { tacticalLook() {} } });
mock.module(new URL("../../server/montage.js", import.meta.url), { namedExports: { montages, cancelMontage() {}, runMontage: () => { throw new Error("Неожиданная склейка"); } } });
mock.module(new URL("../../server/queue.js", import.meta.url), { namedExports: { jobs, cancel: (j) => { j.cancelled = true; cancelled++; } } });
mock.module(new URL("../../server/writer.js", import.meta.url), { namedExports: {
  writes, newTask: (kind, check) => { check(); const task = { id: "wtemp" + ++seq, status: "running" }; writes.set(task.id, task); return { task }; },
  runTask: (task, body) => { task.finished = body().then(() => task.status = "done", (e) => { task.status = task.cancelled ? "cancelled" : "error"; task.error = e.message; }); return task; },
  writePrompt: () => "", storyboardOf: () => "", doneStage: () => "готово",
  writeScene: (...args) => write(...args), polish: (...args) => render(...args),
} });
const { startBatch, resumeBatch, stopBatch, listBatches, deleteBatch, BATCHES } = await import("../../server/batch.js");
const { saveBatch, loadBatch } = await import("../../server/batch-state.js");
fs.mkdirSync(BATCHES, { recursive: true });
function start() {
  writes.clear(); jobs.clear(); cancelled = 0;
  const id = "wcase" + ++seq;
  const parts = [{ index: 1, text: "first", sceneText: "first", code: "ready" }, { index: 2, text: "second" }];
  const file = path.join(BATCHES, id + ".json");
  fs.writeFileSync(file, JSON.stringify({ id, params: { theme: "gymmotion" }, parts, script: "script", log: [] }));
  return { task: resumeBatch(id), file };
}
test("ошибка написания отменяет рендер, ждёт его и не записывает поздний результат", async () => {
  const w = deferred(), r = deferred(); write = () => w.promise;
  render = (task) => { task.jobId = "j"; jobs.set("j", {}); return r.promise; };
  const { task, file } = start(); await tick(); w.reject(new Error("ошибка написания")); await tick();
  assert.ok(cancelled); assert.equal(task.status, "running");
  r.resolve({ job: { status: "done", videoUrl: "/renders/late.mp4" }, code: "late" }); await task.finished;
  assert.equal(task.status, "error"); assert.equal(task.cancelled, undefined);
  assert.match(task.error, /ошибка написания/); assert.equal(task.parts[0].video, undefined);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).parts[0].video, undefined);
});
test("ошибка рендера ждёт пишущую ветку и не сохраняет её поздний код", async () => {
  const w = deferred(), r = deferred(); write = () => w.promise; render = () => r.promise;
  const { task } = start(); await tick(); r.reject(new Error("ошибка рендера")); await tick();
  assert.equal(task.status, "running"); w.resolve({ text: "late", code: "late", model: "fake" }); await task.finished;
  assert.equal(task.status, "error"); assert.match(task.error, /ошибка рендера/);
  assert.equal(task.parts[1].code, undefined);
});
test("ручная остановка ждёт обе ветки и не начинает следующую часть", async () => {
  const w = deferred(), r = deferred(); write = () => w.promise;
  let renders = 0; render = (task) => { renders++; task.jobId = "j"; jobs.set("j", {}); return r.promise; };
  const { task } = start(); await tick(); stopBatch(task); assert.ok(cancelled);
  w.resolve({ text: "late", code: "late", model: "fake" }); await tick(); assert.equal(task.status, "running");
  r.resolve({ job: { status: "done", videoUrl: "/renders/late.mp4" } }); await task.finished;
  assert.equal(task.status, "cancelled"); assert.equal(renders, 1);
  assert.equal(task.parts[0].video, undefined); assert.equal(task.parts[1].code, undefined);
});

test("продолжение из резервной копии не пересоздаёт готовые части; скрытый пакет не возвращается", async () => {
  writes.clear();
  const id = "wrecover", file = path.join(BATCHES, id + ".json");
  const b = { id, params: { theme: "gymmotion" }, parts: [{ index: 1, text: "готовый текст", code: "готовый код", video: "ready.mp4" }], phase: "render", log: [] };
  fs.writeFileSync(path.join(root, "ready.mp4"), "тестовый ролик");
  saveBatch(b); fs.writeFileSync(file, "{обрыв");
  write = render = () => { throw new Error("Готовая часть не должна пересоздаваться"); };
  assert.ok(listBatches().find((b) => b.id === id)?.recovery);
  const task = resumeBatch(id); await task.finished;
  assert.equal(task.status, "done", task.error); assert.match(task.recovery, /резервная копия/);
  assert.equal(loadBatch(id).final.name, "ready.mp4");
  assert.ok(fs.readdirSync(BATCHES).some((f) => f.startsWith(id + ".json.damaged-")));
  deleteBatch(id); assert.equal(listBatches().some((b) => b.id === id), false);
  assert.equal(fs.existsSync(file), true); assert.equal(fs.existsSync(file + ".bak"), true);
  assert.throws(() => resumeBatch(id), /убран из списка/);
});

test("непригодное состояние остаётся в списке с ошибкой, продолжение не запускается", () => {
  writes.clear(); const id = "wbroken", file = path.join(BATCHES, id + ".json");
  fs.writeFileSync(file, "{}"); fs.writeFileSync(file + ".bak", "{}");
  const row = listBatches().find((b) => b.id === id);
  assert.equal(row.broken, true); assert.match(row.error, /повреждено/);
  assert.throws(() => resumeBatch(id), /корректной резервной копии нет/);
  assert.equal(writes.size, 0);
});

test("продолжение части с заголовком передаёт длительность заставки в задание", async () => {
  writes.clear();
  const id = "wheading";
  saveBatch({ id, params: { theme: "gymmotion" }, parts: [{ index: 1, text: "слова", heading: "ГЛАВА" }], log: [] });
  write = async (p) => { assert.match(p.extra, /3\.5 с/); return { text: "слова", code: "готовый код" }; };
  render = async () => ({ job: { status: "done", videoUrl: "/renders/chapter.mp4" }, code: "готовый код", rounds: 0, left: 0 });
  const task = resumeBatch(id); await task.finished;
  assert.equal(task.status, "done", task.error); assert.equal(task.final.name, "chapter.mp4");
});

test("ошибка первого сохранения не оставляет вечную занятую задачу", () => {
  writes.clear();
  fs.writeFileSync(path.join(root, "timing.json"), JSON.stringify({ words: [{ w: "слова", start: 0, end: 1 }] }));
  const hook = mock.method(fs, "renameSync", () => { throw Object.assign(new Error("Сбой диска"), { code: "EIO" }); });
  try {
    assert.throws(() => startBatch({ theme: "gymmotion", voiceMode: "file", voiceAudio: "test.mp3", voiceTiming: "timing.json" }, "слова"), /Сбой диска/);
    assert.equal(writes.size, 0);
  } finally { hook.mock.restore(); }
});
