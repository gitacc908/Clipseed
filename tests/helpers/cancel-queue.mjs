import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cancel-queue-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let execute, drain = async () => {}, killed = 0;
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { MAX_RENDER_MIN: 0.001, ERROR_LOG: path.join(tmp, "error.log"), JOBS: tmp, RENDERS: tmp } });
mock.module(new URL("../../server/pipeline/index.js", import.meta.url), { namedExports: { execute: (job) => execute(job) } });
mock.module(new URL("../../server/proc.js", import.meta.url), { namedExports: { killAll: () => killed++, waitForRuns: (job) => drain(job) } });
const { enqueue, cancel, jobs } = await import("../../server/queue.js");
const tick = () => new Promise((r) => setImmediate(r));

test("отмена после начала ожидания не превращается в done", async () => {
  let finish; execute = () => new Promise((r) => finish = r);
  const job = enqueue({}); cancel(job); finish(); await job.finished;
  assert.equal(job.status, "cancelled"); assert.ok(killed);
});
test("сработавший таймер не превращается в done", async () => {
  execute = () => new Promise((r) => setTimeout(r, 100));
  const job = enqueue({}); await job.finished;
  assert.equal(job.status, "error"); assert.equal(job.timedOut, true); assert.match(job.error, /Превышено время рендера/);
});
test("следующая задача ждёт остановки процессов; отмена в очереди не запускает её", async () => {
  let finish, stop; const started = [];
  execute = (job) => { started.push(job.id); return started.length === 1 ? new Promise((r) => finish = r) : Promise.resolve(); };
  drain = () => new Promise((r) => stop = r);
  const a = enqueue({}), skipped = enqueue({}), b = enqueue({});
  cancel(skipped); cancel(a); finish(); await tick();
  assert.equal(a.status, "running"); assert.deepEqual(started, [a.id]);
  stop(); await a.finished; await b.finished;
  assert.deepEqual(started, [a.id, b.id]); assert.equal(skipped.status, "cancelled"); assert.ok(skipped.finishedAt);
  assert.equal(b.status, "done"); drain = async () => {}; jobs.clear();
});
