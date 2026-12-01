// Проверка готового видео (scripts/frame_check.py): «застывшие куски» — движение в кадре, наезд камеры не в счёт.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { timesFromCuts } from "../server/pipeline/checks.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PYTHON = process.env.PYTHON || "python";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fc-"));

// белый лист 640×360 и чёрный квадрат (overlay с выражением по времени t)
function video(name, x, post = "", dur = 8) {
  const out = path.join(tmp, name);
  const graph = `color=c=white:s=640x360:r=30:d=${dur}[bg];color=c=black:s=90x90:r=30:d=${dur}[sq];color=c=red:s=40x30:r=30:d=${dur}[dot];` +
    `[bg][sq]overlay=x='${x}':y=120[a];[a][dot]overlay=x=330:y=80${post}[v]`;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-filter_complex", graph, "-map", "[v]", "-pix_fmt", "yuv420p", out], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return out;
}
function check(file) {
  const r = spawnSync(PYTHON, ["scripts/frame_check.py", file, "1"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop());
}
const avg = (m, a, b) => { const v = m.filter(([t]) => t >= a && t < b).map(([, x]) => x); return v.reduce((x, y) => x + y, 0) / v.length; };

test("frame_check: квадрат стоит 4 с, потом едет — движение видно только во второй половине", () => {
  const f = video("move.mp4", "if(lt(t,4),100,100+(t-4)*120)");
  const { motion } = check(f);
  assert.ok(motion.length > 25, "4 замера в секунду");
  assert.ok(avg(motion, 0, 3.4) < 0.005, "стоит — движения нет");
  assert.ok(avg(motion, 4, 7) > 0.015, "едет — движение есть");
});

test("frame_check: медленный наезд камеры на застывший кадр не считается движением", () => {
  const f = video("zoom.mp4", "200", ",scale=w='trunc(640*(1+0.03*t)/2)*2':h=-2:eval=frame,crop=640:360");
  const { motion } = check(f);
  assert.ok(avg(motion, 0, 7) < 0.015, `наезд вычтен (среднее ${avg(motion, 0, 7).toFixed(4)})`);
});


test("контактный лист: кадр из середины каждой сцены, длинная сцена — несколько кадров", () => {
  assert.deepEqual(timesFromCuts([2, 4.5], 6), [1, 3.25, 5.25]);
  // склейки ближе 0.8 с — один переход (переходы рисуются несколько кадров)
  assert.deepEqual(timesFromCuts([2, 2.3, 4], 6), [1, 3, 5]);
  // сцена 12 с — 3 кадра через ~4 с
  assert.deepEqual(timesFromCuts([], 12), [2, 6, 10]);
});

test("контактный лист: много сцен — не больше maxFrames кадров, первый и последний на месте", () => {
  const cuts = Array.from({ length: 199 }, (_, i) => (i + 1) * 1.5);
  const t = timesFromCuts(cuts, 300, 80);
  assert.equal(t.length, 80);
  assert.equal(t[0], 0.75);
  assert.ok(t[79] > 298);
});

test("надписи друг на друге ([OVERLAP]) — замечание с временем и обеими надписями", async () => {
  const { overlapNotes } = await import("../server/notes.js");
  const job = { overlap: new Map([["SINEW THREAD@21.65", { t: 21.65, a: "SINEW THREAD", b: "FUR AND HIDE" }]]) };
  const [n] = overlapNotes(job);
  assert.match(n, /0:21 «SINEW THREAD» на «FUR AND HIDE»/);
  assert.deepEqual(overlapNotes({}), []);
});
