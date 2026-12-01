// Настоящие queue/pipeline/frames/montage и HTTP; процессы, TTS, сборщик и проверки подставные.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import express from "express";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-metrics-integration-"));
process.env.STUDIO_METRICS = path.join(root, "metrics");
fs.writeFileSync(path.join(root, "package.json"), '{"version":"1.0.0"}');
const base = await import("../../server/config.js");
const baseProc = await import("../../server/proc.js");
const renders = path.join(root, "renders"), dirs = path.join(root, "jobs"); fs.mkdirSync(renders); fs.mkdirSync(dirs);
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, ROOT: root, RENDERS: renders, JOBS: dirs, ERROR_LOG: path.join(root, "error.log"), RENDERER: "pult", MAX_RENDER_MIN: 0.002, RENDER_PARTS: 2 } });
let mode = "done", gate;
mock.module(new URL("../../server/proc.js", import.meta.url), { namedExports: {
  ...baseProc,
  run: async (_job, cmd, args, onLine) => {
    if (mode === "frames-error") throw new Error("Ошибка кадров");
    if (cmd === process.execPath) { fs.writeFileSync(args[2], "frames"); onLine?.(`Рендер ${+args[4] - +args[3] + 1}/${+args[4] - +args[3] + 1}`); }
    else { assert.equal(cmd, "ffmpeg"); fs.writeFileSync(args.at(-1), "joined"); }
    await new Promise((r) => setImmediate(r));
  }, killAll() {}, waitForRuns: async () => {},
} });
mock.module(new URL("../../server/pult/build.js", import.meta.url), { namedExports: { buildPage: async () => {} } });
mock.module(new URL("../../server/pult/chrome.js", import.meta.url), { namedExports: { ensureChrome: async () => "fixture-chrome" } });
mock.module(new URL("../../server/render-output.js", import.meta.url), { namedExports: {
  reserveRender() { const dir = path.join(root, crypto.randomUUID()); fs.mkdirSync(dir); return { dir, file: path.join(dir, "video.mp4"), name: "fixture" }; },
  publishRender: async () => "/renders/fixture.mp4", stageRenderText() {}, discardRender(output) { if (output) fs.rmSync(output.dir, { recursive: true, force: true }); },
  probeRender: async () => ({ width: 720, height: 1280, fps: 30, audio: true, duration: 2 }),
} });
mock.module(new URL("../../server/workspace.js", import.meta.url), { namedExports: {
  createWorkspace(id) { const dir = path.join(dirs, id); fs.mkdirSync(dir); return dir; }, syncStudioPreview() {}, remotionConfig() {}, mediaPath() {},
} });
mock.module(new URL("../../server/pipeline/voice.js", import.meta.url), { namedExports: { voiceStage: async (ctx) => {
  if (mode === "gate") await new Promise((r) => gate = r);
  if (mode === "timeout") await new Promise((r) => setTimeout(r, 160));
  if (mode === "cancel") ctx.job.cancelled = true;
} } });
mock.module(new URL("../../server/pipeline/props.js", import.meta.url), { namedExports: { propsStage: async (ctx) => {
  Object.assign(ctx, { sceneFile: path.join(ctx.dir, "Scene.tsx"), publicDir: ctx.dir, duration: 3, width: 720, height: 1280, propsPath: path.join(ctx.dir, "props.json") });
  fs.writeFileSync(ctx.propsPath, "{}"); ctx.job.duration = 3;
} } });
mock.module(new URL("../../server/pipeline/audio.js", import.meta.url), { namedExports: { audioStage: async () => {} } });
mock.module(new URL("../../server/pipeline/checks.js", import.meta.url), { namedExports: { checksStage: async (ctx) => { ctx.renderMeta = {}; } } });
const { enqueue, cancel, view } = await import("../../server/queue.js");
const { runMontage } = await import("../../server/montage.js");
const { metrics } = await import("../../server/metrics.js");
const { default: routes } = await import("../../server/routes/metrics.js");
const app = express(); app.use(routes); const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); fs.rmSync(root, { recursive: true, force: true }); });
const params = { theme: "paper", fps: 30, format: "vertical", quality: "720p" };

test("успех сохраняет отдельные сборку/кадры и доступен через API после завершения", async () => {
  const j = enqueue(params); await j.finished; assert.equal(j.status, "done");
  const m = view(j).metrics;
  assert.deepEqual(m.stages.filter((s) => !s.parent).map((s) => s.key), ["voice", "props", "visual", "audio", "checks", "publish"]);
  assert.deepEqual(m.stages.filter((s) => s.parent === "visual").map((s) => s.key), ["browser", "build", "frames"]);
  assert.equal(m.context.frames, 90); assert.equal(m.context.renderer, "pult"); assert.equal(m.context.output, "fixture");
  const response = await fetch(url + m.reportUrl); assert.equal(response.status, 200); assert.match(response.headers.get("content-disposition"), /attachment/);
  assert.equal((await response.json()).status, "done"); assert.equal((await (await fetch(url + "/api/metrics?limit=1")).json()).records.length, 1);
  assert.equal((await fetch(url + "/api/metrics/..%5cprivate.json")).status, 404);
});
test("ошибка кадров останавливает следующие стадии и сохраняет ошибку этапа", async () => {
  mode = "frames-error"; const j = enqueue(params); await j.finished; assert.equal(j.status, "error");
  const m = metrics.view(j); assert.equal(m.status, "error"); assert.equal(m.stages.find((s) => s.key === "frames").status, "error");
  assert.equal(m.stages.some((s) => s.key === "audio"), false); mode = "done";
});
test("отмена до следующего этапа и таймаут записываются разными исходами", async () => {
  for (const name of ["cancel", "timeout"]) {
    mode = name; const j = enqueue(params); await j.finished; const m = metrics.view(j);
    assert.equal(m.status, name === "cancel" ? "cancelled" : "timed_out"); assert.equal(m.stages.length, 1);
  }
  mode = "done";
});
test("отмена в очереди не запускает работу и имеет отдельный отчёт", async () => {
  mode = "gate"; const first = enqueue(params), skipped = enqueue(params); cancel(skipped); await skipped.finished;
  assert.equal(metrics.view(skipped).status, "cancelled"); assert.equal(metrics.view(skipped).activeMs, 0); assert.equal(metrics.view(skipped).stages.length, 0);
  assert.equal((await metrics.read(metrics.view(skipped).file)).status, "cancelled");
  mode = "done"; gate(); await first.finished;
});
test("склейка сохраняет стадии и отдельный запуск при повторе того же объекта", async () => {
  fs.writeFileSync(path.join(renders, "a.mp4"), "a"); fs.writeFileSync(path.join(renders, "b.mp4"), "b");
  const m = { id: "montage", refs: ["a.mp4", "b.mp4"], trim: true };
  await runMontage(m); const a = metrics.view(m); assert.equal(a.status, "done"); assert.deepEqual(a.stages.map((s) => s.key), ["probe", "montage", "publish"]);
  await runMontage(m); const b = metrics.view(m); assert.notEqual(a.id, b.id); assert.equal((await metrics.read(a.file)).status, "done"); assert.equal((await metrics.read(b.file)).status, "done");
});
