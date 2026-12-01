// Настоящие HTTP, Python и ZIP, временный корень; нет внешней сети и рендеров.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import express from "express";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-material-api-"));
process.env.STUDIO_MATERIAL_MAX_ARCHIVE_BYTES = "65536";
fs.mkdirSync(path.join(root, "people")); fs.writeFileSync(path.join(root, "people/Имя.jpg"), "original");
const scripts = fileURLToPath(new URL("../../scripts/", import.meta.url));
const python = process.env.PYTHON || "python";
const run = (args) => { const r = spawnSync(python, args, { encoding: "utf8", windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" }, timeout: 10000 }); assert.equal(r.status, 0, r.stdout + r.stderr); return r; };
const input = path.join(root, "input.zip");
run(["-c", 'import zipfile,sys\nwith zipfile.ZipFile(sys.argv[1],"w") as z:\n z.writestr("people/Имя.jpg",b"changed"); z.writestr("footage/nested/own.mp4",b"own video"); z.writestr("memes/cat.png",b"cat"); z.writestr("voice-keys.json",b"skip")', input]);
const bytes = fs.readFileSync(input);
fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ version: "1.0.0" }));
const base = await import("../../server/config.js");
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, ROOT: root } });
const archive = await import("../../server/material-archive.js");
const { default: router } = await import("../../server/routes/material-archive.js");
const { busyState } = await import("../../server/update.js");
const { jobs } = await import("../../server/job.js");
const app = express(); app.use(archive.materialGuard); app.use(router);
app.post("/api/test-task", (_req, res) => res.json({ ok: true }));
const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}`;
const post = (route, body = bytes) => fetch(url + route, { method: "POST", headers: { "Content-Type": "application/zip" }, body });
const state = async () => (await fetch(url + "/api/materials-status")).json();
const waitIdle = async () => { for (let i = 0; i < 100; i++) { if (!(await state()).busy) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail("Операция не завершилась"); };
after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); fs.rmSync(root, { recursive: true, force: true }); });

test("HTTP: импорт сохраняет прежние файлы; явная замена оставляет резерв", async () => {
  let r = await post("/api/materials-import"); assert.equal(r.status, 200); let j = await r.json(); assert.equal(j.added, 2); assert.equal(j.kept, 1); assert.equal(j.skipped, 1);
  assert.equal(fs.readFileSync(path.join(root, "people/Имя.jpg"), "utf8"), "original");
  r = await post("/api/materials-import?replace=1"); assert.equal(r.status, 200); j = await r.json(); assert.equal(j.backedUp, 3);
  assert.equal(fs.readFileSync(path.join(root, `.cache/material-imports/${j.transaction}/backup/people/Имя.jpg`), "utf8"), "original");
  assert.equal((await state()).busy, false); assert.equal(busyState().materials, false);
  assert.deepEqual(fs.readdirSync(path.join(root, ".cache/imports")), []);
});
test("HTTP: новый экспорт не удаляет прежний; выдаётся только готовый ZIP", async () => {
  const a = await (await post("/api/materials-export", "")).json(), b = await (await post("/api/materials-export", "")).json();
  assert.notEqual(a.url, b.url); assert.equal(a.files, 3); assert.ok(a.kinds.includes("footage") && a.kinds.includes("memes"));
  for (const result of [a, b]) { const r = await fetch(url + result.url); assert.equal(r.status, 200); assert.equal((await r.arrayBuffer()).byteLength, result.archiveBytes); }
  for (const name of [".partial.tmp", "result.json", "..%5cinput.zip", "input.zip"]) assert.equal((await fetch(url + "/api/materials-export/" + name)).status, 404);
});
test("HTTP: повреждение и предел размера не оставляют загрузок и busy", async () => {
  let r = await post("/api/materials-import", "broken"); assert.equal(r.status, 400);
  r = await post("/api/materials-import", Buffer.alloc(65537)); assert.equal(r.status, 413);
  assert.equal((await state()).busy, false); assert.deepEqual(fs.readdirSync(path.join(root, ".cache/imports")), []);
});
test("HTTP: обрыв загрузки убирает частичный файл и освобождает операцию", async () => {
  const req = http.request(url + "/api/materials-import", { method: "POST", headers: { "Content-Length": 5000, "Content-Type": "application/zip" } });
  req.on("error", () => {}); req.write(Buffer.alloc(10));
  for (let i = 0; i < 100 && !(await state()).busy; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal((await state()).busy, true); assert.equal(busyState().materials, true);
  req.destroy(); await waitIdle();
  assert.deepEqual(fs.readdirSync(path.join(root, ".cache/imports")), []); assert.equal(busyState().materials, false);
});
test("HTTP: поток без Content-Length также ограничен размером", async () => {
  await new Promise((resolve) => {
    const req = http.request(url + "/api/materials-import", { method: "POST", headers: { "Content-Type": "application/zip" } }, (res) => { res.resume(); res.on("end", resolve); });
    req.on("error", resolve); req.write(Buffer.alloc(40000)); req.end(Buffer.alloc(40000));
  });
  await waitIdle(); assert.deepEqual(fs.readdirSync(path.join(root, ".cache/imports")), []);
});
test("HTTP: во время импорта задания/повторный архив блокируются, busy учитывает материалы", async () => {
  let release;
  const done = archive.withMaterials("import", () => new Promise((r) => release = r));
  try {
    assert.equal(busyState().busy, true); assert.equal(busyState().materials, true);
    assert.equal((await post("/api/test-task", "")).status, 503);
    assert.equal((await post("/api/materials-export", "")).status, 400);
  } finally { release(); await done; }
  assert.equal((await post("/api/test-task", "")).status, 200);
});
test("HTTP: импорт не меняет материалы работающей сборки", async () => {
  jobs.set("material-test-job", { status: "running" });
  try { const r = await post("/api/materials-import?replace=1"); assert.equal(r.status, 400); assert.match((await r.json()).message, /завершения/); }
  finally { jobs.delete("material-test-job"); }
});
test("HTTP: прерванный процесс восстанавливается отдельной кнопкой, после этого задания доступны", async () => {
  fs.writeFileSync(path.join(root, "people/Имя.jpg"), "before-crash");
  const code = 'import sys,os; sys.path.insert(0,sys.argv[1]); import materials_zip as m\ndef fault(stage,tx):\n if stage=="published:people/Имя.jpg": os._exit(71)\nm.do_import(sys.argv[2],sys.argv[3],True,fault)';
  const crash = spawnSync(python, ["-c", code, scripts, root, input], { encoding: "utf8", windowsHide: true, env: process.env, timeout: 10000 });
  assert.equal(crash.status, 71, crash.stderr);
  assert.equal((await state()).recoveryRequired, true);
  assert.equal((await post("/api/test-task", "")).status, 503);
  assert.equal((await post("/api/materials-import", "")).status, 400);
  const recovered = await post("/api/materials-recover", ""); assert.equal(recovered.status, 200); assert.equal((await recovered.json()).restored, true);
  assert.equal((await state()).recoveryRequired, false);
  assert.equal(fs.readFileSync(path.join(root, "people/Имя.jpg"), "utf8"), "before-crash");
  assert.equal((await post("/api/test-task", "")).status, 200);
});

test("HTTP: живой отдельный импорт остаётся busy после потери памяти владельца и освобождает статус по журналу", async () => {
  const marker = path.join(root, "paused"), release = path.join(root, "continue");
  const code = 'import sys,time; sys.path.insert(0,sys.argv[1]); from pathlib import Path; import materials_zip as m\ndef pause(stage,tx):\n if stage=="before-apply":\n  Path(sys.argv[4]).write_text("ready")\n  while not Path(sys.argv[5]).exists(): time.sleep(.02)\nm.do_import(sys.argv[2],sys.argv[3],True,pause)';
  const child = spawn(python, ["-c", code, scripts, root, input, marker, release], { windowsHide: true, stdio: "ignore" });
  const closed = new Promise((resolve) => child.once("close", resolve));
  try {
    for (let i = 0; i < 200 && !fs.existsSync(marker); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(fs.existsSync(marker));
    const s = await state(); assert.equal(s.busy, true); assert.equal(s.recoveryRequired, false); assert.equal(busyState().materials, true);
    assert.equal((await post("/api/test-task", "")).status, 503); assert.equal((await post("/api/materials-recover", "")).status, 400);
    fs.writeFileSync(release, "continue"); assert.equal(await closed, 0);
    assert.equal((await state()).busy, false); assert.equal((await state()).recoveryRequired, false);
  } finally { if (child.exitCode == null) child.kill("SIGKILL"); await closed; }
});
