// Toon Tales in Studio: the cast, sets and shots of a finished film, and one shot made again without staging the others.
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RENDERS, ROOT, UI } from "../config.js";
import { fail } from "../util.js";
import { DEMO } from "../demo.js";
import { publishedSheet, representativeFrames } from "../lifearc/review.js";
import { rehearse } from "../lifearc/rehearsal.js";
import { inspectScene } from "../board/inspect.js";
import { renderIndex } from "../render-history.js";
import { checkedFile, workspaceRoot } from "../workspace.js";
import { splitText } from "../pipeline/segments.js";
import { openToonStage, previewPage } from "../toontales-stage.js";
import { restageShot, toonData, toontalesCode, validateToonTales } from "../board/toontales.js";
import { askClaude, getModelChoice } from "../claude.js";
import { reviseAsset } from "../lifearc/design.js";
import { restoreLife } from "../lifearc/art.js";
import { newTask, runTask, writeView } from "../writer.js";
import { SIZES, ANGLES, MOODS, scenesOf, timeToon } from "../../shared/toontales.ts";

const router = express.Router(), CACHE = path.join(ROOT, ".cache", "toontales-pictures"), DAYS = 30; export default router;
const local = (fn) => async (req, res) => { if (DEMO) return res.status(403).json({ message: "This page is available in the local Studio." }); try { await fn(req, res); } catch (e) { if (!res.headersSent) fail(res, e, e.code === "ENOENT" ? 404 : e.status || 400); } };
router.get(["/toontales", "/toontales/"], (_req, res) => res.sendFile("toontales/index.html", { root: UI }));

// Each thumbnail opens the same storyboard. Parse the TSX once, then give each
// request its own shot data so draft edits cannot change the published film.
let lastBoard;
function savedShots(root, style) {
  const code = fs.readFileSync(checkedFile(root, "Scene.tsx"), "utf8");
  if (lastBoard?.style === style && lastBoard.code === code) return JSON.parse(lastBoard.shots);
  const scene = inspectScene(code, style);
  if (scene.kind !== "storyboard" || !scene.shots[0]?.film) throw Error("This film has no saved storyboard.");
  lastBoard = { style, code, shots: JSON.stringify(scene.shots) };
  return scene.shots;
}

function filmOf(id) {
  const root = workspaceRoot(id);
  const render = [...renderIndex().values()].find(r => r.jobId === id);
  if (!render || !["toontales", "lifearc"].includes(render.style)) throw Error("Choose a Toon Tales or Life Arc film.");
  const read = (name) => { try { return JSON.parse(fs.readFileSync(checkedFile(root, name), "utf8")); } catch { return null; } };
  const props = read("props.json");
  if (props?.jobId !== id || props.theme !== render.style) throw Error("The workspace does not match this render.");
  const m = { ...render, props, shots: savedShots(root, render.style), file: checkedFile(RENDERS, render.name) };
  if (m.style === "lifearc") restoreLife(m.shots[0].film, (relative) => checkedFile(root, relative));
  return { m, film: m.shots[0].film, request: read("toontales-request.json"), check: read("toontales-check.json"), data: { shots: m.shots, segments: m.props.segments, duration: m.props.durationInSeconds } };
}
// Serialize gallery work on one drawing page while requests overlap.
// Frames from the published video need only a decoder and can run alongside it.
let line = Promise.resolve(), decoder = Promise.resolve(), drawing, waiting = 0, cleaned = 0;
async function picture(key, draw, original = false) {
  fs.mkdirSync(CACHE, { recursive: true });
  const engine = original ? null : await previewPage();
  const id = crypto.createHash("sha1").update(engine?.revision ?? "").update(JSON.stringify(key)).digest("hex").slice(0, 24);
  const file = path.join(CACHE, id + ".jpg");
  if (fs.existsSync(file)) return file;
  if (!original) waiting++;
  const turn = (original ? decoder : line).then(async () => {
    const part = file + ".part.jpg";
    try {
      if (fs.existsSync(file)) return;
      if (Date.now() - cleaned > 864e5) {
        cleaned = Date.now();
        for (const f of fs.readdirSync(CACHE)) {
          const target = path.join(CACHE, f);
          if (cleaned - fs.statSync(target).mtimeMs > DAYS * 864e5) fs.rmSync(target, { force: true });
        }
      }
      if (!original && drawing && drawing.script !== engine.script) {
        const old = drawing;
        drawing = null;
        await old.close();
      }
      if (!original) drawing ??= await openToonStage({ workers: 1, page: engine });
      await draw(original ? null : drawing, part);
      fs.renameSync(part, file);
    } finally {
      fs.rmSync(part, { force: true });
      if (!original && --waiting === 0 && drawing) {
        const page = drawing;
        drawing = null;
        await page.close();
      }
    }
  });
  if (original) decoder = turn.catch(() => {});
  else line = turn.catch(() => {});
  await turn;
  return file;
}
const shotPicture = (data, n) => picture(["shot", data, n], async (stage, file) => { const { cuts } = await stage.inspect(data, scenesOf(data.shots).find((g) => g.includes(n))); await stage.sheet(file, data, cuts.filter((c) => c.shot === n).map((c) => c.t + c.d * 0.6).slice(0, 12), 4, 440); });

router.get("/api/toontales/films", local((req, res) => { res.set("Cache-Control", "no-store").json([...renderIndex().values()].filter((r) => r.style === (req.query.style === "lifearc" ? "lifearc" : "toontales")).reverse().map(({ name, jobId }) => ({ name, jobId }))); }));
router.get("/api/toontales/films/:id", local((req, res) => {
  const { m, film, request, check, data } = filmOf(req.params.id);
  const timed = film.life && timeToon(data.shots, data.segments, data.duration);
  res.set("Cache-Control", "no-store").json({ style: m.style, name: m.name, title: film.title, motif: film.motif, video: "/renders/" + m.name, canRemake: !!request, sizes: SIZES, angles: ANGLES, code: toontalesCode(data.shots), text: request?.text ?? data.segments.map((s) => s.text).join("\n\n"),
    cast: Object.entries(film.cast).map(([id, c]) => ({ id, species: c.ink?.identity ?? c.species, age: c.age, voice: c.voice?.name })), sets: Object.keys(film.sets),
    ...(film.life ? { moods: MOODS, models: Object.entries(film.props).filter(([, p]) => p.parts).map(([id, p]) => ({ id, description: p.model, parts: p.parts.length, joints: Object.keys(p.joints ?? {}) })),
      locations: Object.fromEntries(Object.entries(film.sets).map(([id, q]) => [id, q.scenery])) } : {}),
    shots: data.shots.map((s, i) => ({ title: s.title, chapter: s.chapter,
      ...(film.life ? { marks: timed[i].at, keepViews: !!s.keepViews, cuts: (check?.cuts ?? []).filter((c) => c.shot === i).map(({ t, d, view, auto, study, graphic }) => ({ t, d, view, auto, study, graphic: graphic?.box ? graphic.kind : undefined })) } : {}),
      text: data.segments[i]?.text, story: s.story, set: s.set, start: data.segments[i]?.start, views: s.views, cues: Object.fromEntries(s.cues.map((c) => [c.id, c.phrase])), notes: (check?.problems ?? []).filter((p) => p.shot === i).map((p) => p.text) })) });
}));
router.get("/api/toontales/films/:id/cast.jpg", local(async (req, res) => { const { film } = filmOf(req.params.id); res.sendFile(await picture(["cast", film.life ? 2 : 0, film.cast], (s, f) => s.gallery(f, film, "cast"))); }));
router.get("/api/toontales/films/:id/models/:model.jpg", local(async (req, res) => {
  const { film } = filmOf(req.params.id), id = req.params.model;
  if (!film.life || !Object.hasOwn(film.props, id) || !film.props[id].parts) return res.sendStatus(404);
  res.sendFile(await picture(["model", id, film.props[id]], (s, f) => s.gallery(f, film, "model", id)));
}));
router.get("/api/toontales/films/:id/sets/:set.jpg", local(async (req, res) => { const { film } = filmOf(req.params.id), id = req.params.set; if (!Object.hasOwn(film.sets, id)) return res.sendStatus(404); res.sendFile(await picture(["set", id, film], (s, f) => s.gallery(f, film, "set", id))); }));
router.get("/api/toontales/films/:id/shots/:n.jpg", local(async (req, res) => {
  const { data, m, check } = filmOf(req.params.id), n = Number(req.params.n);
  if (!data.shots[n]) return res.sendStatus(404);
  const frames = m.style === "lifearc" ? representativeFrames((check?.cuts ?? []).filter((v) => v.shot === n)) : [];
  if (!frames.length) return res.sendFile(await shotPicture(data, n));
  res.sendFile(await picture(["published", m.jobId, frames], (_, file) => publishedSheet(file, m.file, frames), true));
}));

/** The page's current storyboard: the film's own shots, or the ones it has changed since. */
function current(id, code, shots) { const f = filmOf(id), lines = splitText(f.request?.text ?? f.data.segments.map((s) => s.text).join("\n\n"), true); return { ...f, lines, data: { ...f.data, shots: Array.isArray(shots) ? validateToonTales(shots, lines) : f.data.shots } }; }
router.post("/api/toontales/films/:id/picture", local(async (req, res) => {
  const { data, m } = current(req.params.id, null, req.body?.shots);
  const { what, which } = req.body ?? {}, n = Number(req.body?.shot);
  if (what && m.style === "lifearc") {
    const film = data.shots[0].film;
    const model = ["operation", "model"].includes(what);
    if (!film.life || !(model ? Object.hasOwn(film.props, which) && film.props[which]?.parts :
      what === "set" && Object.hasOwn(film.sets, which))) return res.sendStatus(404);
    const key = [what, which, model ? film.props[which] : film];
    return res.sendFile(await picture(key, (s, file) => s.gallery(file, film, what, which)));
  }
  if (!data.shots[n]) return res.sendStatus(404);
  res.sendFile(await shotPicture(data, n));
}));

// Queue with the gallery so a row of thumbnails and a take do not
// compete for the GPU. The temporary movie lives until the last byte.
router.post("/api/toontales/films/:id/take", local(async (req, res) => {
  const shot = req.body?.shot;
  if (!Number.isInteger(shot) || shot < 0) return res.sendStatus(404);
  const film = current(req.params.id, null, req.body?.shots);
  if (film.m.style !== "lifearc" || !film.data.shots[shot]) return res.sendStatus(404);
  const job = { id: "take-" + crypto.randomUUID() };
  res.once("close", () => { job.cancelled = true; });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-take-"));
  try {
    const turn = line.then(() => rehearse(film, shot, dir, job));
    line = turn.catch(() => {});
    const { file, from, count, notes, voiced } = await turn;
    if (job.cancelled) return;
    const info = { from, count, voiced, notes: notes.slice(0, 5).map((s) => s.slice(0, 120)) };
    res.set("Cache-Control", "no-store").set("X-Clipseed-Take", encodeURIComponent(JSON.stringify(info)));
    await new Promise((resolve, reject) => res.sendFile(file, (e) => e ? reject(e) : resolve()));
  } finally {
    fs.rmSync(dir, { force: true, recursive: true });
  }
}));

router.post("/api/toontales/films/:id/asset", local((req, res) => {
  const { data, m, lines } = current(req.params.id, null, req.body?.shots);
  const { kind, which, notes } = req.body ?? {}, film = data.shots[0].film;
  if (m.style !== "lifearc" || !film.life || typeof which !== "string" ||
      (kind === "model" ? !Object.hasOwn(film.props, which) || !film.props[which]?.parts :
        kind !== "set" || !Object.hasOwn(film.sets, which))) return res.sendStatus(404);
  if (typeof notes !== "string" || !notes.trim()) throw Error("Describe one change to the artwork.");
  const { task } = newTask("write", () => "");
  task.previewContext = { theme: "lifearc", text: notes.slice(0, 200) };
  task.stage = (kind === "model" ? "Sculpting " : "Repainting ") + which;
  res.json(writeView(runTask(task, async () => {
    const say = async (request) => {
      const result = await askClaude(request, task, () => {}, {
        needsClaude: true, ...(getModelChoice() === "codex" ? { use: "opus" } : {}),
      });
      task.model = result.model;
      return result.text;
    };
    const collection = kind === "set" ? film.sets : film.props;
    collection[which] = await reviseAsset(film, kind, which, notes, task, say, undefined, data.shots);
    const shots = validateToonTales(data.shots, lines);
    Object.assign(task, { code: toontalesCode(shots), stage: "Ready for review" });
  })));
}));
router.get("/api/toontales/films/:id/board", local((req, res) => { res.set("Cache-Control", "no-store").json(filmOf(req.params.id).data.shots); }));
router.post("/api/toontales/films/:id/shots/:n", local((req, res) => {
  const n = Number(req.params.n), notes = String(req.body?.notes ?? "").trim().slice(0, 1500), { data, lines } = current(req.params.id, null, req.body?.shots); if (!data.shots[n]) throw Error("There is no such shot."); if (!notes) throw Error("Say what should change in this shot.");
  const { task } = newTask("write", () => ""); task.previewContext = { theme: data.shots[0].film.life ? "lifearc" : "toontales", text: lines[n].slice(0, 200) }; task.stage = `Staging shot ${n + 1} again`;
  res.json(writeView(runTask(task, async () => { const r = await restageShot({ ...data, lines }, n, notes, task); Object.assign(task, { code: toontalesCode(r.shots), text: lines.join("\n\n"), stage: "Done" }); })));
}));
/** The render request for a changed storyboard. The page sends it to /api/render, so the film is made, checked and published like any other. */
router.post("/api/toontales/films/:id/request", local((req, res) => { const { data, request, lines } = current(req.params.id, null, req.body?.shots); if (!request) throw Error("This film was made before single shots could be changed."); res.json({ ...request, text: lines.join("\n\n"), theme: data.shots[0].film.life ? "lifearc" : "toontales", format: "16:9", fps: 24, fromTopic: false, plotMode: "off", code: toontalesCode(data.shots) }); }));
