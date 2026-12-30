// Тесты сервера: запускается отдельная копия студии (порт 3998, свои временные папки для роликов),
// проверяются все функции окна и настоящие сборки роликов во всех стилях. Ролики пользователя не трогаются.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import { coachCode } from "../server/board/coach.js";
import { toontalesCode } from "../server/board/toontales.js";
import { MONTAGE_UP } from "../server/montage.js";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 3998;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "studio-test-"));
const RENDERS = path.join(TMP, "renders");
let server, serverLog = "";

const api = async (url, body, raw) => {
  const r = await fetch(BASE + url, body === undefined ? undefined : raw
    ? { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ...j, http: r.status };
};
async function renderAndWait(params, timeoutMs = 600000) {
  const r = await api("/api/render", { quality: "720", ...params });
  assert.ok(r.id, "задача создана: " + (r.message ?? ""));
  const t0 = Date.now();
  for (;;) {
    await new Promise((res) => setTimeout(res, 2000));
    const j = await api("/api/jobs/" + r.id);
    if (["done", "error", "cancelled"].includes(j.status)) return { ...j, id: r.id };
    if (Date.now() - t0 > timeoutMs) throw new Error("сборка не уложилась во время");
  }
}
// синтетическая «своя озвучка» под текст: тон нужной длины + тайминги слов (без интернета и TTS)
async function fakeVoice(text, extraBefore = "") {
  const paras = [extraBefore, ...text.split(/\n\s*\n/)].filter(Boolean);
  const words = [];
  let t = 0.2;
  for (const p of paras) { for (const w of p.split(/\s+/)) { words.push({ word: w, start: +t.toFixed(3), end: +(t + 0.3).toFixed(3) }); t += 0.45; } t += 1; }
  const mp3 = path.join(TMP, `voice_${words.length}.mp3`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=220:duration=${Math.ceil(t + 1)}`, "-b:a", "128k", mp3]);
  const ua = await api("/api/upload-voice?name=voice.mp3", fs.readFileSync(mp3), true);
  const ut = await api("/api/upload-voice?name=timing.json", JSON.stringify({ words }), true);
  assert.ok(ua.id && ut.id, "файлы озвучки загружены");
  return { voiceMode: "file", voiceAudio: ua.id, voiceTiming: ut.id, _words: words, _ut: ut };
}
const probe = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,r_frame_rate,width,height:format=duration", "-of", "json", file], { encoding: "utf8" }));
const fileOf = (videoUrl) => path.join(RENDERS, path.basename(videoUrl));

before(async () => {
  server = spawn(process.execPath, ["--experimental-test-module-mocks", "tests/helpers/render-server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), STUDIO_RENDERS: RENDERS, STUDIO_SHOTS: path.join(TMP, "shots"), STUDIO_JOBS: path.join(TMP, "jobs"), STUDIO_ARTWORK_CACHE: path.join(TMP, "artwork"), STUDIO_PREVIEW_ROOT: path.join(TMP, "studio-preview") }, windowsHide: true });
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE + "/api/options")).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("сервер не запустился:\n" + serverLog.slice(-2000));
});
after(() => {
  server?.kill();
  fs.rmSync(TMP, { recursive: true, force: true });
});

// ───────── окно студии ─────────
test("options: стили студии, голоса, лимит длительности", async () => {
  const o = await api("/api/options");
  assert.deepEqual(o.themes.map((t) => t.id), ["gymmotion", "gymcomic", "stickstory", "tinycinema", "atlastoons", "flatscience", "whatif", "ifyou", "inkstage", "kutzergast", "toontales", "lifearc", "chronicle", "gainscan", "gainscan2", "gainscan3", "gainscan6", "gainscan7"]);
  assert.deepEqual(o.themes.filter(t => t.contentForm === "long").map(t => t.id), ["whatif", "ifyou", "inkstage", "kutzergast", "toontales", "lifearc", "chronicle"]);
  assert.ok(o.voices.length > 5);
  assert.ok(o.maxSeconds >= 300);
});

test("Studio pages and artwork previews work without the retired Motion Lab routes", async () => {
  for (const url of ["/", "/studio/", "/toontales/"]) {
    const page = await fetch(BASE + url);
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /motion[ -]?lab/i);
  }
  for (const url of ["/motion-lab/", "/motion-lab/player.js", "/api/motion-lab/jobs", "/motion-lab/jobs/test/original.mp4"]) {
    assert.equal((await fetch(BASE + url)).status, 404, url);
  }
  assert.equal((await fetch(BASE + "/api/motion-lab/jobs/test/whatif-rehearsal", { method: "POST" })).status, 404);
  for (const url of ["gymmotion/file/dex/point", "gymcomic/file/goro/crossed", "stickstory/file/tally/hero", "gainscan/file/character/sheet"]) {
    const image = await fetch(BASE + "/api/style-assets/" + url + "/image", { method: "HEAD" });
    assert.equal(image.status, 200, url);
    assert.match(image.headers.get("content-type"), /^image\//);
  }
});

test("Cast & shots reads the published film and matching job, including older render records", async (t) => {
  const id = "saved-toon", name = "saved_toon", job = path.join(TMP, "jobs", id);
  const video = path.join(RENDERS, name + ".mp4"), meta = path.join(RENDERS, ".meta", name + ".json");
  const metric = path.join(RENDERS, ".metrics", id + ".json");
  const theme = "toontales", film = { title: "The key", cast: {}, sets: {} };
  const shots = [{ title: "Arrival", film, cues: [], views: [] }];
  const props = { jobId: id, theme, durationInSeconds: 5, segments: [{ text: "She arrived.", start: 0, end: 5 }] };
  for (const dir of [job, path.dirname(meta), path.dirname(metric)]) fs.mkdirSync(dir, { recursive: true });
  t.after(() => {
    for (const file of [job, video, meta, metric]) fs.rmSync(file, { recursive: true, force: true });
  });
  fs.copyFileSync(path.join(ROOT, "ui/examples/toontales.mp4"), video);
  fs.writeFileSync(meta, JSON.stringify({ theme, review: { status: "flagged", reason: "Check this shot." } }));
  fs.writeFileSync(metric, JSON.stringify({ kind: "render", status: "done", taskId: id, context: { theme, output: name } }));
  fs.writeFileSync(path.join(job, "Scene.tsx"), toontalesCode(shots));
  fs.writeFileSync(path.join(job, "props.json"), JSON.stringify(props));
  const route = "/api/toontales/films/" + id;
  const info = await api(route);
  assert.equal(info.http, 200);
  assert.equal(info.title, film.title);
  assert.equal(info.video, "/renders/" + name + ".mp4");
  const first = await fetch(BASE + info.video, { headers: { Range: "bytes=0-31" } });
  assert.equal(first.status, 206);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), fs.readFileSync(video).subarray(0, 32));
  assert.deepEqual(await (await fetch(BASE + route + "/board")).json(), shots);
  const history = await (await fetch(BASE + "/api/history")).json();
  assert.equal(history.find(r => r.jobId === id)?.review.reason, "Check this shot.");
  fs.writeFileSync(path.join(job, "props.json"), JSON.stringify({ ...props, jobId: "other" }));
  assert.equal((await api(route)).http, 400);
});

test("assets: списки персонажей, фонов, клипартов", async () => {
  const a = await api("/api/assets");
  for (const k of ["characters", "clipart", "backgrounds", "people"]) assert.ok(Array.isArray(a[k]), k);
  assert.ok(a.characters.every(name => typeof name === "string"));
});

test("инструкция для ИИ: своя для каждого стиля", async () => {
  const { themes } = await api("/api/options");
  for (const { id, label } of themes) {
    const response = await fetch(`${BASE}/api/agent-guide?theme=${id}`);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).startsWith("# " + label));
    for (const extension of ["jpg", "mp4"]) {
      assert.equal((await fetch(`${BASE}/examples/${id}.${extension}`, { method: "HEAD" })).status, 200);
    }
  }
  const retired = { theme: "paper", niche: "finance", text: "A test", code: "import React from 'react'; export const Scene = () => null;" };
  assert.equal((await fetch(BASE + "/api/agent-guide?theme=paper&niche=finance")).status, 400);
  for (const endpoint of ["/api/render", "/api/update-code", "/api/claude/write", "/api/claude/auto", "/api/plot"]) {
    assert.equal((await api(endpoint, retired)).http, 400, endpoint);
  }
});

test("материалы: миниатюра фона, исходник персонажа, вырезанный клипарт", async () => {
  const a = await api("/api/assets");
  if (a.backgrounds.length) assert.equal((await fetch(`${BASE}/thumb/backgrounds/${a.backgrounds[0]}`)).status, 200);
  for (const name of a.characters.slice(0, 1)) {
    assert.equal((await fetch(`${BASE}/character/${encodeURIComponent(name)}/source`)).status, 200);
    assert.equal((await fetch(`${BASE}/character/${encodeURIComponent(name)}/rig.json`)).status, 200);
  }
  if (a.clipart.length) assert.equal((await fetch(`${BASE}/clipart/${a.clipart[0]}`)).status, 200);
  assert.equal((await fetch(`${BASE}/character/nobody/rig.json`)).status, 404);
});

// ───────── проверки входных данных ─────────
test("сборка без кода — понятная ошибка", async () => {
  const r = await api("/api/render", { text: "Hello there." });
  assert.equal(r.http, 400);
  assert.match(r.message, /код сцены/i);
});

test("своя озвучка без файлов — понятная ошибка", async () => {
  const r = await api("/api/render", { code: "import x from 'y'; export const Scene = () => null;", text: "Hi.", voiceMode: "file" });
  assert.equal(r.http, 400);
  // тайминги необязательны (студия распознает слова сама) — просит только озвучку
  assert.match(r.message, /озвучку \(mp3\)/);
});

test("загрузка: не тайминги и не звук — отказ", async () => {
  const bad = await fetch(`${BASE}/api/upload-voice?name=bad.json`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: '{"x":1}' });
  assert.equal(bad.status, 400);
  const txt = await fetch(`${BASE}/api/upload-voice?name=notes.txt`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: "hello" });
  assert.equal(txt.status, 400);
});

// ───────── настоящие сборки ─────────
const TEXT = "The first plate is on.\n\nAt the end record the load.";
const gym = coachCode("gymmotion", [
  { kind: "title", headline: "The first plate", pose: "point", cue: "plate" },
  { kind: "pose", headline: "Record the load", pose: "squat", cue: "load" },
]);

test("Gym Motion: сборка с голосом студии — видео, звук, имя, контактный лист", { timeout: 600000 }, async (t) => {
  const j = await renderAndWait({ code: gym, text: TEXT, theme: "gymmotion", voiceMode: "tts", voice: "en-US-AndrewNeural" });
  if (j.status === "error" && /403|speech\.platform|генерации речи/.test(j.error ?? "")) return t.skip("бесплатный TTS (edge-tts) сейчас недоступен — 403 от Microsoft");
  assert.equal(j.status, "done", j.error ?? "");
  assert.match(j.videoUrl, /gymmotion_\d{3}\.mp4$/);
  const p = probe(fileOf(j.videoUrl));
  assert.ok(p.streams.some((s) => s.codec_type === "audio"), "есть звук");
  assert.equal(p.streams.find((s) => s.codec_type === "video").r_frame_rate, "30/1");
  assert.ok(Math.abs(Number(p.format.duration) - j.duration) < 0.5, "длина = расчётной");
  assert.ok(j.sheetUrl, "контактный лист");
});

test("повторная сборка того же текста берёт прошлую озвучку; номер ролика растёт", { timeout: 600000 }, async (t) => {
  const j = await renderAndWait({ code: gym, text: TEXT, theme: "gymmotion", voiceMode: "tts", voice: "en-US-AndrewNeural" });
  if (j.status === "error" && /403|speech\.platform|генерации речи/.test(j.error ?? "")) return t.skip("бесплатный TTS недоступен");
  assert.equal(j.status, "done", j.error ?? "");
  assert.match(j.videoUrl, /gymmotion_\d{3}\.mp4$/);
  assert.ok(j.log.some((l) => /из прошлого раза/.test(l)), "озвучка не делалась заново");
});

test("своя озвучка: часть из общего файла, 60 кадров", { timeout: 600000 }, async () => {
  // «общая озвучка» 14 с: три абзаца; в таймингах — три абзаца, сборка — только второй и третий
  const paras = ["First we talk about breakfast in the morning.", ...TEXT.split("\n\n")];
  const words = [];
  let t = 0.2;
  for (const p of paras) { for (const w of p.split(" ")) { words.push({ word: w, start: +t.toFixed(3), end: +(t + 0.3).toFixed(3) }); t += 0.45; } t += 1; }
  const mp3 = path.join(TMP, "voice.mp3");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=220:duration=${Math.ceil(t + 1)}`, "-b:a", "128k", mp3]);
  const ua = await api("/api/upload-voice?name=voice.mp3", fs.readFileSync(mp3), true);
  const ut = await api("/api/upload-voice?name=timing.json", JSON.stringify({ words }), true);
  assert.ok(ua.id && ut.id, "файлы загружены");
  assert.equal(ut.words, words.length);
  const j = await renderAndWait({ code: gym, text: TEXT, theme: "gymmotion", voiceMode: "file", voiceAudio: ua.id, voiceTiming: ut.id, fps: 60 });
  assert.equal(j.status, "done", j.error ?? "");
  const line = j.log.find((l) => /Своя озвучка/.test(l));
  assert.ok(line && /часть/.test(line), "найдена часть: " + line);
  const p = probe(fileOf(j.videoUrl));
  assert.equal(p.streams.find((s) => s.codec_type === "video").r_frame_rate, "60/1");
  // длина = отрезок двух абзацев + паузы студии, а не весь файл
  const partLen = words.at(-1).end - words.find((w) => w.word === "The").start;
  assert.ok(Number(p.format.duration) < partLen + 3, "взят только отрезок части");
  // The shot transition markers reach the audio mixer.
  const snd = j.log.find((l) => /🔊/.test(l)) ?? "";
  assert.match(snd, /Звуки: [1-9]\d* эффектов/, "звуковые эффекты: " + snd);
});

test("звуковые эффекты выключены — меток в сборке нет", { timeout: 600000 }, async () => {
  const fv = await fakeVoice(TEXT);
  const j = await renderAndWait({ code: gym, text: TEXT, theme: "gymmotion", ...fv, sfx: "off" });
  assert.equal(j.status, "done", j.error ?? "");
  assert.ok(!j.log.some((l) => /🔊/.test(l)), "без звуков");
  const row = (await (await fetch(BASE + "/api/history")).json()).find(r => r.jobId === j.id);
  assert.equal(row.style, "gymmotion");
  assert.equal(row.name, path.basename(j.videoUrl));
  assert.equal(row.url, j.videoUrl);
});

test("своя озвучка: текст не из этой озвучки — сборка останавливается с понятной причиной", { timeout: 120000 }, async () => {
  const words = "Completely unrelated sentence about the ocean".split(" ").map((w, i) => ({ word: w, start: i * 0.4, end: i * 0.4 + 0.3 }));
  const ut = await api("/api/upload-voice?name=other.json", JSON.stringify({ words }), true);
  const mp3 = path.join(TMP, "voice.mp3");
  const ua = await api("/api/upload-voice?name=voice.mp3", fs.readFileSync(mp3), true);
  const j = await renderAndWait({ code: gym, text: TEXT, theme: "gymmotion", voiceMode: "file", voiceAudio: ua.id, voiceTiming: ut.id });
  assert.equal(j.status, "error");
  assert.match(j.error, /Своя озвучка/);
});

test("Gym Comic renders the supplied narration with its registered coach", { timeout: 600000 }, async () => {
  const params = { theme: "gymcomic", text: "Stand tall." };
  const code = coachCode(params.theme, [{ layout: "splash", art: ["point"], bubble: "Stand tall!", cue: "tall" }]);
  const j = await renderAndWait({ ...params, code, ...(await fakeVoice(params.text)) });
  assert.equal(j.status, "done", j.error ?? "");
  assert.match(j.videoUrl, /gymcomic_001\.mp4$/);
  assert.ok(probe(fileOf(j.videoUrl)).streams.some(stream => stream.codec_type === "audio"));
  const row = (await (await fetch(BASE + "/api/history")).json()).find(r => r.jobId === j.id);
  assert.equal(row.name, path.basename(j.videoUrl));
  assert.equal(row.style, "gymcomic");
  const props = JSON.parse(fs.readFileSync(path.join(TMP, "jobs", j.id, "props.json"), "utf8"));
  assert.equal(props.coach.id, "goro");
});

test("удаление ролика: только .mp4 из папки с видео, чужие пути — отказ", async () => {
  for (const name of ["../server.js", "nope.mp4", "package.json"]) {
    const r = await fetch(`${BASE}/api/delete-render`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    assert.equal(r.status, 400, name);
  }
  assert.ok(fs.existsSync(path.join(ROOT, "server.js")));
});

test("история: все собранные ролики в списке", async () => {
  const h = await api("/api/history");
  const list = Array.isArray(h) ? h : Object.values(h).filter((x) => x && x.name);
  const names = list.map((x) => x.name);
  const onDisk = fs.readdirSync(RENDERS).filter((f) => f.endsWith(".mp4"));
  assert.ok(onDisk.length >= 3, "собрано не меньше трёх роликов");
  for (const n of onDisk) assert.ok(names.includes(n), n);
});

test("склейка: две части + перетащенный файл — один ролик, паузы на стыках короче", { timeout: 600000 }, async (t) => {
  const parts = fs.readdirSync(RENDERS).filter((f) => /^gymmotion_\d{3}\.mp4$/.test(f)).sort().slice(0, 2);
  assert.equal(parts.length, 2, "есть две собранные части");
  assert.ok(fs.existsSync(path.join(RENDERS, ".meta", parts[0].replace(".mp4", ".json"))), "сборка записала сведения о паузах");
  const dur = (f) => Number(probe(f).format.duration);
  // «перетащенный» файл не из папки renders: 2 с картинки без звука
  const extra = path.join(TMP, "outside.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=red:s=1280x720:r=25:d=2", "-pix_fmt", "yuv420p", extra]);
  const up = await (await fetch(`${BASE}/api/montage-upload?name=outside.mp4`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: fs.readFileSync(extra) })).json();
  assert.match(up.ref, /^up:[a-z0-9]+\.mp4$/);
  t.after(() => fs.rmSync(path.join(MONTAGE_UP, up.ref.slice(3)), { force: true }));
  const info = await api(`/api/clipinfo?ref=${encodeURIComponent(up.ref)}`);
  assert.ok(Math.abs(info.duration - 2) < 0.2);
  const r = await api("/api/montage", { refs: [...parts, up.ref], trim: true });
  let j;
  for (;;) {
    await new Promise((res) => setTimeout(res, 1500));
    j = await api(`/api/montage/${r.id}`);
    if (j.status !== "running") break;
  }
  assert.equal(j.status, "done", j.error ?? "");
  const out = path.join(RENDERS, path.basename(j.url));
  const p = probe(out);
  assert.ok(p.streams.some((x) => x.codec_type === "audio"), "есть звук");
  const sum = dur(path.join(RENDERS, parts[0])) + dur(path.join(RENDERS, parts[1])) + 2;
  const got = Number(p.format.duration);
  assert.ok(got < sum - 0.2 && got > sum - 2.5, `паузы на стыках укорочены: ${got.toFixed(2)} из ${sum.toFixed(2)}`);
  const bad = await fetch(`${BASE}/api/montage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refs: [parts[0]] }) });
  assert.equal(bad.status, 400, "одна часть — не склейка");
});
