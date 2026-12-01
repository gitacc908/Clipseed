// Настоящий подбор/кэш/потоки, подставные поиск и оценка: без внешней сети и платных вызовов.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-stock-cache-"));
const base = await import("../../server/config.js");
const mk = (...p) => { const dir = path.join(root, ...p); fs.mkdirSync(dir, { recursive: true }); return dir; };
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, ROOT: root, mk, FOOTAGE: mk("footage"), RENDERS: mk("renders"), SHOTS: mk("shots") } });
process.env.PIXABAY_KEY = "test"; process.env.PEXELS_KEY = "";
const realFetch = globalThis.fetch, responses = new Map(); let downloads = 0;
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  if (u.host === "pixabay.com") return Response.json({ hits: [101, 102].map((id) => ({ id, imageWidth: 1920, imageHeight: 1080, largeImageURL: `https://cdn.pixabay.com/test/${id}.jpg`, pageURL: "", user: "автор", tags: "bank" })) });
  if (u.host === "cdn.pixabay.com") { downloads++; return responses.get(u.pathname)?.() || new Response("jpeg"); }
  return Response.json({});
};
const { resolveStock, download, politeFetch, STOCK_FILES, fileName } = await import("../../server/stock.js");
const { selectionKey, readSelection, saveSelection } = await import("../../server/stock-cache.js");
const resolveDir = mk(".cache", "stock", "resolve");
after(() => { globalThis.fetch = realFetch; fs.rmSync(root, { recursive: true, force: true }); });
const opts = { check: true, vertical: false, avoid: new Set(), repeatOwn: false, short: false, subject: "", place: "", footage: "f", textVersion: "t", rankVersion: "rank-1" };
const item = (text, q = "bank", dur = 4.1) => [{ q, kind: "photo", text, dur }];
let ranked = 0;
const rank = async (rows) => { ranked++; return rows.map((row) => ({ pick: [row.text.includes("реки") ? 0 : 1] })); };
const resolve = (items, other = {}) => resolveStock(items, { check: true, rank, log() {}, ...other });
const cachedFile = (q) => fs.readdirSync(resolveDir).map((f) => path.join(resolveDir, f)).find((f) => { try { return JSON.parse(fs.readFileSync(f)).items?.[0]?.q === q; } catch { return false; } });
const candidate = (id) => ({ id, kind: "photo", url: `https://cdn.pixabay.com/${id}.jpg`, src: "Pixabay" });
const tick = () => new Promise((r) => setImmediate(r));

test("одинаковый запрос с другим смыслом проверяется заново, тёплый кэш не вызывает оценку", async () => {
  const before = ranked;
  const river = await resolve(item("Берег реки")), money = await resolve(item("Финансовый банк"));
  assert.equal(river[0].file, "pixabay-p101.jpg"); assert.equal(money[0].file, "pixabay-p102.jpg");
  assert.equal(ranked, before + 2); await resolve(item("Берег реки")); assert.equal(ranked, before + 2);
  const both = await Promise.all([resolve(item("Берег реки", "parallel bank")), resolve(item("Финансовый банк", "parallel bank"))]);
  assert.notEqual(both[0][0].file, both[1][0].file); assert.equal(ranked, before + 4);
});
test("совпадающие параллельные запросы разделяют одну оценку", async () => {
  let calls = 0, release, reached;
  const ready = new Promise((r) => release = r);
  const started = new Promise((r) => reached = r);
  const evaluate = async (rows) => { calls++; reached(); await ready; return rows.map(() => ({ pick: [0] })); };
  const a = resolve(item("Один смысл", "shared bank"), { rank: evaluate }), b = resolve(item("Один смысл", "shared bank"), { rank: evaluate });
  let timer;
  try {
    await Promise.race([started, new Promise((_, reject) => timer = setTimeout(() => reject(new Error("Оценка не началась")), 10000))]);
    assert.equal(calls, 1);
  } finally { clearTimeout(timer); release(); }
  assert.deepEqual(await a, await b);
});
test("ключ учитывает точную длительность, смысловые настройки и версию правил", () => {
  const key = selectionKey(item("смысл"), opts);
  for (const change of [{ check: false }, { vertical: true }, { avoid: new Set(["taken.mp4"]) }, { repeatOwn: true }, { short: true }, { subject: "dog" }, { place: "Tokyo" }, { footage: "changed" }, { textVersion: "t2" }, { rankVersion: "rank-2" }])
    assert.notEqual(selectionKey(item("смысл"), { ...opts, ...change }), key);
  assert.notEqual(selectionKey(item("другой смысл"), opts), key);
  assert.notEqual(selectionKey(item("смысл", "bank", 4.4), opts), key);
  assert.notEqual(selectionKey([{ ...item("смысл")[0], bg: true }], opts), key);
  assert.equal(selectionKey(item("смысл"), { ...opts, avoid: new Set(["a", "b"]) }), selectionKey(item("смысл"), { ...opts, avoid: new Set(["b", "a"]) }));
});
test("повреждённый JSON, исчезнувший и пустой медиафайл вызывают повторный подбор", async () => {
  const items = item("Берег реки", "recover bank"); await resolve(items); const file = cachedFile("recover bank"); assert.ok(file);
  let before = ranked; fs.writeFileSync(file, "{обрыв"); await resolve(items); assert.equal(ranked, before + 1);
  const record = JSON.parse(fs.readFileSync(file)); fs.rmSync(path.join(STOCK_FILES, record.items[0].file));
  const d = downloads; before = ranked; await resolve(items); assert.equal(ranked, before + 1); assert.ok(downloads > d);
  fs.writeFileSync(path.join(STOCK_FILES, record.items[0].file), ""); before = ranked;
  await resolve(items); assert.equal(ranked, before + 1); assert.ok(fs.statSync(path.join(STOCK_FILES, record.items[0].file)).size > 0);
  const data = JSON.parse(fs.readFileSync(file)); data.items[0].file = "../outside.jpg"; fs.writeFileSync(file, JSON.stringify(data));
  before = ranked; await resolve(items); assert.equal(ranked, before + 1);
  const incomplete = JSON.parse(fs.readFileSync(file)); delete incomplete.items[0].kind; fs.writeFileSync(file, JSON.stringify(incomplete));
  before = ranked; await resolve(items); assert.equal(ranked, before + 1);
  assert.equal(fs.readdirSync(resolveDir).some((f) => f.endsWith(".tmp")), false);
});
test("версия формата, изменённый файл и оборванная запись не превращаются в рабочий кэш", () => {
  const file = path.join(resolveDir, "direct.json"), name = "direct.jpg", media = path.join(STOCK_FILES, name); fs.writeFileSync(media, "jpeg");
  const resolved = { file: name, kind: "photo", w: 1920, h: 1080, q: "direct" };
  saveSelection(file, "key", [resolved], STOCK_FILES); assert.ok(readSelection(file, "key", 1, STOCK_FILES));
  assert.equal(readSelection(file, "different", 1, STOCK_FILES), null);
  const data = JSON.parse(fs.readFileSync(file)); data.version--; fs.writeFileSync(file, JSON.stringify(data)); assert.equal(readSelection(file, "key", 1, STOCK_FILES), null);
  saveSelection(file, "key", [resolved], STOCK_FILES); fs.utimesSync(media, new Date(), new Date(Date.now() + 10000));
  assert.equal(readSelection(file, "key", 1, STOCK_FILES), null);
  const rename = fs.renameSync, hook = mock.method(fs, "renameSync", (a, b) => { if (b === file) throw Object.assign(new Error("Сбой записи"), { code: "EIO" }); return rename(a, b); });
  const previous = fs.readFileSync(file);
  try { assert.throws(() => saveSelection(file, "new", [resolved], STOCK_FILES), /Сбой записи/); } finally { hook.mock.restore(); }
  assert.deepEqual(fs.readFileSync(file), previous); assert.equal(fs.readdirSync(resolveDir).some((f) => f.endsWith(".tmp")), false);
});
test("поток скачивается один раз, конечный файл появляется только целиком", async () => {
  const c = candidate("stream"), target = path.join(STOCK_FILES, fileName(c)); let finish;
  responses.set("/stream.jpg", () => new Response(new ReadableStream({ start(controller) { controller.enqueue(Buffer.from("AA")); finish = () => { controller.enqueue(Buffer.from("BB")); controller.close(); }; } })));
  const count = downloads, a = download(c), b = download(c); await tick();
  assert.equal(fs.existsSync(target), false); assert.equal(downloads, count + 1); finish();
  assert.equal(await a, await b); assert.equal(fs.readFileSync(target, "utf8"), "AABB");
  assert.equal(fs.readdirSync(STOCK_FILES).some((f) => f.startsWith(".download-")), false);
});
test("обрыв, пустой ответ и превышение размера не оставляют готовый или временный файл", async () => {
  const variants = [
    () => new Response(new ReadableStream({ start(c) { c.enqueue(Buffer.from("A")); c.error(new Error("Обрыв")); } })),
    () => new Response(""),
    () => new Response("12345", { headers: { "content-length": "5" } }),
    () => new Response(new ReadableStream({ start(c) { c.enqueue(Buffer.from("123")); c.enqueue(Buffer.from("456")); c.close(); } })),
  ];
  for (const [i, response] of variants.entries()) {
    const c = candidate("broken" + i); responses.set(`/broken${i}.jpg`, response);
    await assert.rejects(download(c, { maxBytes: 4 }), /Обрыв|пустой|размер/);
    assert.equal(fs.existsSync(path.join(STOCK_FILES, fileName(c))), false);
    assert.equal(fs.readdirSync(STOCK_FILES).some((f) => f.startsWith(".download-")), false);
  }
});
test("дедлайн прерывает зависшее тело ответа, следующий запрос может повторить скачивание", async () => {
  const c = candidate("stalled"); responses.set("/stalled.jpg", () => new Response(new ReadableStream({ start() {} })));
  await assert.rejects(download(c, { timeoutMs: 30 }), /abort|время/i);
  assert.equal(fs.existsSync(path.join(STOCK_FILES, fileName(c))), false);
  responses.delete("/stalled.jpg"); await download(c); assert.equal(fs.readFileSync(path.join(STOCK_FILES, fileName(c)), "utf8"), "jpeg");
});
test("дедлайн конвертации ждёт закрытия ffmpeg и только потом убирает временные файлы", async () => {
  let child, killed = false;
  const hook = mock.method(cp, "spawn", () => { child = new EventEmitter(); child.stderr = new PassThrough(); child.kill = () => { killed = true; }; return child; }); syncBuiltinESMExports();
  const c = { ...candidate("convert"), local: true, kind: "video", url: path.join(root, "source.mov") };
  let settled = false; const done = download(c, { timeoutMs: 20 }); done.then(() => settled = true, () => settled = true);
  try {
    await new Promise((r) => setTimeout(r, 50)); assert.equal(killed, true); assert.equal(settled, false);
    child.emit("close", 1); await assert.rejects(done, /время/);
    assert.equal(fs.existsSync(path.join(STOCK_FILES, fileName(c))), false); assert.equal(fs.readdirSync(STOCK_FILES).some((f) => f.startsWith(".download-")), false);
  } finally { child?.emit("close", 1); hook.mock.restore(); syncBuiltinESMExports(); }
});
test("отмена запроса в очереди не ждёт предыдущий запрос и не отправляет поздний fetch", async () => {
  const fetch = globalThis.fetch; let release, entered, late = 0;
  const started = new Promise((r) => entered = r), held = new Promise((r) => release = r);
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/queue-first")) { entered(); return held; }
    if (String(url).endsWith("/queue-late")) { late++; return Response.json({}); }
    return fetch(url, options);
  };
  let first;
  try {
    first = politeFetch("https://commons.wikimedia.org/queue-first", {}, { timeoutMs: 0 }); await started;
    const controller = new AbortController();
    const pending = politeFetch("https://commons.wikimedia.org/queue-late", {}, { signal: controller.signal });
    controller.abort(new Error("Тестовая отмена")); await assert.rejects(pending, /Тестовая отмена/); assert.equal(late, 0);
    release(Response.json({})); await first;
    await new Promise((r) => setTimeout(r, 400)); assert.equal(late, 0);
  } finally { release(Response.json({})); await first; globalThis.fetch = fetch; }
});
