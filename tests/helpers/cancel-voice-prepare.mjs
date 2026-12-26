import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import * as config from "../../server/config.js";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-prepare-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...config, VOICE_UPLOADS: dir } });
let synth, calls = 0;
const realVoiceApi = await import("../../server/voiceapi.js");
mock.module(new URL("../../server/voiceapi.js", import.meta.url), { namedExports: { ...realVoiceApi, voiceApi: () => ({ name: "тест", v1: "test", need() {}, file: (...args) => { calls++; return synth(...args); } }) } });
const { prepareScriptVoice, voiceStatus } = await import("../../server/ttsscript.js");
const { busyState } = await import("../../server/update.js");
const { writes, newTask, cancelWrite } = await import("../../server/writer.js");
const { default: routes } = await import("../../server/routes/claude.js");
const { default: jobRoutes } = await import("../../server/routes/jobs.js");
const tick = () => new Promise((r) => setImmediate(r));
const script = "Это пробный абзац.";
const params = { theme: "gymmotion", voiceMode: "eleven", elevenVoice: "test", voiceRequestId: "own-request" };
fs.writeFileSync(path.join(dir, "test.json"), JSON.stringify({ words: script.split(" ").map((word, i) => ({ word, start: i, end: i + 0.5 })) }));

test("подготовка зарегистрирована до синтеза, повторный запуск не тратит символы", async () => {
  let finish;
  synth = () => { assert.equal(busyState().busy, true); return new Promise((r) => finish = r); };
  const done = prepareScriptVoice(params, script, (p) => {
    assert.equal(p.voiceMode, "file");
    const { task } = newTask("batch", () => ""); // тот же синхронный переход к исполнению пакета
    assert.equal(busyState().busy, true); task.status = "done"; return { kind: "batch", id: task.id };
  });
  assert.equal(voiceStatus.requestId, "own-request"); assert.equal(writes.get(voiceStatus.id).kind, "voice");
  const before = calls;
  await assert.rejects(prepareScriptVoice(params, script, () => {}), /уже выполняет/);
  assert.equal(calls, before);
  finish({ audio: "test.mp3", timing: "test.json" }); assert.equal((await done).id, writes.get(voiceStatus.id).batchId);
  assert.equal(busyState().busy, false); writes.clear();
});

test("подготовка: отмена и таймаут не переходят к пакету; ошибка освобождает busy", async () => {
  for (const reason of ["cancelled", "timedOut", "service"]) {
    let fail; let proceeded = false;
    synth = (_text, _voice, _log, _cancel, { signal }) => new Promise((_, reject) => {
      fail = reject; signal.addEventListener("abort", () => reject(new Error("Отменено")), { once: true });
    });
    const done = prepareScriptVoice(params, script, () => { proceeded = true; });
    const task = writes.get(voiceStatus.id), rejected = assert.rejects(done, /Отменено|Превышено время|ошибка сервиса/);
    if (reason === "cancelled") cancelWrite(task);
    else if (reason === "timedOut") { task.timedOut = true; task.cancelJob(); }
    else fail(new Error("ошибка сервиса"));
    await rejected; assert.equal(proceeded, false); assert.equal(busyState().busy, false);
    assert.equal(task.status, reason === "cancelled" ? "cancelled" : "error"); writes.clear();
  }
});

test("HTTP: ID подготовки виден окну, остановка через API освобождает сервер; следующий запрос работает", async () => {
  const app = express(); app.use(express.json()); app.use(routes); app.use(jobRoutes);
  const server = app.listen(0, "127.0.0.1");
  let active;
  const realFetch = globalThis.fetch;
  const guard = mock.method(globalThis, "fetch", (url, ...args) => {
    assert.ok(String(url).startsWith("http://127.0.0.1:"), "тест не должен обращаться к внешним сервисам");
    return realFetch(url, ...args);
  });
  try {
    await new Promise((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const api = (url, body) => fetch(base + url, { ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(5000) });
    synth = (_t, _v, _l, _c, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("Отменено")), { once: true }));
    active = api("/api/batch/split", { ...params, script });
    for (let i = 0; i < 100 && !busyState().busy; i++) await new Promise((r) => setTimeout(r, 5));
    assert.equal((await (await api("/api/busy")).json()).busy, true);
    const status = await (await api("/api/batch/voice-status")).json();
    assert.equal(status.requestId, "own-request"); assert.equal(status.status, "running");
    assert.equal((await (await api("/api/batch/voice-status?requestId=own-request")).json()).id, status.id);
    assert.deepEqual(await (await api("/api/batch/voice-status?requestId=someone-else")).json(), { line: "" });
    await api(`/api/claude/write/${status.id}/cancel`, {});
    const stopped = await active; assert.equal(stopped.status, 400); assert.match((await stopped.json()).message, /Отменено/);
    assert.equal((await (await api("/api/busy")).json()).busy, false);
    synth = async () => ({ audio: "test.mp3", timing: "test.json" });
    const next = await api("/api/batch/split", { ...params, script });
    assert.equal(next.status, 200); assert.equal((await next.json()).parts.length, 1);
    assert.equal(busyState().busy, false);
  } finally {
    for (const task of writes.values()) if (task.status === "running") cancelWrite(task);
    await active?.catch(() => {}); await tick();
    server.closeAllConnections(); await new Promise((r) => server.close(r)); guard.mock.restore(); writes.clear();
  }
});
