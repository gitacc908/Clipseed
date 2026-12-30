import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { filmData, inkStageCode, maxViews, minViews, parseCasting, readProps, readShot, settleViews, validateInkStage, writeInkStage } from "../server/board/inkstage.js";
import { inspectScene, isBoardReel } from "../server/board/inspect.js";
import { spokenLength, writerGuide } from "../server/topic-narration.js";
import { normalize } from "../server/params.js";
import { parseVoiceTranslation } from "../server/multilingual.js";
import * as V from "../shared/inkstage.ts";
import { ITEMS as DRAWN, litParts, shineAt, sizeOf, useProps } from "../src/inkstage/things.js";
import { prepare, viewAt } from "../src/inkstage/stage.js";

const line = "You walk into the palace with a borrowed crown. The guard looks at the crown. Then he looks at you, and the lights go out.";
const raft = { w: 400, h: 220, parts: [{ d: "M-190 -70L190 -70L140 0L-140 0Z", fill: "brown" }, { box: [-6, -215, 12, 150, 2], fill: "wood" }, { ellipse: [60, -40, 14, 14], fill: "cream" }] };
const casting = () => ({ cast: [{ id: "you", name: "You", hero: true, color: "teal", top: "jacket" }, { id: "guard", name: "Guard", build: "stout", top: "uniform", color: "navy", hat: "badge_cap" }],
  places: { palace: { kind: "hall", tone: "crimson", wall: "stone", windows: 3, lamps: 2, middle: "carpet", decor: [{ item: "portrait", x: 20 }] }, harbour: { kind: "outdoor", tone: "ice", ground: "deck", scenery: "sea", decor: [{ item: "raft", x: 70, far: "far", size: 3, motion: "pass" }] } },
  props: { raft: "a small wooden sailing raft" }, passages: [{ n: 1, place: "palace", time: "night", score: "mystery", note: "the crown is borrowed" }] });
const views = () => [
  { frame: "wide", cast: [{ who: "you", x: -8, to: 30, hold: "crownitem" }, { who: "guard", x: 70, facing: "left" }] },
  { on: "The guard looks", frame: "medium", focus: ["guard"], cast: [{ who: "you", x: 30 }, { who: "guard", x: 70, facing: "left", then: [{ on: "at you", emotion: "annoyed", pose: "point" }] }], lights: [{ on: "the lights go out", to: "dark" }], say: { who: "guard", text: "Nice hat." } },
];
const sheet = () => parseCasting(casting(), [line]), peopleOf = (s) => Object.fromEntries(s.cast.map((c) => [c.id, c]));
const board = () => { const s = sheet(); return [{ ...readShot({ views: views() }, line, peopleOf(s), s.places, s.passages[0], 1, { raft }), cast: s.cast, places: s.places, props: { raft } }]; };

test("Ink Stage has its own story guide and length", () => {
  assert.match(writerGuide({ theme: "inkstage" }), /How long could you/);
  assert.doesNotMatch(writerGuide({ theme: "inkstage" }), /suitcase|fridge/);
  assert.equal(spokenLength({ theme: "inkstage" }).target, 267);
  assert.equal(spokenLength({ theme: "inkstage", durationMode: "manual", durationSeconds: 5000 }).seconds, 1200);
  assert.equal(minViews("Four short words here."), 1); assert.ok(maxViews(line) >= minViews(line));
});
test("everything the director may name is drawn", () => {
  for (const item of V.ITEMS) { assert.ok(DRAWN[item], item); const { w, h } = sizeOf(item); assert.ok(w > 0 && h > 0, item); }
});
test("the world is read as data and the hero never blends into a room", () => {
  const s = sheet();
  assert.deepEqual(s.places.harbour.decor[0], { item: "raft", x: 70, size: 3, far: "far", motion: "pass" });
  assert.deepEqual(Object.keys(s.wanted), ["raft"]);
  const same = casting(); same.places.palace.tone = V.CLASH.teal[0]; const fixed = parseCasting(same, [line]), hero = fixed.cast.find((c) => c.hero);
  assert.ok(!V.CLASH[hero.color].includes(fixed.places.palace.tone));
  const lost = casting(); lost.places.palace.decor.push({ item: "dragon", x: 5 }); assert.throws(() => parseCasting(lost, [line]), /dragon/);
  const twins = casting(); twins.cast[1].hero = true; assert.throws(() => parseCasting(twins, [line]), /exactly one/);
  assert.throws(() => parseCasting({ ...casting(), passages: [{ place: "moon" }] }, [line]), /not in places/);
});
test("cuts, acting and light follow exact words in spoken order", () => {
  const [a, b] = board()[0].views;
  assert.equal(a.cue, undefined); assert.deepEqual(b.cue, { phrase: "The guard looks", occurrence: 1 });
  assert.deepEqual(b.cast[1].then[0].cue, { phrase: "at you", occurrence: 1 }); assert.equal(b.lights[0].to, "dark");
  const s = sheet(), read = (v) => readShot({ views: v }, line, peopleOf(s), s.places, s.passages[0]), bad = views(); bad[1].on = "the moon"; assert.throws(() => read(bad), /exact words/);
  const nobody = views(); nobody[0].cast[0].who = "zoe"; assert.throws(() => read(nobody), /not in the cast/);
  const rain = views(); rain[0].fx = [{ kind: "rain" }]; assert.equal(read(rain)[0]?.fx ?? read(rain).views[0].fx, undefined);
});
test("faces and bubbles are kept clear with the camera move included", () => {
  const s = sheet(), people = peopleOf(s), segs = [{ text: line, start: 0, end: 8 }];
  for (const frame of V.FRAMES) for (const move of V.MOVES) for (const x of [20, 50, 80]) {
    const shot = readShot({ views: [{ place: "palace", frame, move, cast: [{ who: "guard", x, to: x > 50 ? x - 12 : x + 12 }, { who: "you", x: x > 45 ? x - 34 : x + 34 }], say: { who: "guard", text: "Show me the papers." } }] }, line, people, s.places, undefined);
    settleViews([shot], [line], people, s.places); const [view] = V.compileViews([shot], segs, 24, 8); if (!view.say) continue;
    const b = V.placeBubble(view, segs[0], people, s.places, 24); assert.ok(b, `${frame} ${move} ${x}`);
    for (const f of V.faceBoxes(view, segs[0], people, s.places, 24)) assert.ok(b.x + b.w <= f.x || f.x + f.w <= b.x || b.y + b.h <= f.y || f.y + f.h <= b.y, `${frame} ${move} ${x}`);
  }
  const stacked = readShot({ views: [{ place: "palace", frame: "medium", cast: [{ who: "guard", x: 50, depth: "front" }, { who: "you", x: 51, depth: "back" }] }] }, line, people, s.places, undefined);
  const before = V.hiddenFaces(V.compileViews([stacked], segs, 24, 8)[0], segs[0], people, s.places, 24, sizeOf).length; settleViews([stacked], [line], people, s.places);
  assert.ok(V.hiddenFaces(V.compileViews([stacked], segs, 24, 8)[0], segs[0], people, s.places, 24, sizeOf).length <= before);
});
test("things drawn for one film are plain shapes in their own box", () => {
  assert.deepEqual(Object.keys(readProps({ raft })), ["raft"]);
  assert.throws(() => readProps({ raft: { ...raft, parts: [{ d: "M0 0L900 -10" }] } }), /leaves the box/);
  assert.throws(() => readProps({ raft: { ...raft, parts: [{ d: 'M0 0l5 5"/><script>' }] } }), /absolute/);
  assert.throws(() => readProps({ crownitem: raft }), /own lowercase id/);
});
test("the film runs through the normal render path and survives translation", () => {
  const shots = board(), code = inkStageCode(shots); assert.equal(inspectScene(code, "inkstage").kind, "storyboard"); assert.ok(isBoardReel("inkstage"));
  const source = { theme: "inkstage", voiceMode: "silent", text: line, code }, P = normalize(source); assert.equal(P.format, "16:9"); assert.deepEqual(P.inkStage, { scores: ["mystery"] });
  assert.throws(() => normalize({ ...source, text: line + "\n\n" + line }), /one shot per/); assert.throws(() => validateInkStage([{ ...shots[0], places: { palace: { kind: "moon" } } }], [line]), /no known kind/);
  const text = "Entras en el palacio con una corona prestada. El guardia mira la corona. Luego te mira a ti y se apagan las luces.", cues = ["El guardia mira", "a ti", "se apagan"].map((phrase) => ({ phrase, occurrence: 1 }));
  const moved = inspectScene(parseVoiceTranslation(JSON.stringify({ rows: [{ text, cues }] }), source).code, "inkstage").shots[0];
  assert.equal(moved.views[1].cue.phrase, "El guardia mira"); assert.equal(moved.views[1].cast[1].then[0].cue.phrase, "a ti"); assert.equal(moved.views[1].lights[0].cue.phrase, "se apagan"); assert.equal(moved.views[1].say.text, "Nice hat.");
  const { segments, fps, seconds } = filmData(shots, [line]), film = prepare(shots, segments, fps, seconds); assert.equal(film.views.length, 2); assert.equal(viewAt(film, 0).index, 0); assert.equal(viewAt(film, Math.round(seconds * fps) - 1).index, 1);
});
test("the director sees the drawn pictures and corrects what does not read", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "inkstage-")); process.env.STUDIO_ARTWORK_CACHE = tmp; t.after(() => { delete process.env.STUDIO_ARTWORK_CACHE; fs.rmSync(tmp, { recursive: true, force: true }); });
  const pixel = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"); let closed = 0;
  const page = async () => ({ stills: async (jobs) => jobs.map(() => pixel), errors: [], close: async () => { closed++; } });
  const bad = views(); bad[1].on = "never said"; const better = views(); better[0].move = "reveal"; const asked = [], answers = [casting(), { props: { raft } }, { shots: [{ views: bad }] }, { shots: [{ views: views() }] }, { shots: { 1: { views: better } } }, { redo: [] }];
  const result = await writeInkStage({ text: line }, {}, () => {}, async (prompt, _task, _stage, options) => { asked.push({ prompt, images: options?.images?.length ?? 0 }); return { text: JSON.stringify(answers.shift()), model: "m", cost: 1 }; }, page);
  assert.equal(asked.length, 6); assert.match(asked[3].prompt, /never said/); assert.deepEqual(asked.map((a) => a.images > 0), [false, false, false, false, true, true]);
  assert.equal(result.shots[0].views[0].move, "reveal"); assert.equal(result.cost, 6); assert.equal(closed, 1); assert.deepEqual(Object.keys(result.shots[0].places), ["palace"]); assert.equal(result.shots[0].props, undefined);
});

test("people really climb stairs, signs stay in the picture and shining things keep their faces", () => {
  const people = { you: { id: "you", name: "You", hero: true, color: "teal" } }, places = { tower: { kind: "stairs", tone: "slate" }, room: { kind: "room", tone: "slate" } };
  const seg = { text: "You climb all the way up", start: 0, end: 5 }, see = (v) => V.compileViews([{ place: v.place, views: [v] }], [seg], 24, 5)[0];
  const climb = see({ place: "tower", frame: "full", cast: [{ who: "you", x: 5, to: 85 }] });
  const feet = [0, 30, 60, 119].map((f) => V.sceneAt(climb, seg, people, places, f, 24).staged[0].head.y);
  assert.ok(feet.every((y, i) => !i || y <= feet[i - 1] + 12), "the head keeps rising"); assert.ok(feet[0] - feet[3] > V.STEPS.high * 6);
  for (let f = 0; f < 120; f += 6) { const { staged, camera } = V.sceneAt(climb, seg, people, places, f, 24), b = V.headBox(camera, staged[0].head); assert.ok(b.y > 0 && b.y + b.h < 1080, `the climbing face is in the picture at frame ${f}`); }
  assert.equal(V.rise(places.room, 900), 0); assert.equal(V.rise(places.tower, -1400), 0); assert.equal(V.rise(places.tower, 1400), V.STEPS.high * V.STEPS.n);
  const sign = see({ place: "room", frame: "medium", cast: [{ who: "you", x: 40 }], things: [{ item: "poster", x: 62, y: 78, depth: "back", size: 1.5, text: "SUSPECTS" }] });
  const [nudge] = V.arrange(sign, seg, people, places, 24, sizeOf), last = V.sceneAt(sign, seg, people, places, 119, 24), at = V.thingAt(sign, 0, places.room, last.staged, 119 / 24, 119 / 24, 5, nudge);
  const top = V.project(last.camera, at.x, at.y - sizeOf("poster").h * at.k, at.z)[1]; assert.ok(top >= 23, `the top of the poster is visible, ${top}`);
  useProps({ moon: { w: 200, h: 200, parts: [{ ellipse: [0, -100, 95, 95], fill: "mustard", glow: true }, { ellipse: [-30, -110, 8, 12], fill: "black" }, { box: [90, -20, 60, 20, 0], fill: "wood" }] } });
  assert.deepEqual(litParts("moon").map((q) => q.fill), ["mustard", "black"]); assert.ok(shineAt("moon")); assert.equal(shineAt("barrel"), null); useProps({});
});
