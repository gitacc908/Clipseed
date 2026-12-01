// Настоящие исходники, esbuild, Webpack, проверка типов и HTTP. Кодирование/TTS заменены исполнителем.
import { test, mock, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import express from "express";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "studio-workspace-"));
const base = await import("../../server/config.js"), proc = await import("../../server/proc.js");
const jobsDir = path.join(temp, "задачи с пробелом"), publicDir = path.join(temp, "public"), musicDir = path.join(temp, "music");
for (const dir of [jobsDir, publicDir, musicDir, path.join(temp, "renders"), path.join(temp, "shots")]) fs.mkdirSync(dir);
fs.mkdirSync(path.join(publicDir, "fonts"));
fs.writeFileSync(path.join(publicDir, "fonts", "fixture.woff2"), "шрифт");
fs.writeFileSync(path.join(publicDir, "voiceover.mp3"), "старый голос"); fs.writeFileSync(path.join(publicDir, "music.mp3"), "старая музыка");
fs.writeFileSync(path.join(musicDir, "fixture.mp3"), "исходная музыка");
process.env.STUDIO_PREVIEW_ROOT = path.join(temp, "studio-preview");
mock.module(new URL("../../server/config.js", import.meta.url), { namedExports: { ...base, PORT: 3996, JOBS: jobsDir, PUBLIC: publicDir, MUSIC: musicDir, RENDERS: path.join(temp, "renders"), SHOTS: path.join(temp, "shots") } });
const calls = [];
mock.module(new URL("../../server/proc.js", import.meta.url), { namedExports: { ...proc, run: async (job, cmd, args) => {
  assert.equal(cmd, "ffmpeg"); calls.push(args); fs.writeFileSync(args.at(-1), "звук " + job.id);
} } });
const { createWorkspace, jobDir, mediaPath, syncStudioPreview, remotionConfig } = await import("../../server/workspace.js");
const { voiceStage } = await import("../../server/pipeline/voice.js");
const { propsStage } = await import("../../server/pipeline/props.js");
const { audioStage } = await import("../../server/pipeline/audio.js");
const { buildPage } = await import("../../server/pult/build.js");
const { default: router } = await import("../../server/routes/jobs.js");
const app = express(); app.use(router);
const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const http = `http://127.0.0.1:${server.address().port}`;
const snapshot = (file) => fs.existsSync(file) ? fs.readFileSync(file) : null;
const originalScene = snapshot(path.join(base.ROOT, "agent-workspace", "Scene.tsx"));
const originalVoice = snapshot(path.join(base.PUBLIC, "voiceover.mp3"));
after(async () => {
  server.closeAllConnections(); await new Promise((r) => server.close(r));
  assert.deepEqual(snapshot(path.join(base.ROOT, "agent-workspace", "Scene.tsx")), originalScene);
  assert.deepEqual(snapshot(path.join(base.PUBLIC, "voiceover.mp3")), originalVoice);
  fs.rmSync(temp, { recursive: true, force: true });
});
const scene = (name) => `import React from "react";
import { Stage, Shot } from "../src/kit";
export const Scene: React.FC = () => <Stage theme="paper"><Shot from={0} to={3}><div>${name}</div></Shot></Stage>;`;
async function prepare(id, music = "") {
  const dir = createWorkspace(id), P = { code: scene(id), text: "", theme: "paper", niche: "", fps: 30, format: "16:9", quality: "720", music, musicVolume: 0.1, durationSeconds: 3, sfx: false };
  const ctx = { dir, P, job: { id, params: P, log: [], warnings: [] }, voicePath: path.join(dir, "voiceover.mp3") };
  await voiceStage(ctx); await propsStage(ctx); await ctx.typeCheck;
  return ctx;
}
let a, b;
test("подготовка двух задач изолирует сцену, голос, музыку и диагностику, не меняя общий предпросмотр", async () => {
  [a, b] = await Promise.all([prepare("workspace_a", "fixture.mp3"), prepare("workspace_b")]);
  assert.equal(fs.readFileSync(a.sceneFile, "utf8"), scene("workspace_a")); assert.equal(fs.readFileSync(b.sceneFile, "utf8"), scene("workspace_b"));
  assert.equal(fs.readFileSync(path.join(a.publicDir, "voiceover.mp3"), "utf8"), "звук workspace_a");
  assert.equal(fs.readFileSync(path.join(b.publicDir, "voiceover.mp3"), "utf8"), "звук workspace_b");
  assert.equal(fs.readFileSync(a.musicPath, "utf8"), "исходная музыка"); assert.equal(fs.existsSync(path.join(b.publicDir, "music.mp3")), false);
  assert.equal(fs.readFileSync(path.join(publicDir, "voiceover.mp3"), "utf8"), "старый голос");
  assert.equal(fs.readFileSync(path.join(publicDir, "music.mp3"), "utf8"), "старая музыка");
  assert.equal(fs.existsSync(process.env.STUDIO_PREVIEW_ROOT), false);
  for (const ctx of [a, b]) {
    const props = JSON.parse(fs.readFileSync(ctx.propsPath)); assert.match(props.voiceFile, new RegExp(`/job-media/${ctx.job.id}/voiceover.mp3$`));
    assert.equal((await ctx.typeCheck).length, 0); assert.equal(ctx.job.children.size, 0); assert.equal(ctx.job.runs.size, 0);
    assert.equal(fs.readdirSync(ctx.dir).some((n) => n.startsWith(".types-")), false);
  }
  assert.throws(() => createWorkspace("workspace_a"), /EEXIST/); assert.throws(() => jobDir("../outside"), /Некорректный/);
});
test("пульт собирает разные исходники, импорты кита и sourcemap относятся к своей задаче", async () => {
  await Promise.all([a, b].map(async (ctx) => {
    const page = path.join(ctx.dir, "page"); await buildPage(page, JSON.parse(fs.readFileSync(ctx.propsPath)), ctx.sceneFile);
    assert.ok(fs.readFileSync(path.join(page, "app.js"), "utf8").includes(ctx.job.id));
    const map = JSON.parse(fs.readFileSync(path.join(page, "app.js.map")));
    assert.ok(map.sources.some((s) => path.resolve(page, s) === ctx.sceneFile));
    assert.equal(map.sources.some((s) => path.resolve(page, s) === path.join(base.ROOT, "agent-workspace", "Scene.tsx")), false);
  }));
});
test("запасной Remotion собирает свою Scene.tsx с теми же импортами и собственной public", { timeout: 60000 }, async () => {
  const config = remotionConfig(a.dir, a.sceneFile), out = path.join(a.dir, "remotion-bundle");
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [base.CLI_JS, "bundle", "src/index.ts", `--out-dir=${out}`, `--config=${config}`, `--public-dir=${a.publicDir}`, "--log=error"], { cwd: base.ROOT, windowsHide: true });
    let output = ""; const timer = setTimeout(() => child.kill(), 55000);
    child.stdout.on("data", (v) => output += v); child.stderr.on("data", (v) => output += v); child.on("error", reject);
    child.on("close", (status) => { clearTimeout(timer); resolve({ status, output }); });
  });
  assert.equal(result.status, 0, result.output.slice(-5000));
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((v) => v.isDirectory() ? walk(path.join(dir, v.name)) : [path.join(dir, v.name)]);
  assert.ok(walk(out).filter((f) => f.endsWith(".js")).some((f) => fs.readFileSync(f, "utf8").includes("workspace_a")));
  assert.equal(fs.readFileSync(path.join(out, "public", "voiceover.mp3"), "utf8"), "звук workspace_a");
});
test("звук собирается из снимка музыки задачи; изменение исходного файла не подменяет дорожку", async () => {
  fs.writeFileSync(path.join(musicDir, "fixture.mp3"), "музыка изменена позже");
  const bundleDir = path.join(a.dir, "audio-bundle"); fs.mkdirSync(bundleDir);
  const pc = path.join(a.dir, "piece.mp4"); fs.writeFileSync(pc, "кадры");
  await audioStage({ ...a, out: path.join(a.dir, "output.mp4"), totalFrames: 90, pieces: [{ a: 0, b: 89, file: pc }], bundleDir });
  const args = calls.find((v) => v.includes("-stream_loop")); assert.ok(args.includes(a.musicPath)); assert.equal(args.includes(path.join(musicDir, "fixture.mp3")), false);
  assert.equal(fs.readFileSync(a.musicPath, "utf8"), "исходная музыка");
});
test("HTTP выдаёт только медиа выбранной задачи, поддерживает Range и не открывает исходники/чужие пути", async () => {
  for (const ctx of [a, b]) {
    const r = await fetch(`${http}/job-media/${ctx.job.id}/voiceover.mp3`); assert.equal(r.status, 200); assert.equal(await r.text(), "звук " + ctx.job.id);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
  }
  const range = await fetch(`${http}/job-media/workspace_a/music.mp3`, { headers: { Range: "bytes=0-3" } }); assert.equal(range.status, 206);
  for (const p of ["workspace_a/Scene.tsx", "workspace_a/props.json", "workspace_a/%2e%2e%5cScene.tsx", "missing/voiceover.mp3", "../voiceover.mp3"])
    assert.equal((await fetch(`${http}/job-media/${p}`)).status, 404, p);
  const outside = path.join(temp, "outside"); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, "voiceover.mp3"), "чужой файл");
  fs.symlinkSync(outside, jobDir("outside"), process.platform === "win32" ? "junction" : "dir");
  assert.equal(mediaPath("outside", "voiceover.mp3"), null);
});
test("совместимый предпросмотр обновляется явно из снимка задачи, общие данные не участвуют в сборке", () => {
  syncStudioPreview(a); const root = process.env.STUDIO_PREVIEW_ROOT;
  assert.equal(fs.readFileSync(path.join(root, "agent-workspace", "Scene.tsx"), "utf8"), scene("workspace_a"));
  assert.equal(fs.readFileSync(path.join(root, "public", "voiceover.mp3"), "utf8"), "звук workspace_a");
  syncStudioPreview(b);
  assert.equal(fs.readFileSync(path.join(root, "agent-workspace", "Scene.tsx"), "utf8"), scene("workspace_b"));
  assert.equal(fs.readFileSync(path.join(a.publicDir, "voiceover.mp3"), "utf8"), "звук workspace_a");
});
