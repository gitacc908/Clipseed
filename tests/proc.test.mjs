// Границы data задаются явно: ОС может разорвать любую строку и любой символ UTF-8.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import cp from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { run, capture, waitForRuns } from "../server/proc.js";
import { noteSfx } from "../server/sfx.js";
import { frameCheck } from "../server/notes.js";
import { checkSceneTypes } from "../server/typecheck.js";

async function withChildren(body) {
  const children = [];
  const mocked = mock.method(cp, "spawn", () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stderr = new PassThrough();
    children.push(child); return child;
  });
  syncBuiltinESMExports();
  try { await body(children); }
  finally { mocked.mock.restore(); syncBuiltinESMExports(); }
}
const bytes = (stream, text) => { for (const byte of Buffer.from(text)) stream.write(Buffer.from([byte])); };

test("Процессы: звуки, сцены и русский текст сохраняются при разрыве каждого байта", async () => withChildren(async (children) => {
  const job = {}, lines = [];
  const done = run(job, "test-worker", [], (line) => { lines.push(line); noteSfx(job, line); });
  const child = children[0];
  const expected = ["[SFX] 1.25|pop|0.7", "[AMB] 2|amb_fire|0.2", "[SHOT] 3.5", "[OVERLAP] 4|Кот 🐈|Ёж"];
  bytes(child.stdout, expected.join("\r\n") + "\n");
  assert.deepEqual(lines, expected); // события приходят в процессе работы, а не только при выходе
  assert.deepEqual([...job.sfx.values()], [{ t: 1.25, name: "pop", vol: 0.7 }]);
  assert.deepEqual([...job.amb.values()], [{ t: 2, name: "amb_fire", vol: 0.2 }]);
  child.emit("close", 0);
  assert.deepEqual(await done, expected); assert.equal(job.children.size, 0);
}));

test("Процессы: stdout и stderr имеют отдельные остатки строки и декодеры", async () => withChildren(async (children) => {
  const lines = [], done = run({}, "test-worker", [], (line) => lines.push(line));
  const child = children[0], a = Buffer.from("[TEXTFIT] 1|80|Ёж"), b = Buffer.from("Ошибка 🐈");
  child.stdout.write(a.subarray(0, a.length - 1)); // разрыв кириллической буквы
  child.stderr.write(b.subarray(0, b.length - 2)); // разрыв четырёхбайтового символа
  assert.deepEqual(lines, []);
  child.stdout.write(a.subarray(a.length - 1)); child.stdout.write("\n");
  child.stderr.write(b.subarray(b.length - 2)); child.stderr.write("\n");
  child.emit("close", 0);
  assert.deepEqual(await done, ["[TEXTFIT] 1|80|Ёж", "Ошибка 🐈"]);
}));

test("Процессы: LF, CRLF и прогресс через CR; хвост без перевода строки выдаётся один раз", async () => withChildren(async (children) => {
  const lines = [], done = run({}, "test-worker", [], (line) => lines.push(line));
  const child = children[0];
  child.stdout.write("\n \rПервый\r"); child.stdout.write("\nВторой\nТретий\rПоследний");
  child.stdout.end(); child.stderr.end("Ошибка без LF");
  await new Promise((resolve) => setImmediate(resolve));
  child.emit("close", 0);
  assert.deepEqual(await done, ["Первый", "Второй", "Третий", "Последний", "Ошибка без LF"]);
  assert.deepEqual(lines, ["Первый", "Второй", "Третий", "Последний", "Ошибка без LF"]);
}));

test("Процессы: ошибка содержит последние 60 полных строк, включая хвост stderr", async () => withChildren(async (children) => {
  const job = {}, done = run(job, "test-worker", []), child = children[0];
  for (let i = 0; i < 65; i++) bytes(child.stdout, `строка ${i}\n`);
  bytes(child.stderr, "Причина: файл не найден 🐈"); child.emit("close", 2);
  await assert.rejects(done, (e) => {
    assert.match(e.message, /кодом 2/);
    assert.deepEqual(e.tail, [...Array.from({ length: 59 }, (_, i) => `строка ${i + 6}`), "Причина: файл не найден 🐈"]);
    return true;
  });
  assert.equal(job.children.size, 0);
}));

test("Процессы: параллельные запуски не склеивают фрагменты друг друга", async () => withChildren(async (children) => {
  const a = run({}, "test-a", []), b = run({}, "test-b", []);
  children[0].stdout.write("[S"); children[1].stdout.write("[SH");
  children[0].stdout.write("FX] 1|pop|1\n"); children[1].stdout.write("OT] 2\n");
  children[1].emit("close", 0); children[0].emit("close", 0);
  assert.deepEqual(await a, ["[SFX] 1|pop|1"]); assert.deepEqual(await b, ["[SHOT] 2"]);
}));

test("capture: JSON с кириллицей и emoji не повреждается на границах буферов", async () => withChildren(async (children) => {
  const expected = JSON.stringify({ name: "Ёж 🦔", error: "нет файла" });
  const done = capture("test-probe", []), child = children[0];
  bytes(child.stdout, expected); child.stdout.end();
  await new Promise((resolve) => setImmediate(resolve)); child.emit("close", 0);
  assert.equal(await done, expected); assert.deepEqual(JSON.parse(await done), JSON.parse(expected));
}));

test("Процессы: после отмены или таймаута запуск запрещён, даже с кодом выхода 0", async () => withChildren(async (children) => {
  for (const flag of ["cancelled", "timedOut"]) {
    const stopped = { [flag]: true };
    await assert.rejects(run(stopped, "test-worker", []), /Отменено|Превышено время/);
    assert.equal(children.length, 0);
    const job = {}, done = run(job, "test-worker", []);
    job[flag] = true; children.pop().emit("close", 0);
    await assert.rejects(done, /Отменено|Превышено время/);
    await assert.rejects(run(job, "test-next", []), /Отменено|Превышено время/);
    assert.equal(children.length, 0);
  }
}));

test("Процессы: собственный таймаут ffmpeg не превращается в успех с кодом 0", async () => withChildren(async (children) => {
  const done = run({}, "ffmpeg", [], null, 5);
  await new Promise((resolve) => setTimeout(resolve, 15)); children[0].emit("close", 0);
  await assert.rejects(done, /превышено время выполнения/);
}));

test("Проверка результата: таймаут ffprobe не превращается в успех с кодом 0", async () => withChildren(async (children) => {
  const done = run({}, "ffprobe", [], null, 5);
  await new Promise((resolve) => setTimeout(resolve, 15)); children[0].emit("close", 0);
  await assert.rejects(done, /превышено время выполнения/);
}));

test("Процессы: ожидание остановки включает все параллельные запуски", async () => withChildren(async (children) => {
  const job = {}, a = run(job, "test-a", []), b = run(job, "test-b", []);
  const results = Promise.allSettled([a, b]);
  job.cancelled = true;
  let settled = false; const drained = waitForRuns(job).then(() => { settled = true; });
  children[0].emit("close", 1); await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  children[1].emit("close", 1); await drained;
  assert.equal(settled, true); assert.equal(job.runs.size, 0); await results;
}));

test("Проверка кадров: Python принадлежит задаче и не возвращает успех после отмены", async () => withChildren(async (children) => {
  const job = {}, done = frameCheck("test.mp4", job);
  assert.equal(job.children.has(children[0]), true);
  children[0].stdout.write('{"frames":[]}\n'); job.cancelled = true; children[0].emit("close", 0);
  await assert.rejects(done, /Отменено/); assert.equal(job.children.size, 0);
  await assert.rejects(frameCheck("test.mp4", job), /Отменено/); assert.equal(children.length, 1);
}));

test("Проверка типов: отмена ждёт окончания процесса и уборки собственного файла", async () => withChildren(async (children) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-types-cancel-")), job = {};
  try {
    const done = checkSceneTypes("export const Scene = () => null;", "same-id", { dir, job });
    assert.equal(job.children.has(children[0]), true); assert.equal(job.runs.size, 1);
    assert.equal(fs.readdirSync(dir).length, 1);
    let settled = false; done.then(() => settled = true); job.cancelled = true;
    await new Promise((r) => setImmediate(r)); assert.equal(settled, false);
    children[0].stdout.write("[]"); children[0].emit("close", 0);
    assert.deepEqual(await done, []); await waitForRuns(job);
    assert.equal(job.children.size, 0); assert.equal(job.runs.size, 0); assert.deepEqual(fs.readdirSync(dir), []);
    assert.deepEqual(await checkSceneTypes("ignored", "same-id", { dir, job }), []); assert.equal(children.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}));
