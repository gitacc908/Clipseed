// Создание артефактов и HTTP-раздача настоящие; вместо ffmpeg — управляемый вывод файлов.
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

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-shots-"));
process.env.STUDIO_SHOTS = path.join(tmp, "shots");
process.env.STUDIO_RENDERS = path.join(tmp, "renders");
const { SHOTS } = await import("../server/config.js");
const { checksStage } = await import("../server/pipeline/checks.js");
const { jobShots, screenshotPath } = await import("../server/screenshots.js");
const { view } = await import("../server/queue.js");

test("Снимки: новая сборка, запасной лист и параллельные проверки сохраняют предыдущие файлы", { timeout: 15000 }, async (t) => {
  let failNormalJob = "", spawned = 0;
  const mocked = mock.method(cp, "spawn", (cmd, args) => {
    assert.equal(cmd, "ffmpeg"); spawned++;
    const child = new EventEmitter(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    queueMicrotask(() => {
      const out = args.at(-1), id = path.relative(SHOTS, out).split(path.sep)[1];
      if (id === failNormalJob && args.includes("-start_number")) {
        child.stderr.write("ошибка контактного листа\n"); child.emit("close", 1); return;
      }
      const write = (f) => fs.writeFileSync(f, `${id}:${path.basename(f)}`);
      if (out.includes("%03d")) {
        const count = Number(args[args.indexOf("-frames:v") + 1]);
        for (let i = 1; i <= count; i++) write(out.replace("%03d", String(i).padStart(3, "0")));
      } else write(out);
      child.emit("close", 0);
    }); return child;
  });
  syncBuiltinESMExports();
  const make = (id) => ({ id, params: {}, status: "running", log: [], warnings: [], screenshots: [], sheets: [], shotStarts: new Set([0, 1]), outName: "test_" + id, progress: 0 });
  const check = async (job) => {
    await checksStage({ job, P: { code: false, theme: "paper", fps: 30 }, voiceDur: 3, intro: 0, duration: 4, width: 720, height: 1280, out: "test.mp4", totalFrames: 120, delayMs: 0 });
    job.status = "done"; return job;
  };
  const legacy = path.join(SHOTS, "frame_001.jpg"), stock = path.join(SHOTS, "stock-check", "sheet.jpg");
  fs.mkdirSync(path.dirname(stock), { recursive: true }); fs.writeFileSync(legacy, "старый кадр"); fs.writeFileSync(stock, "проверка стоков");
  let server;
  try {
    const a = await check(make("A"));
    const urls = [...a.screenshots, ...a.sheets];
    const snapshot = urls.map((u) => [u, fs.readFileSync(screenshotPath(u), "utf8")]);
    assert.ok(urls.every((u) => u.startsWith("/screenshots/jobs/A/")));
    failNormalJob = "B";
    const b = await check(make("B"));
    assert.match(b.log.join("\n"), /равномерный/); assert.equal(b.sheets.length, 1);
    assert.ok(b.sheets[0].startsWith("/screenshots/jobs/B/"));
    for (const [url, bytes] of snapshot) assert.equal(fs.readFileSync(screenshotPath(url), "utf8"), bytes);
    assert.equal(fs.readFileSync(legacy, "utf8"), "старый кадр"); assert.equal(fs.readFileSync(stock, "utf8"), "проверка стоков");

    const [c, d] = await Promise.all([check(make("C")), check(make("D"))]);
    for (const j of [a, b, c, d]) {
      assert.ok(view(j).screenshots.every((u) => u.includes(`/jobs/${j.id}/`)));
      assert.deepEqual(view(j).sheets, j.sheets);
      assert.ok(fs.readdirSync(jobShots(j).dir).every((f) => !f.startsWith(".sc-")));
      for (const url of [...j.screenshots, ...j.sheets]) assert.ok(fs.readFileSync(screenshotPath(url), "utf8").startsWith(j.id + ":"));
    }
    const cancelled = { ...make("cancelled"), cancelled: true }, before = spawned;
    await assert.rejects(check(cancelled), /Отменено/); assert.equal(spawned, before);
    for (const [url, bytes] of snapshot) assert.equal(fs.readFileSync(screenshotPath(url), "utf8"), bytes);

    await t.test("HTTP: старые и новые ссылки доступны после следующих сборок", async () => {
      const app = express(); app.use("/screenshots", express.static(SHOTS)); // как в server.js
      server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
      for (const [url, bytes] of [...snapshot, ["/screenshots/frame_001.jpg", "старый кадр"], ["/screenshots/stock-check/sheet.jpg", "проверка стоков"]]) {
        const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { signal: AbortSignal.timeout(3000) });
        assert.equal(response.status, 200, url); assert.equal(await response.text(), bytes);
      }
    });
    await t.test("Пути моделей: подпапки, прежние адреса и защита от выхода из screenshots", () => {
      assert.equal(screenshotPath(a.sheetUrl + "?t=1"), path.join(jobShots(a).dir, "sheet_A.jpg"));
      assert.equal(screenshotPath("/screenshots/frame_001.jpg"), legacy);
      for (const bad of ["/screenshots/../private.jpg", "/screenshots/%2e%2e/private.jpg", "/screenshots/%5c..%5cprivate.jpg", "/screenshots/%00.jpg", "/screenshots/%GG.jpg", "/private/sheet.jpg"])
        assert.equal(screenshotPath(bad), null, bad);
      assert.throws(() => jobShots({ id: "../stock-check" }), /Некорректный/);
    });
  } finally {
    if (server) { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
    mocked.mock.restore(); syncBuiltinESMExports(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
