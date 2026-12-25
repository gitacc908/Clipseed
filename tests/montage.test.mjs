// Реальные маршруты и продолжение пакета; вместо ffmpeg/ffprobe — управляемые процессы.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import express from "express";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-montage-"));
process.env.STUDIO_RENDERS = path.join(tmp, "renders");
process.env.STUDIO_SHOTS = path.join(tmp, "shots");
const { montages, MONTAGE_UP, runMontage, cancelMontage } = await import("../server/montage.js");
const { default: montageRoutes } = await import("../server/routes/montage.js");
const { default: jobRoutes } = await import("../server/routes/jobs.js");
const { resumeBatch, stopBatch, listBatches, BATCHES } = await import("../server/batch.js");
// The fake MP4s here are not real video; the clean-up has its own test (tests/clean-video.test.mjs).
(await import("../server/render-output.js")).videoCleaner.clean = async () => {};
const { writes } = await import("../server/writer.js");

test("Склейка: статусы, busy и продолжение пакета после сбоя", { timeout: 15000 }, async (t) => {
  const pending = [], active = new Set(), owned = new Set(), ids = new Set();
  const refs = ["montage_test_a.mp4", "montage_test_b.mp4"];
  refs.forEach((f) => fs.writeFileSync(path.join(process.env.STUDIO_RENDERS, f), "исходная часть"));
  const spawn = mock.method(cp, "spawn", (cmd, args) => {
    const p = new EventEmitter(); p.stdout = new PassThrough(); p.stderr = new PassThrough();
    if (cmd === "ffprobe") queueMicrotask(() => {
      p.stdout.end(JSON.stringify({ streams: [{ codec_type: "video", width: 720, height: 1280, r_frame_rate: "30/1" }, { codec_type: "audio" }], format: { duration: args.at(-1).includes(".pending") ? "4" : "2" } }));
      p.emit("close", 0);
    });
    else if (cmd === "ffmpeg") {
      active.add(p); p.once("close", () => active.delete(p));
      pending.push({ p, args });
    }
    else throw new Error("Неожиданный процесс: " + cmd);
    return p;
  });
  syncBuiltinESMExports();
  const app = express(); app.use(express.json()); app.use("/renders", express.static(process.env.STUDIO_RENDERS, { dotfiles: "ignore" })); app.use(montageRoutes); app.use(jobRoutes);
  const server = app.listen(0, "127.0.0.1");
  const until = async (fn) => {
    for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 5)); }
    assert.fail("Операция не завершилась");
  };
  const next = async (id) => {
    await until(() => pending.length > 0); return pending.shift();
  };
  const finish = ({ p, args }, ok) => {
    if (ok) fs.writeFileSync(args.at(-1), "итог склейки");
    else p.stderr.emit("data", Buffer.from("Ошибка ffmpeg для теста\n"));
    p.emit("close", ok ? 0 : 1);
  };
  try {
    await new Promise((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
    const api = async (url, body) => {
      const r = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(3000) });
      assert.equal(r.status, 200, url); return r.json();
    };
    const busy = async (expected) => {
      const b = await api("/api/busy"); assert.equal(b.busy, expected); assert.equal(b.joins, expected ? 1 : 0);
    };
    for (const outcome of ["done", "error", "cancelled"]) await t.test("Ручная склейка: " + outcome, async () => {
      const { id } = await api("/api/montage", { refs }); ids.add(id);
      const proc = await next(id); await busy(true);
      if (outcome === "cancelled") { await api(`/api/montage/${id}/cancel`, {}); await busy(true); }
      finish(proc, outcome === "done"); await until(() => montages.get(id).status !== "running");
      const state = await api(`/api/montage/${id}`); assert.equal(state.status, outcome);
      if (outcome === "done") {
        assert.equal(state.progress, 100); assert.ok(state.url);
        await api(`/api/montage/${id}/cancel`, {}); assert.equal(montages.get(id).cancelled, undefined);
      } else { assert.equal(state.url, undefined); assert.ok(state.error); }
      assert.equal(fs.existsSync(path.dirname(proc.args.at(-1))), false);
      await busy(false); montages.delete(id);
    });
    await t.test("Параллельные склейки: разные ID и файлы, частичный результат не попадает в историю", async () => {
      const [a, b] = await Promise.all([api("/api/montage", { refs }), api("/api/montage", { refs })]);
      ids.add(a.id); ids.add(b.id); assert.notEqual(a.id, b.id);
      const [pa, pb] = [await next(a.id), await next(b.id)];
      const ma = montages.get(a.id), mb = montages.get(b.id);
      assert.notEqual(ma.outName, mb.outName); assert.notEqual(pa.args.at(-1), pb.args.at(-1));
      fs.writeFileSync(pa.args.at(-1), "недописанный MP4");
      assert.equal((await api("/api/history")).some((v) => [ma.outName, mb.outName].includes(v.name.replace(/\.mp4$/, ""))), false);
      const hidden = "/renders/" + path.relative(process.env.STUDIO_RENDERS, pa.args.at(-1)).split(path.sep).join("/");
      assert.equal((await fetch(`http://127.0.0.1:${server.address().port}${hidden}`)).status, 404);
      assert.equal((await api("/api/busy")).joins, 2);
      finish(pb, true); finish(pa, false);
      await until(() => ma.status !== "running" && mb.status !== "running");
      // Порядок процессов может отличаться от порядка HTTP-ответов; один успех, одна ошибка.
      assert.deepEqual([ma.status, mb.status].sort(), ["done", "error"]);
      for (const m of [ma, mb]) assert.equal(fs.existsSync(path.join(process.env.STUDIO_RENDERS, m.outName + ".mp4")), m.status === "done");
      const history = await api("/api/history");
      assert.equal(history.filter((v) => [ma.outName, mb.outName].includes(v.name.replace(/\.mp4$/, ""))).length, 1);
      montages.delete(a.id); montages.delete(b.id); await busy(false);
    });
    for (const outcome of ["error", "cancelled"]) await t.test("Пакет: " + outcome + " → продолжение", async () => {
      const id = `wmontagetest${Date.now().toString(36)}${outcome}`; ids.add(id); ids.add("b" + id);
      const stateFile = path.join(BATCHES, id + ".json"); owned.add(stateFile); owned.add(stateFile + ".bak");
      const parts = refs.map((video, i) => ({ index: i + 1, text: "абзац", sceneText: "абзац", code: "уже написано", seconds: 2, video }));
      fs.mkdirSync(BATCHES, { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ id, created: new Date().toISOString(), params: { theme: "paper" }, parts, script: "абзац", phase: "montage", log: [] }));
      const task = resumeBatch(id), proc = await next("b" + id); await busy(true);
      if (outcome === "cancelled") { stopBatch(task); await busy(true); }
      finish(proc, false); await until(() => task.status !== "running");
      assert.equal(task.status, outcome); assert.equal(montages.get("b" + id).status, outcome);
      if (outcome === "error") assert.match(montages.get("b" + id).error, /Ошибка ffmpeg для теста/);
      await busy(false);
      assert.ok(listBatches().some((b) => b.id === id && b.built === 2));
      const saved = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      assert.deepEqual(saved.parts.map((p) => p.video), refs); assert.ok(saved.error);
      if (outcome === "error") {
        assert.match(saved.error, /Ошибка ffmpeg для теста/);
        assert.match(task.error, /Ошибка ffmpeg для теста/);
      }
      const resumed = resumeBatch(id), retry = await next("b" + id); await busy(true);
      finish(retry, true); await until(() => resumed.status !== "running");
      assert.equal(resumed.status, "done"); assert.equal(montages.get("b" + id).status, "done");
      assert.ok(resumed.final.url); assert.ok(!listBatches().some((b) => b.id === id)); await busy(false);
      refs.forEach((f) => assert.equal(fs.readFileSync(path.join(process.env.STUDIO_RENDERS, f), "utf8"), "исходная часть"));
      writes.delete(id); montages.delete("b" + id);
    });
    await t.test("Отмена до запуска и ошибка до ffmpeg", async () => {
      const cancelled = { cancelled: true, refs };
      await assert.rejects(runMontage(cancelled), /Отменено/); assert.equal(cancelled.status, "cancelled");
      const probing = { refs };
      const stopped = runMontage(probing); cancelMontage(probing);
      await assert.rejects(stopped, /Отменено/); assert.equal(probing.status, "cancelled");
      const broken = { refs: [] };
      await assert.rejects(runMontage(broken)); assert.equal(broken.status, "error"); assert.equal(pending.length, 0);
    });
  } finally {
    // Даже при упавшем assertion завершаем подставные процессы и таймеры пакетов.
    for (const p of active) p.emit("close", 1);
    await until(() => [...ids].every((id) => writes.get(id)?.status !== "running"));
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    spawn.mock.restore(); syncBuiltinESMExports();
    for (const id of ids) { writes.delete(id); montages.delete(id); }
    for (const file of owned) fs.rmSync(file, { force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
