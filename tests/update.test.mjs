// Обновление программы: сравнение версий, разбор списка папки Google Диска, состав пакета обновления.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { newer, parseFolder, retryUpdate, updateGuard } from "../server/update.js";
import { EXCLUDE, PRIVATE, STUBS } from "../scripts/publish_update.mjs";

test("Обновление: HTTP-статус, защита заданий и повтор после ошибки", { timeout: 20000 }, () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--test", "--test-reporter=tap", fileURLToPath(new URL("./helpers/update-api.mjs", import.meta.url))], { env, encoding: "utf8", windowsHide: true, timeout: 15000 });
  assert.equal(r.status, 0, (r.stdout || "") + (r.stderr || "") + (r.error?.message || "")); assert.match(r.stdout, /tests 5\b/);
});

test("Обновление: сравнение версий", () => {
  assert.equal(newer("2.0.1", "2.0.0"), true);
  assert.equal(newer("2.1.0", "2.0.9"), true);
  assert.equal(newer("10.0.0", "9.9.9"), true); // числа, а не строки
  assert.equal(newer("2.0.0", "2.0.0"), false);
  assert.equal(newer("1.9.9", "2.0.0"), false);
});

test("Обновление: повтор после сбоя разрешён для той же версии, без понижения", () => {
  assert.equal(retryUpdate("2.0.0", "2.0.0", { ok: false, version: "2.0.0" }), true);
  assert.equal(retryUpdate("2.0.0", "1.0.0", { ok: false, version: "2.0.0" }), true);
  for (const last of [null, { ok: true, version: "2.0.0" }, { ok: false, version: "1.0.0" }]) assert.equal(retryUpdate("2.0.0", "2.0.0", last), false);
  assert.equal(retryUpdate("1.0.0", "2.0.0", { ok: false, version: "1.0.0" }), false);
});

test("Обновление: чтение и восстановление доступны через защиту запуска заданий", () => {
  for (const [method, path] of [["GET", "/api/busy"], ["HEAD", "/api/options"], ["POST", "/api/update/recover"], ["GET", "/api/update/status"]]) {
    let allowed = false; updateGuard({ method, path }, {}, () => allowed = true); assert.equal(allowed, true);
  }
});

test("Обновление: файлы публичной папки Диска (embeddedfolderview) → имя и id", () => {
  const html = `<div class="flip-entries"><div class="flip-entry" id="entry-1AbC_d-9" tabindex="0" role="link"><div class="flip-entry-info"><a href="https://drive.google.com/file/d/1AbC_d-9/view?usp=drive_web" target="_blank"><div class="flip-entry-list-icon"></div><div class="flip-entry-title">version.json</div></a></div></div>` +
    `<div class="flip-entry" id="entry-2XyZ" tabindex="0"><a href="#"><div class="flip-entry-title">MotionStudio-update.zip</div></a></div>` +
    `<div class="flip-entry" id="entry-3Q"><div class="flip-entry-title">Tom &amp; Jerry.txt</div></div></div>`;
  const m = parseFolder(html);
  assert.equal(m.get("version.json"), "1AbC_d-9");
  assert.equal(m.get("MotionStudio-update.zip"), "2XyZ");
  assert.equal(m.get("Tom & Jerry.txt"), "3Q");
  assert.equal(parseFolder('<div class="flip-entries"></div>').size, 0);
});

test("Обновление: в пакет не попадают мои персонажи и файлы разработки", () => {
  for (const p of ["characters/", ".claude/", "CLAUDE.md", "docs/", "installer/"]) assert.ok(EXCLUDE.includes(p), p);
});

// у коллег (пакет без ниши) проверять нечего
test("Обновление: личная ниша hero не уходит коллегам — её файлы есть, у точек входа есть заглушки", { skip: !fs.existsSync("private-stubs") }, () => {
  for (const p of PRIVATE) assert.ok(fs.existsSync(p), p);
  for (const f of STUBS) assert.ok(fs.existsSync(f) && fs.existsSync("private-stubs/" + f), f);
});
