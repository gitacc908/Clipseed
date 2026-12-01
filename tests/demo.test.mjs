// Режим демо (server/demo.js) и запасной голос озвучки (server/tts.js).
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.STUDIO_DEMO = "1";
process.env.STUDIO_DEMO_MAX_CHARS = "900";
const D = await import("../server/demo.js");
const { FALLBACK_VOICES } = await import("../server/tts.js");
import fs from "fs";
import os from "os";
import path from "path";
const fbDir = fs.mkdtempSync(path.join(os.tmpdir(), "feedback-test-"));
process.env.STUDIO_FEEDBACK = fbDir;
const { saveFeedback } = await import("../server/routes/feedback.js");

test("демо: служебные маршруты закрыты, нужные гостю — открыты", () => {
  assert.equal(D.DEMO, true);
  for (const [m, u] of [["POST", "/api/claude/model"], ["POST", "/api/claude/login"], ["POST", "/api/claude/gemini-key"], ["POST", "/api/claude/write"],
    ["POST", "/api/render"], ["POST", "/api/batch"], ["POST", "/api/board/factory"], ["POST", "/api/update"], ["POST", "/api/update-code"],
    ["POST", "/api/delete-render"], ["POST", "/api/montage"], ["DELETE", "/api/materials/characters/bob"], ["POST", "/api/stock/keys"]])
    assert.ok(D.demoBlocked(m, u), `${m} ${u} должен быть закрыт`);
  for (const [m, u] of [["POST", "/api/claude/auto"], ["GET", "/api/claude/status"], ["GET", "/api/options"], ["GET", "/api/jobs/x1"],
    ["POST", "/api/claude/write/w1/cancel"], ["POST", "/api/voice-preview"], ["GET", "/api/history"], ["POST", "/api/materials/characters"]])
    assert.ok(!D.demoBlocked(m, u), `${m} ${u} должен быть открыт`);
});

test("демо: сборка — только через модель и текст до лимита", () => {
  assert.match(D.demoTaskError({ text: "Абзац.", code: "export const Scene = …" }), /только кнопкой/);
  assert.match(D.demoTaskError({ write: true, text: "а".repeat(901) }), /до 900 знаков/);
  assert.equal(D.demoTaskError({ write: true, text: "а".repeat(900) }), "");
  assert.equal(D.demoTaskError({ fromJob: "j1", text: "Абзац." }), "");
});

test("озвучка: запасной голос — того же языка и не тот же самый", () => {
  for (const [a, b] of Object.entries(FALLBACK_VOICES)) {
    assert.notEqual(a, b);
    assert.equal(a.split("-").slice(0, 2).join("-"), b.split("-").slice(0, 2).join("-"), `${a} → ${b}`);
  }
  assert.equal(FALLBACK_VOICES["ru-RU-DmitryNeural"], "ru-RU-SvetlanaNeural");
});

test("отзывы гостей: оценка 1–5, таблица для Excel с BOM и «;», поля обрезаются", () => {
  assert.throws(() => saveFeedback({ rating: 0 }), /оценку/);
  saveFeedback({ rating: 5, liked: "Карта; стрелки \"как в кино\"", improve: "x".repeat(3000), contact: "@guest", theme: "tactical", video: "../../evil/tactic_map_009.mp4" });
  const csv = fs.readFileSync(path.join(fbDir, "feedback.csv"), "utf8");
  assert.ok(csv.startsWith("﻿Время;Оценка;"));
  assert.match(csv, /;5;"Карта; стрелки ""как в кино""";/);
  const row = JSON.parse(fs.readFileSync(path.join(fbDir, "feedback.jsonl"), "utf8").trim());
  assert.equal(row.improve.length, 2000);
  assert.equal(row.video, "tactic_map_009.mp4");
});

