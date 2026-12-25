// Настоящие файлы, HTTP-история и бронь из нескольких процессов. Проверка ffprobe — управляемый процесс.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import express from "express";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-render-output-"));
process.env.STUDIO_RENDERS = path.join(tmp, "renders");
const { ROOT, RENDERS } = await import("../server/config.js");
const { RENDER_META, RENDER_SOURCES } = await import("../server/renders.js");
const { reserveRender, stageRenderText, publishRender, discardRender, videoCleaner } = await import("../server/render-output.js");
// The fake MP4s here are not real video; the clean-up has its own test (tests/clean-video.test.mjs).
videoCleaner.clean = async () => {};
const { addSources, montageSources } = await import("../server/stock.js");
const { view } = await import("../server/queue.js");
const { default: jobRoutes } = await import("../server/routes/jobs.js");
const originalSpawn = cp.spawn;
let held = null, hold = false, info, probes = 0;
const valid = () => ({ streams: [{ codec_type: "video", width: 720, height: 1280, r_frame_rate: "30/1" }, { codec_type: "audio" }], format: { duration: "5" } });
const finishProbe = (p, data = info || valid()) => { p.stdout.end(JSON.stringify(data)); p.emit("close", 0); };
const spawn = mock.method(cp, "spawn", (cmd, args, options) => {
  if (cmd !== "ffprobe") return originalSpawn(cmd, args, options);
  probes++; const p = new EventEmitter(); p.stdout = new PassThrough(); p.stderr = new PassThrough();
  if (hold) held = p; else queueMicrotask(() => finishProbe(p));
  return p;
});
syncBuiltinESMExports();
const app = express(); app.use("/renders", express.static(RENDERS, { dotfiles: "ignore" })); app.use(jobRoutes);
const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => {
  if (held) finishProbe(held);
  server.closeAllConnections(); await new Promise((r) => server.close(r));
  spawn.mock.restore(); syncBuiltinESMExports(); fs.rmSync(tmp, { recursive: true, force: true });
});
const video = (prefix = "test") => { const o = reserveRender(prefix); fs.writeFileSync(o.file, "полностью записанный MP4"); return o; };
const jobOf = (o) => ({ outName: o.name, output: o, log: [], screenshots: [], sheets: [], warnings: [] });
const json = async (url) => (await fetch(base + url)).json();

test("временный MP4 и авторы не видны до проверки; готовый файл и сведения появляются вместе", async () => {
  info = undefined; const out = video("credits"), job = jobOf(out);
  addSources(job, [{ src: "Commons", author: "Автор", license: "CC BY 4.0", page: "https://example.org/source" }], RENDERS);
  const meta = path.join(RENDER_META, out.name + ".json"), credits = path.join(RENDERS, out.name + ".sources.txt");
  stageRenderText(out, meta, JSON.stringify({ theme: "paper", lead: 0.3 }));
  assert.equal(view(job).sourcesUrl, undefined); assert.equal(fs.existsSync(credits), false);
  assert.equal(fs.existsSync(path.join(RENDER_SOURCES, out.name + ".json")), false);
  assert.equal((await json("/api/history")).some((v) => v.name === out.name + ".mp4"), false);
  const hiddenUrl = "/renders/" + path.relative(RENDERS, out.file).split(path.sep).join("/");
  assert.equal((await fetch(base + hiddenUrl)).status, 404);
  hold = true; const done = publishRender(out, job, 5);
  assert.ok(held); assert.equal(fs.existsSync(out.target), false);
  finishProbe(held); held = null; hold = false; job.videoUrl = await done;
  assert.equal((await fetch(base + job.videoUrl)).status, 200);
  assert.ok((await json("/api/history")).some((v) => v.name === out.name + ".mp4"));
  assert.match(fs.readFileSync(credits, "utf8"), /Автор/); assert.equal(JSON.parse(fs.readFileSync(meta)).theme, "paper");
  assert.ok(view(job).sourcesUrl);
  discardRender(out); assert.equal(fs.existsSync(out.dir), false); assert.equal(fs.readFileSync(out.target, "utf8"), "полностью записанный MP4");
  const joined = video("credits_full"); assert.equal(montageSources([out.name + ".mp4"], joined.name, RENDERS, joined), true);
  assert.equal(fs.existsSync(path.join(RENDERS, joined.name + ".sources.txt")), false);
  await publishRender(joined, {}, 5); discardRender(joined);
  assert.match(fs.readFileSync(path.join(RENDERS, joined.name + ".sources.txt"), "utf8"), /Автор/);
});

test("пустой, неверный и укороченный результат не публикуются", async () => {
  for (const data of [{ streams: [], format: { duration: "5" } }, { streams: [{ codec_type: "video", width: 720, height: 1280 }], format: { duration: "5" } }, { ...valid(), format: { duration: "1" } }]) {
    const out = video("invalid"); info = data;
    await assert.rejects(publishRender(out, {}, 5), /MP4/);
    assert.equal(fs.existsSync(out.target), false); discardRender(out);
  }
  info = undefined; const empty = reserveRender("invalid"), before = probes; fs.writeFileSync(empty.file, "");
  await assert.rejects(publishRender(empty, {}, 5), /пуст/); assert.equal(probes, before); discardRender(empty);
});

test("отмена во время проверки не выпускает файл и авторов", async () => {
  const out = video("cancel"), job = jobOf(out); info = undefined;
  addSources(job, [{ src: "Commons", author: "Автор", license: "CC BY", page: "https://example.org" }], RENDERS);
  hold = true; const done = publishRender(out, job, 5); assert.ok(job.children.has(held));
  job.cancelled = true; finishProbe(held); held = null; hold = false;
  await assert.rejects(done, /Отменено/); discardRender(out);
  assert.equal(fs.existsSync(out.target), false); assert.equal(fs.existsSync(path.join(RENDER_SOURCES, out.name + ".json")), false);
  assert.equal(addSources(job, [], RENDERS), false);
});

test("совпавшее имя MP4 не затирает чужой файл; созданные сведения откатываются", async () => {
  const out = video("collision"), meta = path.join(RENDER_META, out.name + ".json");
  stageRenderText(out, meta, "{}"); fs.writeFileSync(out.target, "чужое готовое видео");
  await assert.rejects(publishRender(out, {}, 5), /EEXIST/);
  assert.equal(fs.readFileSync(out.target, "utf8"), "чужое готовое видео"); assert.equal(fs.existsSync(meta), false); discardRender(out);
});

test("ошибка сведений не оставляет видео и не удаляет чужой файл", async () => {
  const out = video("sidecar"), first = path.join(RENDER_META, out.name + ".json"), second = path.join(RENDERS, out.name + ".sources.txt");
  stageRenderText(out, first, "{}"); stageRenderText(out, second, "новые авторы"); fs.writeFileSync(second, "чужие авторы");
  await assert.rejects(publishRender(out, {}, 5), /EEXIST/);
  assert.equal(fs.existsSync(out.target), false); assert.equal(fs.existsSync(first), false);
  assert.equal(fs.readFileSync(second, "utf8"), "чужие авторы"); discardRender(out);
});

test("номер не повторяется после ошибки, удаления видео и при наличии старых сведений", async () => {
  const a = video("numbers"); discardRender(a);
  const b = video("numbers"); assert.notEqual(b.name, a.name); await publishRender(b, {}, 5); discardRender(b); fs.rmSync(b.target);
  const c = video("numbers"); assert.notEqual(c.name, b.name); discardRender(c);
  fs.mkdirSync(RENDER_META, { recursive: true }); fs.writeFileSync(path.join(RENDER_META, "legacy_040.json"), "{}");
  assert.equal(reserveRender("legacy").name, "legacy_041");
  assert.throws(() => reserveRender("../escape"), /префикс/);
  assert.throws(() => discardRender({ dir: RENDERS }), /Небезопасный/);
});

test("одновременные процессы резервируют разные номера", async () => {
  const source = `import { reserveRender, discardRender } from ${JSON.stringify(new URL("../server/render-output.js", import.meta.url).href)}; const o = reserveRender("parallel"); console.log(o.name); discardRender(o);`;
  const names = await Promise.all(Array.from({ length: 6 }, () => new Promise((resolve, reject) => {
    const p = originalSpawn(process.execPath, ["--input-type=module", "-e", source], { env: { ...process.env }, windowsHide: true }); let out = "", err = "";
    p.stdout.on("data", (v) => out += v); p.stderr.on("data", (v) => err += v); p.on("error", reject);
    p.on("close", (code) => code === 0 ? resolve(out.trim()) : reject(new Error(err)));
  })));
  assert.equal(new Set(names).size, 6); assert.ok(names.every((n) => /^parallel_\d+$/.test(n)));
});

test("аварийно прерванный процесс оставляет только скрытый файл и занятую бронь", () => {
  const source = `import fs from "node:fs"; import { reserveRender } from ${JSON.stringify(new URL("../server/render-output.js", import.meta.url).href)}; const o = reserveRender("crash"); fs.writeFileSync(o.file, "недописанное видео"); console.log(JSON.stringify(o)); process.exit(77);`;
  const r = cp.spawnSync(process.execPath, ["--input-type=module", "-e", source], { env: { ...process.env }, encoding: "utf8", windowsHide: true, timeout: 6000 });
  assert.equal(r.status, 77, r.stderr); const old = JSON.parse(r.stdout.trim());
  assert.equal(fs.existsSync(old.target), false); assert.equal(fs.existsSync(old.file), true);
  const next = reserveRender("crash"); assert.notEqual(next.name, old.name); discardRender(next);
});

test("прежние индексы источников читаются для старых видео с сохранённым файлом авторов", async () => {
  const name = "render_output_legacy_" + Date.now().toString(36), legacy = path.join(ROOT, ".cache", "sources", name + ".json");
  fs.mkdirSync(path.dirname(legacy), { recursive: true });
  fs.writeFileSync(legacy, JSON.stringify([{ src: "Commons", author: "Прежний автор", license: "CC BY", page: "https://example.org/old" }]));
  try {
    fs.writeFileSync(path.join(RENDERS, name + ".sources.txt"), "старые авторы");
    const out = video("legacy_full"); assert.equal(montageSources([name + ".mp4"], out.name, RENDERS, out), true);
    await publishRender(out, {}, 5); discardRender(out);
    assert.match(fs.readFileSync(path.join(RENDERS, out.name + ".sources.txt"), "utf8"), /Прежний автор/);
  } finally { fs.rmSync(legacy, { force: true }); }
});
