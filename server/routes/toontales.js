// Toon Tales in Studio: the cast, sets and shots of a finished film, and one shot made again without staging the others.
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT, UI } from "../config.js";
import { fail } from "../util.js";
import { DEMO } from "../demo.js";
import { checkedFile, moment, renderIndex, workspaceRoot } from "../motion-lab/moments.js";
import { splitText } from "../pipeline/segments.js";
import { openToonStage } from "../toontales-stage.js";
import { restageShot, toonData, toontalesCode, validateToonTales } from "../board/toontales.js";
import { newTask, runTask, writeView } from "../writer.js";
import { SIZES, ANGLES, scenesOf } from "../../shared/toontales.ts";

const router = express.Router(), CACHE = path.join(ROOT, ".cache", "toontales-pictures"), DAYS = 30; export default router;
const local = (fn) => async (req, res) => { if (DEMO) return res.status(403).json({ message: "This page is available in the local Studio." }); try { await fn(req, res); } catch (e) { if (!res.headersSent) fail(res, e, e.code === "ENOENT" ? 404 : e.status || 400); } };
router.get(["/toontales", "/toontales/"], (_req, res) => res.sendFile("toontales/index.html", { root: UI }));

function filmOf(id) {
  const m = moment(id); if (m.style !== "toontales" || m.kind !== "storyboard") throw Error("This is not a Toon Tales film."); const root = workspaceRoot(id), read = (name) => { try { return JSON.parse(fs.readFileSync(checkedFile(root, name), "utf8")); } catch { return null; } };
  return { m, film: m.shots[0].film, request: read("toontales-request.json"), check: read("toontales-check.json"), data: { shots: m.shots, segments: m.props.segments, duration: m.props.durationInSeconds } };
}
// Pictures are drawn one request at a time: a page asks for a dozen at once and the graphics card may be busy with a film.
let line = Promise.resolve();
async function picture(key, draw) {
  fs.mkdirSync(CACHE, { recursive: true }); const file = path.join(CACHE, crypto.createHash("sha1").update(JSON.stringify(key)).digest("hex").slice(0, 24) + ".jpg"); if (fs.existsSync(file)) return file;
  const turn = line.then(async () => { if (fs.existsSync(file)) return; for (const f of fs.readdirSync(CACHE)) if (Date.now() - fs.statSync(path.join(CACHE, f)).mtimeMs > DAYS * 864e5) fs.rmSync(path.join(CACHE, f), { force: true }); const part = file + ".part.jpg", stage = await openToonStage({ workers: 1 }); try { await draw(stage, part); fs.renameSync(part, file); } finally { await stage.close(); } });
  line = turn.catch(() => {}); await turn; return file;
}
const shotPicture = (data, n) => picture(["shot", data, n], async (stage, file) => { const { cuts } = await stage.inspect(data, scenesOf(data.shots).find((g) => g.includes(n))); await stage.sheet(file, data, cuts.filter((c) => c.shot === n).map((c) => c.t + c.d * 0.6).slice(0, 12), 4, 440); });

router.get("/api/toontales/films", local((_req, res) => { res.set("Cache-Control", "no-store").json([...renderIndex().values()].filter((r) => r.style === "toontales").reverse().map(({ name, jobId }) => ({ name, jobId }))); }));
router.get("/api/toontales/films/:id", local((req, res) => {
  const { m, film, request, check, data } = filmOf(req.params.id);
  res.set("Cache-Control", "no-store").json({ name: m.name, title: film.title, motif: film.motif, video: m.originalUrl, canRemake: !!request, sizes: SIZES, angles: ANGLES, code: toontalesCode(data.shots), text: request?.text ?? data.segments.map((s) => s.text).join("\n\n"),
    cast: Object.entries(film.cast).map(([id, c]) => ({ id, species: c.species, age: c.age, voice: c.voice?.name })), sets: Object.keys(film.sets),
    shots: data.shots.map((s, i) => ({ title: s.title, text: data.segments[i]?.text, story: s.story, set: s.set, start: data.segments[i]?.start, views: s.views, cues: Object.fromEntries(s.cues.map((c) => [c.id, c.phrase])), notes: (check?.problems ?? []).filter((p) => p.shot === i).map((p) => p.text) })) });
}));
router.get("/api/toontales/films/:id/cast.jpg", local(async (req, res) => { const { film } = filmOf(req.params.id); res.sendFile(await picture(["cast", film.cast], (s, f) => s.gallery(f, film, "cast"))); }));
router.get("/api/toontales/films/:id/sets/:set.jpg", local(async (req, res) => { const { film } = filmOf(req.params.id), id = req.params.set; if (!Object.hasOwn(film.sets, id)) return res.sendStatus(404); res.sendFile(await picture(["set", id, film], (s, f) => s.gallery(f, film, "set", id))); }));
router.get("/api/toontales/films/:id/shots/:n.jpg", local(async (req, res) => { const { data } = filmOf(req.params.id), n = Number(req.params.n); if (!data.shots[n]) return res.sendStatus(404); res.sendFile(await shotPicture(data, n)); }));

/** The page's current storyboard: the film's own shots, or the ones it has changed since. */
function current(id, code, shots) { const f = filmOf(id), lines = splitText(f.request?.text ?? f.data.segments.map((s) => s.text).join("\n\n"), true); return { ...f, lines, data: { ...f.data, shots: Array.isArray(shots) ? validateToonTales(shots, lines) : f.data.shots } }; }
router.post("/api/toontales/films/:id/picture", local(async (req, res) => { const { data } = current(req.params.id, null, req.body?.shots), n = Number(req.body?.shot); if (!data.shots[n]) throw Error("There is no such shot."); res.sendFile(await shotPicture(data, n)); }));
router.get("/api/toontales/films/:id/board", local((req, res) => { res.set("Cache-Control", "no-store").json(filmOf(req.params.id).data.shots); }));
router.post("/api/toontales/films/:id/shots/:n", local((req, res) => {
  const n = Number(req.params.n), notes = String(req.body?.notes ?? "").trim().slice(0, 1500), { data, lines } = current(req.params.id, null, req.body?.shots); if (!data.shots[n]) throw Error("There is no such shot."); if (!notes) throw Error("Say what should change in this shot.");
  const { task } = newTask("write", () => ""); task.previewContext = { theme: "toontales", text: lines[n].slice(0, 200) }; task.stage = `Staging shot ${n + 1} again`;
  res.json(writeView(runTask(task, async () => { const r = await restageShot({ ...data, lines }, n, notes, task); Object.assign(task, { code: toontalesCode(r.shots), text: lines.join("\n\n"), stage: "Done" }); })));
}));
/** The render request for a changed storyboard. The page sends it to /api/render, so the film is made, checked and published like any other. */
router.post("/api/toontales/films/:id/request", local((req, res) => { const { data, request, lines } = current(req.params.id, null, req.body?.shots); if (!request) throw Error("This film was made before single shots could be changed."); res.json({ ...request, text: lines.join("\n\n"), theme: "toontales", format: "16:9", fps: 24, fromTopic: false, plotMode: "off", code: toontalesCode(data.shots) }); }));
