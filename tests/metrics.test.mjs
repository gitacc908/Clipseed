import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRecorder } from "../server/metrics.js";
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "studio-metrics-"));
after(() => fs.rm(tmp, { recursive: true, force: true }));
function clock() {
  let time = 0, wall = 1700000000000; const saved = [];
  const r = createRecorder({ now: () => time, wall: () => wall, write: async (file, record) => saved.push(structuredClone(record)) });
  return { r, saved, advance(ms) { time += ms; }, wall(ms) { wall += ms; } };
}
test("Замеры: очередь отделена от исполнения, монотонное время не зависит от перевода часов", async () => {
  const c = clock(), j = { id: "test", status: "running" }; c.r.begin(j, "render", { theme: "paper", text: "SECRET", code: "SECRET", apiKey: "SECRET" });
  c.advance(400); c.r.start(j); c.wall(-1000000);
  assert.equal(await c.r.measure(j, "voice", () => { c.advance(200); return "voice"; }), "voice");
  c.advance(400); j.status = "done"; await c.r.finish(j);
  const report = c.r.view(j); assert.equal(report.queueMs, 400); assert.equal(report.activeMs, 600); assert.equal(report.totalMs, 1000); assert.equal(report.stages[0].durationMs, 200);
  assert.equal(report.status, "done"); assert.equal(JSON.stringify(report).includes("SECRET"), false); assert.equal(c.saved.at(-1).status, "done");
});
test("Замеры: параллельные этапы перекрываются и не увеличивают общее время", async () => {
  const c = clock(), j = {}; c.r.begin(j, "render"); c.r.start(j);
  let finishFrames, finishTypes;
  const a = c.r.measure(j, "frames", () => new Promise((r) => finishFrames = r), { parent: "visual" });
  c.advance(10); const b = c.r.measure(j, "typecheck", () => new Promise((r) => finishTypes = r), { parallel: true });
  c.advance(90); finishFrames(); await a; c.advance(50); finishTypes(); await b; await c.r.finish(j);
  const report = c.r.view(j); assert.equal(report.activeMs, 150); assert.deepEqual(report.stages.map((s) => s.durationMs), [100, 140]); assert.equal(report.stages[1].parallel, true);
});
test("Замеры: ошибка/отмена/таймаут сохраняют исходное исключение и точный статус", async () => {
  for (const reason of ["error", "cancelled", "timedOut"]) {
    const c = clock(), j = {}; c.r.begin(j, "render"); c.r.start(j); const error = new Error("исходная ошибка");
    await assert.rejects(c.r.measure(j, "voice", () => { c.advance(10); if (reason !== "error") j[reason] = true; throw error; }), (e) => e === error);
    j.status = "error"; await c.r.finish(j); assert.equal(c.r.view(j).status, { error: "error", cancelled: "cancelled", timedOut: "timed_out" }[reason]);
    assert.equal(c.r.view(j).stages[0].status, c.r.view(j).status);
  }
});
test("Замеры: отменённая очередь не получает время рендера; поздний фон не меняет итог", async () => {
  const c = clock(), j = { cancelled: true }; c.r.begin(j, "render"); c.advance(250); await c.r.finish(j);
  assert.equal(c.r.view(j).activeMs, 0); assert.equal(c.r.view(j).queueMs, 250); assert.equal(c.r.view(j).stages.length, 0);
  const k = {}; c.r.begin(k, "render"); c.r.start(k); let release;
  const wait = c.r.measure(k, "typecheck", () => new Promise((r) => release = r), { parallel: true });
  c.advance(10); k.cancelled = true; await c.r.finish(k); const before = c.r.view(k); c.advance(100); release(); await wait;
  assert.deepEqual(c.r.view(k), before);
});
test("Замеры: отказ диска не ломает результат, запуски и счётчики изолированы", async () => {
  const r = createRecorder({ write: async () => { throw Object.assign(new Error("disk"), { code: "ENOSPC" }); } });
  const j = { status: "done" }; r.begin(j, "render"); r.start(j); assert.equal(await r.measure(j, "audio", () => 42), 42); await r.finish(j);
  assert.equal(r.view(j).status, "done"); assert.equal(r.view(j).persistence, "error");
  const c = clock(), a = {}, b = {}; c.r.begin(a, "render"); c.r.begin(b, "montage"); c.r.count(a, "ttsHit", 3); c.r.count(a, "ttsMiss", 1);
  assert.deepEqual(c.r.view(b).counters, {}); assert.deepEqual(c.r.view(a).counters, { ttsHit: 3, ttsMiss: 1 });
  await c.r.finish(a); const id = c.r.view(a).id; c.r.begin(a, "render"); assert.notEqual(c.r.view(a).id, id); assert.deepEqual(c.r.view(a).counters, {});
});
test("Замеры: зависшее сохранение не держит завершённую сборку", async () => {
  const r = createRecorder({ write: () => new Promise(() => {}), flushTimeout: 10 }), j = { status: "done" };
  r.begin(j, "render"); r.start(j); await r.finish(j);
  assert.equal(r.view(j).status, "done"); assert.equal(r.view(j).persistence, "pending");
});
test("Замеры: после перезапуска отчёты читаются, прерванный процесс не становится успешным", async () => {
  const dir = path.join(tmp, "записи с пробелами"), r = createRecorder({ directory: dir }), j = { id: "saved", status: "done" };
  r.begin(j, "render"); r.start(j); await r.measure(j, "voice", () => 1); await r.finish(j);
  const next = createRecorder({ directory: dir }); assert.equal((await next.read(r.view(j).file)).status, "done");
  const partial = { ...(await next.read(r.view(j).file)), status: "running", finishedAt: null, session: "previous-process", stages: [{ key: "frames", status: "running", durationMs: 25 }] };
  await fs.writeFile(path.join(dir, partial.file), JSON.stringify(partial));
  const recovered = await next.read(partial.file); assert.equal(recovered.status, "interrupted"); assert.equal(recovered.partial, true); assert.equal(recovered.stages[0].status, "interrupted");
  await fs.writeFile(path.join(dir, "1700000000000-00000000-0000-0000-0000-000000000000.json"), "{");
  await fs.writeFile(path.join(dir, ".partial.tmp"), "ignored");
  const list = await next.list(10000); assert.equal(list.records.length, 1); assert.equal(list.invalid, 1);
  await assert.rejects(next.read("../outside.json"), { code: "ENOENT" });
});
test("Замеры: pipeline, оба режима исхода, очередь, HTTP и повтор склейки", { timeout: 20000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", fileURLToPath(new URL("./helpers/metrics-integration.mjs", import.meta.url))], { encoding: "utf8", env, windowsHide: true, timeout: 15000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || "")); assert.match(r.stdout, /tests 5\b/);
});
