import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import * as K from "../shared/toontales.ts";
import { readFilm, readStaging, settleCameras, toontalesCode, toonSound, validateToonTales } from "../server/board/toontales.js";
import { inspectScene } from "../server/board/inspect.js";
import { mouthOf, toonPieces } from "../server/pipeline/toon-frames.js";
import { spokenTurns, performanceWords } from "../server/toontales-voice.js";
import { requestStyle } from "../server/styles.js";
import { maxSeconds } from "../server/config.js";
import { spokenLength, writerGuide } from "../server/topic-narration.js";

const lines = ["Grandpa's clock stopped, and Lia held the key.", "She hid it. “I didn't touch it!”"];
const answer = { title: "The Key", motif: "a key", cast: { lia: { species: "person", age: 8, gender: "female", voice: { gender: "female", age: "child", feel: "quick", search: ["kid"] } } }, sets: { shop: { kit: "shop" } }, props: { key: { kit: K.ITEM_NAMES.includes("key") ? "key" : K.ITEM_NAMES[0] } }, paragraphs: [{ says: [], set: "shop", beat: "Lia looks at the clock." }, { says: ["lia"], set: "shop", beat: "She hides the key." }] };
const words = (l, a) => l.split(/\s+/).map((w, i) => ({ w, start: a + i * 0.4, end: a + i * 0.4 + 0.3 }));
const segments = lines.map((text, i) => ({ text, start: i * 5, end: i * 5 + 4, words: words(text, i * 5 + 0.2) }));
const staged = { shots: [{ title: "Stopped", cues: [{ id: "key", phrase: "the key" }], cast: [{ who: "lia", at: "center", holds: "key" }], acts: [{ on: "start", who: "lia", do: "think" }], views: [{ on: "start", size: "wide", of: ["all"] }, { on: "key", size: "close", of: ["lia"] }] }, { title: "Hidden", cues: [{ id: "hid", phrase: "hid it" }], cast: [], acts: [{ on: "hid", who: "lia", do: "think" }], views: [{ on: "start", size: "medium", of: ["lia"] }] }] };
const context = () => { const { film, sheet } = readFilm(answer, lines); return { film, sheet, lines, segments, duration: 11, maps: { shop: { spots: { center: { x: 0, z: 0 } }, tops: [], uses: [] } } }; };
const board = () => { const ctx = context(), { shots } = readStaging(staged, ctx, [0, 1]); return shots.map((s, i) => (i ? s : { ...s, film: ctx.film })); };

test("Toon Tales is a 24 fps landscape long form of 1 to 20 minutes", () => {
  const style = requestStyle("toontales"); assert.deepEqual([style.format, style.fps, style.contentForm, style.minSeconds], ["16:9", 24, "long", 60]); assert.equal(maxSeconds("toontales"), 1200);
  const n = spokenLength({ theme: "toontales" }); assert.ok(n.min < n.target && n.target < n.max && n.minBeats <= n.maxBeats); assert.match(writerGuide({ theme: "toontales" }), /quot/i);
});
test("the film sheet needs a speaker for every quoted line and known places", () => {
  assert.equal(readFilm(answer, lines).sheet[1].says[0], "lia");
  const bad = structuredClone(answer); bad.paragraphs[1].says = []; assert.throws(() => readFilm(bad, lines), /says needs 1/);
  bad.paragraphs[1].says = ["bob"]; assert.throws(() => readFilm(bad, lines), /not in the cast/); bad.paragraphs[1] = answer.paragraphs[1]; bad.sets.shop.kit = "moonbase9"; assert.throws(() => readFilm(bad, lines), /kit must be/);
});
test("staging reports wrong words, places and actions in place of guessing", () => {
  const ctx = context(), bad = structuredClone(staged); bad.shots[0].cues[0].phrase = "a dragon"; bad.shots[0].cast[0].at = "volcano"; bad.shots[1].acts[0].do = "explode";
  const { issues } = readStaging(bad, ctx, [0, 1]); for (const word of ["a dragon", "volcano", "explode"]) assert.ok(issues.some((i) => i.includes(word)), word); assert.equal(readStaging(staged, ctx, [0, 1]).issues.length, 0);
});
test("a board survives the trip through scene code and refuses changed words", () => {
  const shots = board(), scene = inspectScene(toontalesCode(shots), "toontales"); assert.equal(scene.kind, "storyboard"); assert.deepEqual(validateToonTales(scene.shots, lines).length, 2); assert.deepEqual(toonSound(scene.shots).says, [[], ["lia"]]);
  assert.throws(() => validateToonTales(scene.shots, ["Another line entirely.", lines[1]]), /no longer says/); assert.throws(() => validateToonTales(scene.shots, [lines[0], "She hid it."]), /quoted lines/);
});
test("every quoted passage is spoken by its character, the rest by the narrator", () => {
  const turns = spokenTurns(lines, [[], ["lia"]]), flat = JSON.stringify(turns); assert.match(flat, /lia/); assert.match(flat, /narrator/);
});
test("the camera is moved before the writer is asked, and good views stay as they were", async () => {
  const shots = board(), seen = []; const check = async (all) => { seen.push(all); return all[0].views[1].fix ? [] : [{ shot: 0, view: 1, kind: "covered", text: "hidden" }]; };
  const r = await settleCameras(shots, check, [0, 1]); assert.equal(r.problems.length, 0); assert.ok(r.shots[0].views[1].fix); assert.deepEqual(r.shots[0].views[0], shots[0].views[0]);
});
test("one changed shot keeps the pieces of earlier shots and other scenes", () => {
  const shots = board(), env = Array(264).fill(0), make = (s) => toonPieces({ shots: s, segments, duration: 11, env }, {}, "page", 264); const a = make(shots); assert.equal(a.reduce((n, p) => n + p.b - p.a + 1, 0), 264);
  const next = structuredClone(shots); next[1].views[0].size = "close"; const b = make(next); for (const p of a) { const q = b.find((x) => x.i === p.i); assert.equal(p.key === q.key, p.shot === 0); }
});
test("mouths follow the recording", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "toon-")), "v.wav"); spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=300:d=1", "-af", "adelay=1000", f]); const m = mouthOf(f, 0, 48); assert.ok(m.slice(0, 22).every((v) => v < 0.05)); assert.ok(m.slice(27, 46).every((v) => v > 0.6)); fs.rmSync(path.dirname(f), { recursive: true });
});
test("the score is silent in a planned silence", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "toon-")), spec = path.join(dir, "s.json"), wav = path.join(dir, "o.wav"); fs.writeFileSync(spec, JSON.stringify({ duration: 14, seed: 5, chapters: [{ at: 0, mood: K.SCORES[0] }], hush: [[7, 9]], words: [] }));
  execFileSync(process.execPath, ["server/toontales-score.mjs", spec, wav]); const db = (ss, t) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync("ffmpeg", ["-ss", ss, "-t", t, "-i", wav, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr)?.[1]); assert.ok(db("2", "3") > -40); assert.ok(db("7.6", "1") < -60); fs.rmSync(dir, { recursive: true });
});

test("acting tags stay out of the spoken timing even when a cue contains spaces", () => {
  const timed = words("[urgent] Stop! [more quietly] Come here.", 0);
  assert.deepEqual(performanceWords(timed), [timed[1], timed[4], timed[5]]);
});
