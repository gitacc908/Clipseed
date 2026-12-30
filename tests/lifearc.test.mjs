import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as T from "three";
import { requestStyle } from "../server/styles.js";
import { maxSeconds } from "../server/config.js";
import { chapterPlan, spokenLength, writerGuide } from "../server/topic-narration.js";
import { filmPrompt, readFilm, readStaging, lookPrompt, reviewTimes, validateToonTales, toontalesCode } from "../server/board/toontales.js";
import { lifeEffects, commission, reviseAsset, fitCast, modelJoints, modelParts } from "../server/lifearc/design.js";
import { planLife, reelsOf } from "../server/lifearc/continuity.js";
import { alignTakes } from "../server/lifearc/timing.js";
import { sceneryRequest, lifeTexture, lifePlates, makeScenery, stageLife, restoreLife } from "../server/lifearc/art.js";
import { inspectScene } from "../server/board/inspect.js";
import { muxToonPiece, toonPieces } from "../server/pipeline/toon-frames.js";
import { parseVoiceTranslation, voicePrompt } from "../server/multilingual.js";
import { illustration, scenesOf } from "../shared/toontales.ts";
import { clear, frameTimes, heads, placeLabel, leader, protectLights } from "../src/lifearc/layout.js";
import { clearMark, onSeat, stepFrom, keyedGrip, performance, operate, walkPaths, studyOnly, mountModels, platformOf } from "../src/lifearc/blocking.js";
import { controls } from "../src/lifearc/photography.js";
import { representativeFrames, publishedSheet } from "../server/lifearc/review.js";
import { joinTake } from "../server/lifearc/rehearsal.js";
import { sculpt, mechanismState } from "../src/lifearc/models.js";
import { fitRoom } from "../src/lifearc/architecture.js";
import { PLACES } from "../shared/toontales-places.ts";
import { releaseDrawing, reusable } from "../src/toontales/resources.js";
import { practicalCues, restingPlace, holdSheet } from "../src/lifearc/practicals.js";
import { tracePoint, writingCues, drawMarks, traceWriting, positionPen, writePose } from "../src/lifearc/writing.js";
import { paperId } from "../src/lifearc/stationery.js";
import { editViews } from "../src/lifearc/edit.js";

const lines = ["You stop the clock.", "You tell them, “It moved.”"];
const params = { theme: "lifearc", format: "16:9", fps: 24, quality: "1080", text: lines.join("\n\n") };
const design = () => ({
  title: "Clockwork", cast: { kim: { age: 12, species: "person", hair: { style: "tail" }, voice: { gender: "female" } } },
  sets: { room: { kit: "shop", scenery: "Engraved walnut cases on coral plaster.", install: [{ what: "pendulum", span: 2, x: -1, z: -1.4 }] } },
  props: { pendulum: { kit: "clock", model: "An oval clock with a swinging gold pendulum and a moving hand" } },
  paragraphs: [{ set: "room", beat: "Catch the weight." }, { set: "room", chapter: "A long minute", beat: "Jump back.", says: ["kim"] }],
});
const joints = { arm: { origin: [0, .7, 0], turn: [0, 0, -90], window: [.1, .9] },
  weight: { origin: [0, 0, 0], channel: "change", shift: [0, -.4, 0], scale: [1, .6, 1] } };
const parts = () => Array.from({ length: 10 }, (_, i) => ({
  shape: "box", at: [0, i / 10, 0], size: [.12, .1, .1], color: "#efaf44",
  ...(i === 0 ? { joint: "weight" } : i >= 7 ? { joint: "arm" } : {}),
}));
const staging = () => ({ shots: [
  { cast: [{ who: "kim", at: "center" }], cues: [{ id: "stop", phrase: "stop" }],
    acts: [{ who: "kim", on: "stop", do: "use", what: "pendulum" }],
    poses: [{ who: "kim", on: "stop", R: [.1, .2, .4], lean: .2, hold: .4 }],
    effects: [{ what: "pendulum", on: "stop", duration: .6, work: 1, change: .28, angle: [0, 40, 0] }],
    views: [{ on: "start", of: ["kim"], size: "medium", graphic: { kind: "name", text: "KIM", who: "kim" } },
      { on: "stop", of: ["pendulum"], size: "insert", study: true }] },
  { cues: [{ id: "moved", phrase: "moved" }], acts: [{ who: "kim", on: "moved", do: "gasp" }],
    views: [{ on: "start", of: ["kim"], size: "wide" },
      { on: "moved", of: ["kim"], size: "close", graphic: { kind: "quote", text: "It moved." } }] },
] });
const context = () => {
  const { film, sheet } = readFilm(design(), lines, true);
  film.props.pendulum.joints = modelJoints(joints);
  film.props.pendulum.parts = modelParts(parts(), joints);
  return { film, sheet, lines, duration: 8, maps: { room: { spots: { center: { x: 0, z: 0 }, pendulum: { x: 1, z: 0 } }, tops: [], uses: ["pendulum"] } },
    segments: lines.map((text, i) => ({ text, start: i * 4, end: 4 * i + 3,
      words: text.split(" ").map((w, j) => ({ w, start: i * 4 + j * .5 + .1, end: i * 4 + j * .5 + .4 })) })) };
};
const story = () => {
  const ctx = context(), { shots, issues } = readStaging(staging(), ctx, [0, 1]);
  assert.deepEqual(issues, []);
  shots[0].film = ctx.film;
  return shots;
};

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lifearc-test-"));
  const prev = {};
  for (const [key, name] of [["STUDIO_ARTWORK_CACHE", "plans"], ["STUDIO_LIFEARC_LIBRARY", "paintings"]]) {
    prev[key] = process.env[key];
    process.env[key] = path.join(dir, name);
  }
  t.after(() => {
    for (const [key, val] of Object.entries(prev)) if (val === undefined) delete process.env[key]; else process.env[key] = val;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test("Life Arc has its own length, script, commissions and chapter outline", () => {
  const style = requestStyle("lifearc");
  assert.deepEqual([style.format, style.fps, style.contentForm, style.minSeconds, maxSeconds(style.id)], ["16:9", 24, "long", 30, 1200]);
  const length = spokenLength({ ...params, durationMode: "manual", durationSeconds: 480 });
  assert.equal(chapterPlan(length).chapters, 9);
  assert.equal(length.target, 1511);
  assert.match(writerGuide(params), /second person/);
  const prompt = filmPrompt(params, lines);
  assert.match(prompt, /model/);
  assert.match(prompt, /scenery/);
  assert.doesNotMatch(prompt, /\{\{[A-Z]+\}\}/);
  assert.deepEqual(reviewTimes([0, 1, 2, 3, 4], 3), [0, 2, 4]);
});

test("art direction reaches the film, modeller, set painter and camera separately from the spoken words", async (t) => {
  temp(t);
  const lifeDirection = "Paint every gear in tarnished red copper.";
  const p = { ...params, lifeDirection };
  assert.equal(writerGuide(p), writerGuide(params));
  assert.ok(filmPrompt(p, lines).includes(lifeDirection));
  assert.ok(!filmPrompt({ ...p, theme: "toontales" }, lines).includes(lifeDirection));
  const ctx = context();
  ctx.film.lifeDirection = lifeDirection;
  const { shots } = readStaging(staging(), ctx, [0, 1]);
  assert.ok(lookPrompt(ctx, [0, 1], shots, [], "", false).includes(lifeDirection));
  const set = ctx.film.sets.room;
  let sculpted = 0, painted = 0;
  await commission(ctx.film, (request) => {
    assert.ok(request.includes(lifeDirection));
    sculpted++;
    return { parts: parts(), joints };
  }, {}, () => {}, (room, _task, _draw, ref, notes) => {
    const req = sceneryRequest(room, ref, notes);
    assert.ok(req.prompt.includes(lifeDirection));
    assert.notEqual(req.id, sceneryRequest(set).id);
    painted++;
    return req.id;
  });
  assert.deepEqual([sculpted, painted], [1, 1]);
  shots[0].film = ctx.film;
  const saved = inspectScene(toontalesCode(shots), "lifearc");
  assert.equal(saved.shots[0].film.lifeDirection, lifeDirection);
  assert.equal(ctx.segments[0].text, lines[0]);
});

test("long planning preserves one design and resumes at the first unfinished section", async (t) => {
  temp(t);
  const lines = Array(36).fill("You lift the weight.");
  const chapters = [0, 12, 24].map((at) => ({ at, title: "Chimes" }));
  assert.deepEqual(reelsOf(lines, chapters), [[0, 12], [12, 24], [24, 36]]);
  let calls = 0;
  const say = async (p) => {
    calls++;
    assert.ok(p.includes("Clockwork glints."));
    if (p.includes("FIRST PASS")) return JSON.stringify(design());
    if (calls === 3) throw Error("interrupted");
    return JSON.stringify({ paragraphs: lines.slice(0, 12).map(() => ({ set: "room", beat: "The bob swings." })) });
  };
  const direction = "Clockwork glints.";
  const opts = { lines, chapters, direction, prompt: filmPrompt({ ...params, lifeDirection: direction }, lines), readFilm, say, stage() {} };
  await assert.rejects(planLife(opts), /interrupted/);
  const plan = await planLife(opts);
  assert.equal(calls, 5);
  assert.equal(plan.sheet.length, 36);
  assert.equal(plan.film.props.pendulum.size, .21);
  assert.deepEqual(await planLife(opts), plan);
  assert.equal(calls, 5);
});

test("a commissioned mechanism, controls and hand keys survive review and the scene code round trip", () => {
  const shots = story();
  assert.equal(shots[1].chapter, "A long minute");
  assert.equal(shots[0].effects[0].change, .28);
  assert.equal(shots[0].poses[0].lean, .2);
  const prompt = lookPrompt(context(), [0, 1], shots, [], "", false);
  assert.match(prompt, /"poses":/);
  assert.match(prompt, /"effects":/);
  assert.match(prompt, /weight=change/);
  const saved = inspectScene(toontalesCode(shots), "lifearc");
  assert.equal(saved.kind, "storyboard");
  assert.equal(validateToonTales(saved.shots, lines)[0].film.life, 1);
  assert.equal(scenesOf(saved.shots).length, 1);
  saved.shots[1].reset = true;
  assert.equal(scenesOf(saved.shots).length, 2);
  saved.shots[0].film.props.pendulum.code = "";
  assert.throws(() => validateToonTales(saved.shots, lines), /code/i);
});

test("every environment and hero asset is commissioned, named and bounded", () => {
  const d = design();
  d.sets.room.scenery = "";
  assert.throws(() => readFilm(d, lines, true), /scenery/);
  const bad = design();
  bad.props.pendulum.code = "return 1";
  assert.throws(() => readFilm(bad, lines, true), /code/);
  const wrong = design();
  wrong.sets.room.install[0].span = 99;
  assert.throws(() => readFilm(wrong, lines, true), /span/);
  assert.throws(() => modelJoints({ fork: { origin: [0, 0, 0], shift: [4, 0, 0] } }), /shift/);
  assert.throws(() => modelJoints({ arm: { ...joints.arm, window: [.7, .4] } }), /window/);
  assert.throws(() => modelJoints({ arm: { ...joints.arm, channel: "drive" } }), /work or change/);
  assert.throws(() => modelJoints({ constructor: joints.arm }), /id/);
  assert.throws(() => modelJoints({ broken: { turn: [1, 0, 0] } }), /origin/);
  assert.deepEqual(modelJoints({ doorBolt: { shift: [.08, 0, 0] } }).doorBolt.origin, [0, 0, 0]);
  assert.throws(() => modelParts(parts(), { ...joints, loose: joints.arm }), /Attach/);
  assert.throws(() => modelParts(parts().slice(1), { arm: joints.arm, weight: joints.weight }), /Attach/);
  const p = parts();
  p[3].at[0] = Infinity;
  assert.throws(() => modelParts(p, joints), /vectors/);
  const { film } = context();
  const kim = fitCast(film.cast, { kim: { identity: "inventor", ears: "none", ruff: "none", tail: "none", height: 300, build: .01 } }).kim;
  assert.deepEqual([kim.height, kim.build, kim.ink.ears], [1.12, .8, "none"]);
  assert.throws(() => fitCast(film.cast, {}), /identity/);
});

test("staging demands real actors, cues and objects and forbids a hidden face", () => {
  const ctx = context(), scene = staging(), q = scene.shots[0];
  q.cast[0].holds = "pendulum";
  q.effects[0].on = "now";
  q.poses[0].R = [1, 2];
  q.acts[0].do = "facepalm";
  q.views[1].of[0] = "kim";
  scene.shots[1].views[1].graphic.text = "Not spoken";
  const notes = readStaging(scene, ctx, [0, 1]).issues.join("\n");
  for (const term of ["installation", "cue", "vector", "face", "study", "spoken words"]) assert.ok(notes.includes(term), notes);
});

test("a hinge turns a whole group around its mounting and its second mechanism changes independently", () => {
  const parent = new T.Group(), act = sculpt(parent, context().film.props.pendulum);
  const group = parent.children[0].children[0];
  const arm = group.children[0], weight = group.children[1];
  assert.equal(arm.children[0].children.length, 3);
  act(1, 1, { change: .5 });
  assert.equal(arm.rotation.z, -Math.PI / 2);
  assert.equal(weight.scale.y, .8);
  assert.equal(weight.position.y, -.2);
  const pin = arm.children[0].children[2];
  const position = () => group.worldToLocal(pin.getWorldPosition(new T.Vector3()));
  assert.ok(position().distanceTo(new T.Vector3(.2, .7, 0)) < 1e-6);
  act(0, 0);
  assert.ok(position().distanceTo(new T.Vector3(0, .9, 0)) < 1e-6);
  assert.equal(weight.scale.y, 1);
  act(.4, 5, { work: 1 });
  assert.ok(position().distanceTo(new T.Vector3(.2, .7, 0)) < 1e-6);
});

test("overlapping narration keys have the same values on a reverse seek", () => {
  const f = controls([{ at: { start: 0, turn: 1, off: 2 }, effects: [
    { what: "clock", on: "start", work: 0, power: 3, angle: [20, 40, 0], color: "#112233", duration: 0 },
    { what: "clock", on: "turn", work: 1, power: 1, angle: [0, 60, 90], color: "#517686", duration: 2 },
    { what: "clock", on: "off", work: 0, change: 1, power: 0, duration: 1 },
  ] }]);
  const later = f("clock", 2.5);
  assert.deepEqual(f("clock", 2).angle, [10, 50, 45]);
  assert.equal(f("clock", 2).power, 2);
  assert.equal(later.work, .25);
  assert.equal(later.change, .5);
  assert.equal(f("clock", 0).color.getHexString(), "112233");
  assert.deepEqual(f("clock", 2.5), later);
  assert.equal(f("clock", 7).power, 0);
  assert.equal(f("other", 1), undefined);
});

test("an installed model has a front operating mark, a real obstacle and a fixed base", () => {
  const root = new T.Group(), inner = new T.Group();
  root.add(inner);
  const spec = context().film.props.pendulum;
  const item = { root, inner, st: [], center: new T.Vector3(), anim: sculpt(inner, spec) };
  const place = { boxes: [], spots: {}, uses: {} };
  mountModels(design().sets.room.install, place, { pendulum: item }, () => ({}), .1);
  place.uses.pendulum(1);
  item.mounted(.2);
  const box = new T.Box3().setFromObject(root, true);
  assert.ok(box.min.y > -.01, JSON.stringify(box));
  assert.equal(item.r, 1);
  assert.ok(place.spots.pendulum.z > place.boxes[0].z1);
  assert.equal(place.boxes[0].alias, "pendulum");
  assert.equal(inner.children[0].children[0].children[0].rotation.z, -Math.PI / 2);
});

test("a marked handle carries the free hand through the lever arc even after a seek", () => {
  const spec = context().film.props.pendulum;
  const solids = parts();
  solids[9].grip = true;
  spec.parts = modelParts(solids, spec.joints);
  solids[8].grip = true;
  assert.throws(() => modelParts(solids, spec.joints), /one part/);
  const root = new T.Group(), inner = new T.Group();
  root.add(inner);
  const anim = sculpt(inner, spec);
  const place = { boxes: [], spots: {}, uses: {} };
  const item = { root, inner, anim, st: [], center: new T.Vector3() };
  mountModels([{ what: "lever", x: 1.4, z: -1.7, turn: .61, span: 2 }], place, { lever: item }, (_, t) => ({ work: t }), 0);
  const actor = { hip: .98, size: 1, operations: [{ at: 0, until: 1, target: anim.contact }] };
  const body = { R: "chest", L: "down" };
  const sample = (t) => {
    item.mounted(t);
    return operate(actor, body, t, true);
  };
  const before = sample(0), after = sample(1);
  assert.notDeepEqual(after.L.w, before.L.w);
  assert.deepEqual(after.L.w, anim.contact().toArray());
  assert.equal(after.R, body.R);
  assert.deepEqual(sample(2), body);
  assert.deepEqual(sample(0), before);
  assert.equal(operate(actor, body, .5, false).R.limit, .79);
});

test("seated actors have grounded roots and stand up on the clear side of the table", () => {
  const seat = { x: 0, y: .54, z: 0, yaw: Math.PI / 2 };
  const free = (x, z) => x < .22 && Math.abs(z) > .42;
  const floor = onSeat(seat);
  assert.equal(floor.y, 0);
  assert.equal(seat.y, .54);
  const mark = stepFrom(seat, { x: .55, z: 0 }, free);
  assert.ok(free(mark.x, mark.z));
  const another = clearMark(floor, free);
  assert.ok(free(another.x, another.z));
  assert.equal(another.yaw, seat.yaw);
  assert.equal(clearMark(mark, free), mark);
});

test("a two-handed performance can follow a moving grip without displacing an occupied hand", () => {
  const a = { id: "kim", size: 1, hip: .8 }, pose = { x: 0, z: .5, R: "chest", L: "lap" };
  const shot = { cast: [{ who: "kim", at: "handle" }], at: { pull: .4 }, effects: [{ what: "handle", work: .8 }],
    poses: [{ who: "kim", on: "pull", after: 0, hold: 1.4, R: [.1, .4, .54], L: [.1, .61, .6], curlL: 1, curlR: .95 }] };
  const items = { handle: { mounted: true, anim: { contact: (y) => new T.Vector3(0, 1 + y, 0) } } };
  const pin = keyedGrip([shot], items);
  const hands = pin(a, pose, 1);
  assert.deepEqual(hands.L.w, [0, .948, 0]);
  assert.deepEqual(hands.R.w, [0, 1.052, 0]);
  assert.deepEqual(pin(a, pose, 1, { id: "cup" }, true), pose);
  assert.deepEqual(pin(a, pose, 0), pose);
  assert.deepEqual(pin(a, pose, 3), pose);
  assert.equal(pin(a, { ...pose, z: 3 }, 1).L, "lap");
});

test("platforms follow the water, actors pass each other and acting keys relax after a hold", () => {
  const inner = new T.Group(), root = new T.Group();
  inner.add(new T.Mesh(new T.BoxGeometry(1, .1, 2), new T.MeshBasicMaterial()));
  root.add(inner);
  const place = { spots: { center: { x: 0, z: 0 } } };
  const p = platformOf({ props: [{ what: "deck", at: "center", platform: 3 }], cast: [{ who: "a", at: "deck" }, { who: "b", at: "deck" }] },
    place, { deck: { root, inner } }, (_, t) => ({ rise: t * .1 }));
  assert.ok(p.spot("a").x < 0 && p.spot("b").x > 0);
  assert.ok(p.floor(0, 0, 2) > p.floor(0, 0, 1));
  assert.equal(p.floor(0, 8, 0), 0);
  p.pose(1);
  assert.ok(root.position.y > .1);
  const actor = (id) => ({ id, headR: .34, vis: [{ t: 0, on: true }] });
  const path = walkPaths({ a: actor("a"), b: actor("b") }, (who, t) => ({ x: (t - 1) * (who === "a" ? 1 : -1), y: 0, z: 0 }), 0, 2);
  const samples = Array.from({ length: 49 }, (_, i) => i / 24);
  const near = samples.map((t) => { const a = path("a", t), b = path("b", t); return Math.hypot(a.x - b.x, a.z - b.z); });
  assert.ok(Math.min(...near) > .56);
  assert.deepEqual(path("a", .5), path("a", .5));
  const act = performance([{ at: { drop: 1 }, poses: [{ on: "drop", who: "a", after: .1, hold: .5, L: [.2, .2, .3], lean: .4 }] }]);
  assert.equal(act("a", 1.3, {}).lean, .4);
  assert.equal(act("a", 1.3, {}).L[0], .2);
  assert.equal(act("a", 3, {}).lean, undefined);
  assert.deepEqual([...studyOnly([{ views: [{ of: ["sky"], study: true }], acts: [] }])], ["sky"]);
});

test("the edit preserves introductions, a pivotal insert and the closing question on their spoken marks", () => {
  const s = { effects: [{ what: "clock", change: 1, on: "chime", duration: .5 }], at: { chime: 2.2 } };
  const base = (from) => ({ s, from, of: ["kim"], size: "medium" });
  const candidates = [{ ...base(0), graphic: { kind: "name" } }, base(.69), base(1.28),
    { ...base(2), size: "insert", of: ["clock"], study: true }, base(2.52), base(3.5),
    { ...base(4.35), graphic: { kind: "question" } }, base(5.6)];
  const frames = editViews(candidates, 8);
  assert.deepEqual(frames.map((v) => v.from), [0, 2, 4.35]);
  assert.equal(editViews(candidates, 8, true), candidates);
  const marks = Array.from({ length: 243 }, (_, n) => .2 + n);
  assert.deepEqual(reviewTimes(marks, 1), [marks.at(-1)]);
  assert.deepEqual(reviewTimes(marks, 3), [marks[0], marks[121], marks[242]]);
  assert.equal(new Set(reviewTimes(marks, 80)).size, 80);
});

test("an omitted short line stays inside its own recorded take", () => {
  const rows = ["Nine!", "You stop the clock."];
  const takes = [{ text: rows[0], start: .02, end: 1.2 }, { text: rows[1], start: 1.32, end: 3.7 }];
  const words = ["You", "stop", "the", "clock"].map((w, i) => ({ w, start: 1.36 + i * .62, end: 1.85 + i * .6 }));
  const logs = [], [first, second] = alignTakes(rows, words, takes, (s) => logs.push(s));
  assert.equal(first.estimated, true);
  assert.equal(first.words[0].w, rows[0]);
  assert.ok(first.words.at(-1).end <= 1.2);
  assert.ok(!second.estimated);
  assert.deepEqual([second.start, second.end], [1.32, 3.7]);
  assert.equal(logs.length, 1);
  assert.equal(alignTakes(rows, words, takes.slice(0, 1)), undefined);
  assert.equal(alignTakes(lines, words, takes), undefined);
  takes[0].end = 1.6;
  assert.equal(alignTakes(rows, words, takes), undefined);
});

test("a misheard name or a split number preserves the other measured word boundaries", () => {
  const lines = ["Mira holds the map.", "At sixty-eight you stop."];
  const takes = lines.map((text, i) => ({ text, start: i * 2, end: i * 2 + 1.4 }));
  const words = [["Mera", 0, .16], ["holds", .16, .7], ["the", .73, .8], ["map", .8, 1.39],
    ["At", 2, 2.15], ["sixty", 2.15, 2.39], ["-eight", 2.39, 2.62], ["you", 2.7, 2.9], ["stop", 2.94, 3.3]]
    .map(([w, start, end]) => ({ w, start, end }));
  const [first, second] = alignTakes(lines, words, takes);
  assert.ok(!first.estimated && !second.estimated);
  assert.equal(first.words[0].start, 0);
  assert.deepEqual(first.words[1], words[1]);
  assert.deepEqual(second.words[1], { w: "sixty-eight", start: 2.15, end: 2.62 });
  assert.equal(words[5].w, "sixty");
});

test("camera moves protect both the featured face and anyone crossing a graphic", () => {
  const cam = new T.PerspectiveCamera(43, 16 / 9, .05, 100), scene = new T.Scene();
  cam.position.z = 3.8;
  cam.updateMatrixWorld();
  const actors = {};
  for (const id of ["left", "passing"]) {
    const root = new T.Group(), head = new T.Group();
    root.add(head);
    scene.add(root);
    actors[id] = { id, root, head };
    head.scale.set(1.22, .79, .68);
    head.rotation.set(.4, .69, -.6);
  }
  const k = { cam, scene, actors, farFace: 5 }, samples = frameTimes(1, 2);
  assert.equal(samples.length, 72);
  const occupied = [];
  for (const t of samples) {
    actors.left.head.position.set(-1.68, .46, .2);
    actors.passing.head.position.set((t - 1.5) * 6, .46, .1);
    scene.updateMatrixWorld();
    const faces = heads(k);
    occupied.push(...faces);
    for (const face of faces) {
      // Points on the animated ellipsoid must remain inside the exact
      // projected bounds, even near a screen edge.
      for (let n = 1; n < 24; n++) {
        const p = new T.Vector3().setFromSphericalCoords(.565, n * .13, n * 1.27);
        p.applyMatrix4(actors[face.id].head.matrixWorld).project(cam);
        const x = 960 + p.x * 960, y = 540 - p.y * 540;
        assert.ok(face.x <= x && x <= face.x + face.w && face.y <= y && y <= face.y + face.h);
      }
    }
  }
  const box = placeLabel("name", 534, 135, occupied);
  assert.ok(box && clear(box, occupied));
  const title = { x: 90, y: 124, w: 200, h: 80 }, target = { x: 640, y: 110, w: 135, h: 123 };
  assert.ok(leader(title, target, [target]));
  assert.equal(leader(title, target, [target, { x: 480, y: 120, w: 80, h: 92 }]), undefined);
  actors.left.head.position.set(.1, .15, 3.7);
  scene.updateMatrixWorld();
  assert.equal(placeLabel("quote", 210, 88, heads(k)), undefined);
  actors.left.head.position.set(0, 0, 0);
  const mount = new T.Group(), light = new T.Sprite();
  const fire = new T.Group();
  fire.userData.effectRadius = .32;
  mount.add(light, fire);
  scene.add(mount);
  mount.position.z = 1;
  scene.updateMatrixWorld();
  protectLights(k);
  assert.equal(light.visible, false);
  assert.equal(fire.visible, false);
  mount.position.x = -2.6;
  scene.updateMatrixWorld();
  protectLights(k);
  assert.equal(light.visible, true);
  assert.equal(fire.visible, true);
  fire.userData.off = true;
  protectLights(k);
  assert.equal(fire.visible, false);
});

test("a room keeps added furniture and mounted machinery inside the set and the door usable", () => {
  const d = design(), before = PLACES.train.d;
  d.sets.room.kit = "train";
  d.sets.room.add = [{ piece: "shelf", x: 1.3, z: -2.2 }];
  d.sets.room.install = [{ what: "pendulum", x: 1, z: -2, span: 3.5, turn: .15 }];
  const { film } = readFilm(d, lines, true);
  const plan = fitRoom(PLACES.train, film.sets.room);
  assert.ok(plan.d >= 7.5 && plan.h > 3.5);
  assert.equal(plan.door[0], "right");
  assert.equal(PLACES.train.d, before);
  assert.equal(fitRoom(PLACES.farm, {}), PLACES.farm);
});

test("eviction releases a whole scene once, retaining the shared shape and palette", () => {
  const scene = new T.Scene(), shared = reusable(new T.BoxGeometry()), paint = reusable(new T.MeshBasicMaterial());
  const geometry = new T.BufferGeometry(), face = new T.CanvasTexture({}), material = new T.MeshBasicMaterial({ map: face });
  const light = new T.DirectionalLight(), freed = [];
  light.shadow.map = new T.WebGLRenderTarget(16, 16);
  for (const q of [geometry, paint, material, face, shared, light.shadow.map]) q.addEventListener("dispose", () => freed.push(q));
  scene.add(light, new T.Mesh(geometry, material), new T.Mesh(geometry, material), new T.Mesh(shared, paint));
  releaseDrawing(scene);
  assert.equal(freed.length, 4);
  assert.ok([geometry, face, material, light.shadow.map].every((q) => freed.includes(q)));
});

function paintSample(dir) {
  const file = path.join(dir, "fixture.png");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=navy:s=80x50:d=1", "-frames:v", "1", "-threads", "1", file]);
  return { image: file };
}

test("commissioning retries bad work, resumes at the missing item and recovers scenery from the archived film", async (t) => {
  const dir = temp(t), fixture = paintSample(dir), { film } = readFilm(design(), lines, true);
  const steps = [];
  let requests = 0, draws = 0;
  const model = (prompt) => {
    requests++;
    if (requests === 1) return { parts: [] };
    assert.match(prompt, /Previous answer/);
    return { parts: parts(), joints };
  };
  const painter = (set, task) => makeScenery(set, task, (q, task, options) => {
    assert.equal(options.generateImage, true);
    assert.match(q.user, /Engraved walnut/);
    if (++draws === 1) return { image: path.join(dir, "missing.png") };
    return fixture;
  });
  await commission(film, model, {}, (s) => steps.push(s), painter);
  const id = film.sets.room.art;
  assert.equal(id, sceneryRequest(film.sets.room).id);
  assert.notEqual(id, sceneryRequest({ ...film.sets.room, scenery: "An ice cave." }).id);
  assert.deepEqual(lifePlates(film), [id]);
  assert.equal(lifeTexture("../" + id), undefined);
  assert.match(steps.join(" "), /Sculpting pendulum Painting room/);
  const second = readFilm(design(), lines, true).film;
  await commission(second, assert.fail, {}, () => {}, painter);
  assert.deepEqual(second, film);
  assert.equal(requests, 2);
  assert.equal(draws, 2);
  stageLife([id], path.join(dir, "public"));
  const live = lifeTexture(id), bytes = fs.readFileSync(live);
  fs.writeFileSync(live, bytes.subarray(0, 53));
  assert.throws(() => lifePlates(film), /Missing Life Arc/);
  restoreLife(film, (file) => path.join(dir, file));
  assert.deepEqual(fs.readFileSync(lifeTexture(id)), bytes);
  await assert.rejects(commission(film, assert.fail, { cancelled: true }, assert.fail, painter), /Отменено/);
  await assert.rejects(makeScenery({ ...film.sets.room, scenery: "Changed" }, {},
    () => { draws++; throw Error("quota reached"); }), /quota/);
  assert.equal(draws, 3);
});

test("a dub preserves written quotes while full translation changes the chapter, labels and quote", async (t) => {
  const dir = temp(t), shots = story(), set = shots[0].film.sets.room;
  set.art = await makeScenery(set, {}, () => paintSample(dir));
  const source = { ...params, code: toontalesCode(shots) };
  const rows = [
    { text: "Paras el reloj.", cues: [{ phrase: "Paras", occurrence: 1 }], captions: ["KIM"] },
    { text: "Dices “Se movió.”", cues: [{ phrase: "movió", occurrence: 1 }], captions: ["Un minuto largo", "Se movió."] },
  ];
  const full = { scope: "full", label: "Spanish", language: "es" };
  const result = (edition) => inspectScene(parseVoiceTranslation(JSON.stringify({ rows }), source, edition).code, "lifearc").shots;
  const dub = result({});
  assert.equal(dub[1].chapter, shots[1].chapter);
  assert.equal(dub[1].displayLine, lines[1]);
  assert.equal(dub[1].views[1].graphic.text, "It moved.");
  assert.equal(dub[1].cues[0].phrase, "movió");
  assert.match(voicePrompt(source, full), /Translate every visible caption/);
  const localized = result(full);
  assert.equal(localized[1].chapter, rows[1].captions[0]);
  assert.equal(localized[1].views[1].graphic.text, rows[1].captions[1]);
  assert.deepEqual(localized[0].film.props, shots[0].film.props);
  rows[1].captions[1] = "Different";
  assert.throws(() => result(full), /quote/);
});

test("a changed action redraws its continuous scene, including an earlier approach", () => {
  const shots = story();
  const data = { shots, ...context(), env: Array(192).fill(.5) };
  const keys = () => toonPieces(data, {}, "renderer", 192).map(({ key }) => key);
  const before = keys();
  assert.equal(before.length, 2);
  shots[1].acts[0].do = "wave";
  const after = keys();
  assert.ok(before.every((key, n) => key !== after[n]));
  shots[1].reset = true;
  const separate = keys();
  shots[1].acts[0].do = "gasp";
  assert.equal(keys()[0], separate[0]);
  assert.notEqual(keys()[1], separate[1]);
});

test("the piece cache respects the entering costume and the rhythm of the edit", () => {
  const shots = story();
  shots[1].reset = true;
  shots[0].film.props.shoe = { kit: "shoe" };
  shots[0].props = [{ what: "shoe", at: "center" }];
  const keys = () => toonPieces({ ...context(), shots, env: Array(192).fill(.5) }, {}, "script", 192).map((p) => p.key);
  const start = keys();
  shots[0].effects.push({ what: "shoe", lose: "kim", foot: "L", on: "stop", duration: .4 });
  const loss = keys();
  assert.notEqual(loss[1], start[1]);
  shots[0].effects.at(-1).foot = "R";
  assert.notEqual(keys()[1], loss[1]);
  const changed = keys();
  shots[0].score = "chase";
  assert.notEqual(keys()[0], changed[0]);
  assert.equal(keys()[1], changed[1]);
});

test("the exported clock remains at 24 fps regardless of the raw H.264 time base", async (t) => {
  const dir = temp(t), raw = path.join(dir, "frames.h264"), part = path.join(dir, "picture.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=64x48:r=24", "-frames:v", "31",
    "-c:v", "libx264", "-threads", "1", "-bf", "0", "-f", "h264", raw]);
  await muxToonPiece({}, raw, part, 1, 31);
  const { streams: [v] } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", part]));
  assert.equal(v.avg_frame_rate, "24/1");
  assert.equal(Number(v.nb_frames), 31);
  assert.ok(Math.abs(Number(v.duration) - 31 / 24) < .0001);
  await assert.rejects(muxToonPiece({}, raw, part, 1, 34), /Shot 2 has 31/);
});

test("a rehearsal joins checked pieces on the film clock and keeps quiet before and after the recorded voice", async (t) => {
  const dir = temp(t), voice = path.join(dir, "voice.wav"), file = path.join(dir, "part_2.mp4");
  const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", ...args]);
  ffmpeg("-f", "lavfi", "-i", "testsrc2=s=64x48:r=24", "-frames:v", "12",
    "-c:v", "libx264", "-threads", "1", "-bf", "0", "-video_track_timescale", "24000", file);
  ffmpeg("-f", "lavfi", "-i", "anoisesrc=sample_rate=48000:duration=0.35:seed=3", voice);
  const parts = [{ file, a: 12, b: 23 }, { file, a: 24, b: 35 }];
  const take = await joinTake({}, dir, parts, voice, .75);
  assert.deepEqual([take.from, take.count], [12, 24]);
  const probe = (f) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", f])).streams;
  const [v, a] = probe(take.file);
  assert.equal(v.nb_frames, "24");
  assert.equal(v.avg_frame_rate, "24/1");
  assert.ok(Math.abs(Number(v.duration) - Number(a.duration)) < .01);
  const samples = ffmpeg("-i", take.file, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-");
  const energy = (offset) => {
    let total = 0;
    for (let i = offset; i < offset + 640; i++) total += Math.abs(samples.readInt16LE(2 * i));
    return total / 640;
  };
  assert.ok(energy(400) < 8 && energy(3100) > 200 && energy(6500) < 8);
  const mute = await joinTake({}, dir, parts.slice(0, 1), null, 0);
  assert.equal(probe(mute.file).length, 1);
});

test("design revisions reference the current painting and preserve all controls without changing the original", async (t) => {
  const dir = temp(t), fixture = paintSample(dir), { film } = context(), room = film.sets.room;
  room.art = await makeScenery(room, {}, () => fixture);
  const original = structuredClone(film);
  const next = await reviseAsset(film, "set", "room", "Add an empty arch", {}, assert.fail, (request, task, options) => {
    assert.equal(options.imageReference, lifeTexture(room.art));
    assert.match(request.user, /empty arch/);
    return fixture;
  });
  assert.notEqual(next.art, room.art);
  assert.equal(next.art, (await reviseAsset(film, "set", "room", next.direction, {}, assert.fail, assert.fail)).art);
  let attempts = 0;
  const prop = await reviseAsset(film, "model", "pendulum", "Enamel the rim", {}, (q) => {
    assert.match(q, /Enamel the rim/);
    const fresh = parts();
    fresh[3].color = "#112233";
    if (!attempts++) {
      fresh[0].joint = "arm";
      return { parts: fresh, joints: { arm: joints.arm } };
    }
    assert.match(q, /Keep the change function/);
    return { parts: fresh, joints };
  });
  assert.equal(prop.parts[3].color, "#112233");
  assert.deepEqual(mechanismState(prop, 0), { work: 0, change: 0 });
  assert.deepEqual(mechanismState(prop, 7), { work: 1, change: 0 });
  assert.deepEqual(mechanismState(prop, 15), { work: 1, change: 1 });
  assert.deepEqual(mechanismState({ joints: { arm: joints.arm } }, 15), { work: 1, change: 0 });
  assert.deepEqual(film, original);
  await assert.rejects(reviseAsset(film, "set", "other", "An arch", {}, assert.fail, assert.fail), /Choose a set/);
});

test("a new set painting or model affects only scenes which use the art", () => {
  const shots = story(), film = shots[0].film;
  film.sets.other = { kit: "kitchen", art: "before" };
  const data = { shots, ...context(), env: Array(192).fill(.5) };
  shots[1].set = "other";
  const keys = () => toonPieces(data, {}, "script", 192).map(({ key }) => key);
  const old = keys();
  film.sets.other.art = "after";
  const repaint = keys();
  assert.equal(repaint[0], old[0]);
  assert.notEqual(repaint[1], old[1]);
  film.props.pendulum.parts[0].color = "#274351";
  const remodel = keys();
  assert.notEqual(remodel[0], repaint[0]);
  assert.equal(remodel[1], repaint[1]);
  film.sets.other.install = film.sets.room.install;
  const mounted = keys();
  film.props.pendulum.parts[2].color = "#1a1818";
  assert.notEqual(keys()[1], mounted[1]);
});

test("edit references contain actual exported frames in cut order, including a single-frame interval", async (t) => {
  const dir = temp(t), source = path.join(dir, "source.mp4"), dest = path.join(dir, "cuts.jpg");
  const frames = representativeFrames([{ t: .25, d: .5 }, { t: 1, d: 1 / 24 }, { t: 2.35, d: .4 }]);
  assert.deepEqual(frames, [12, 24, 61]);
  execFileSync("ffmpeg", ["-v", "error",
    ...["red", "lime", "blue"].flatMap((c) => ["-f", "lavfi", "-i", "color=c=" + c + ":s=160x90:d=1:r=24"]),
    "-filter_complex", "concat=n=3:v=1:a=0", "-c:v", "libx264", "-threads", "1", source]);
  await publishedSheet(dest, source, frames);
  const rgb = execFileSync("ffmpeg", ["-v", "error", "-i", dest, "-vf", "scale=3:1:flags=area", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]);
  assert.equal(rgb.length, 9);
  for (let i = 0; i < 9; i++) assert.ok(i % 4 === 0 ? rgb[i] > 204 : rgb[i] < 42, rgb.join());
});

test("a working object can appear as a printed landmark without being installed", () => {
  const d = design();
  d.props.chart = { kit: "map", illustration: "pendulum" };
  assert.equal(readFilm(d, lines, true).film.props.chart.illustration, "pendulum");
  d.props.chart.illustration = "unmade";
  assert.throws(() => readFilm(d, lines, true), /illustration/);
  const shots = story(), film = shots[0].film;
  film.props.chart = { kit: "map", illustration: "pendulum" };
  film.sets.study = { kit: "office" };
  shots[1].set = "study";
  shots[1].props = [{ what: "chart", at: "desk" }];
  const keys = () => toonPieces({ ...context(), shots, env: Array(192).fill(.5) }, {}, "script", 192).map((p) => p.key);
  const before = keys();
  film.props.pendulum.parts[0].color = "#18476e";
  assert.notEqual(keys()[1], before[1]);
  delete film.props.chart.illustration;
  film.props.pendulummap = { kit: "map" };
  assert.equal(illustration(film, "pendulummap", []), "pendulum");
  assert.equal(illustration(film, "chart", [{ story: "A clock with a pendulum drawn on it." }]), "pendulum");
  assert.equal(illustration(film, "chart", [{ story: "She stands beside a pendulum." }]), undefined);
  assert.equal(paperId("markedRoute"), paperId("markedRoute_stamped"));
});

test("burning and printing are independent and each material key needs the right physical prop", () => {
  const film = { props: { paper: { kit: "paper", text: "BURNED" }, pot: { kit: "pan" }, pen: { kit: "pencil" } }, cast: {} };
  const s = { start: 0, end: 5, at: { start: 0, mark: 2 }, story: "A stamp marks the paper. It remains intact.",
    props: [{ what: "pot", at: "desk" }], acts: [{ on: "mark", what: "paper", do: "put", to: "desk" }] };
  assert.deepEqual(practicalCues(film, [s]).events, []);
  s.story = "The pot has a low flame. She feeds the paper into it. Paper curls and blackens.";
  const { events, basins } = practicalCues(film, [s]);
  assert.equal(basins.get(s.acts[0]), "pot");
  const burn = controls([s], events);
  assert.ok(burn("pot", 0).flame > 0);
  assert.equal(burn("paper", 4).burn, 1);
  assert.equal(burn("paper", 1).burn, undefined);
  const ids = new Set(Object.keys(s.at)), issues = [];
  s.effects = lifeEffects([{ on: "start", what: "pot", flame: 0 }, { on: "mark", what: "paper", burn: .3 },
    { on: "mark", what: "pen", angle: [2, 0, -90] }], film, ids, issues);
  assert.deepEqual(issues, []);
  assert.deepEqual(practicalCues(film, [s]).events, []);
  assert.equal(controls([s])("paper", 4).burn, .3);
  lifeEffects([{ on: "start", what: "pot", burn: 1 }, { on: "mark", what: "pen", flame: 1 }], film, ids, issues);
  assert.match(issues.join(" "), /Only a paper or map/);
  assert.match(issues.join(" "), /on a pan/);
});

test("paper, pencil, palm and ink share one path across workers and backward seeks", () => {
  const top = { x: 0, z: 0, w: 1.54, d: .82, y: .8, yaw: 0 };
  const p = { x: 1, z: 0, yaw: -Math.PI / 2 };
  const sheet = { id: "chart", extent: new T.Vector3(.5, .36, .012), grip: "flat", inner: new T.Group() };
  const pen = { id: "lead", inner: new T.Group(), st: [{ t: 0, type: "hand", who: "kim" }] };
  const film = { props: { chart: { kit: "map" }, lead: { kit: "pencil" } }, cast: { kim: {} } };
  const sheets = { chart: sheet, lead: pen };
  sheet.where = restingPlace(top, sheet, sheets, p);
  assert.ok(sheet.where.x > .4 && sheet.where.x < .525);
  sheet.st = [{ t: 0, type: "at", ...sheet.where, yaw: 0 }];
  const book = { ...sheet, id: "diary" };
  const beside = restingPlace(top, book, sheets);
  assert.ok(sheet.where.x - beside.x > .5 || Math.abs(beside.z - sheet.where.z) > .36);
  const held = new T.Vector3();
  holdSheet(held, sheet, p, false);
  assert.ok(held.y > .10 && held.z < -.12);
  const shots = [{ props: [{ what: "chart", at: "desk" }], acts: [{ who: "kim", do: "write", on: "ink" }],
    at: { ink: 1 }, start: 0, end: 2.805 }];
  const tracks = writingCues(film, shots);
  const pens = traceWriting(tracks, sheets, film);
  assert.equal(pens[0], pen);
  const actor = { id: "kim" }, time = 1.86;
  const pose = writePose(pens, actor, { ...p }, time);
  const center = new T.Vector3(...pose.R.w), q = new T.Quaternion();
  positionPen(pen, p, time, center, q);
  const tip = new T.Vector3(0, .137, 0).applyQuaternion(q).add(center);
  assert.ok(tip.distanceTo(pen.scripts[0].tip(.5)) < .0001);
  drawMarks(pens, time);
  const ink = sheet.inner.children[0];
  const mid = ink.geometry.drawRange.count;
  drawMarks(pens, 5);
  assert.ok(mid > 0 && ink.geometry.drawRange.count > mid);
  drawMarks(pens, 0);
  assert.equal(ink.visible, false);
  drawMarks(pens, time);
  assert.equal(ink.geometry.drawRange.count, mid);
  assert.notDeepEqual(tracePoint(.5, false), tracePoint(.5, true));
  releaseDrawing(sheet.inner);
});

test("the writer and the archive check hook, line and machine attachments", () => {
  const ctx = context(), script = staging();
  ctx.film.props.jar = { kit: "bucket" };
  ctx.film.props.towel = { kit: "blanket" };
  script.shots[0].props = [{ what: "jar", at: "pendulum", hang: "arm" }, { what: "towel", at: "center", hang: "line" }];
  const { shots, issues } = readStaging(script, ctx, [0, 1]);
  assert.deepEqual(issues, []);
  shots[0].film = ctx.film;
  assert.equal(validateToonTales(shots, lines)[0].props[0].hang, "arm");
  script.shots[0].props[0].hang = "bogus";
  assert.match(readStaging(script, ctx, [0, 1]).issues.join(" "), /existing joint/);
  shots[0].props[0].hang = "line";
  assert.throws(() => validateToonTales(shots, lines), /single cloth/);
  shots[0].props[0].hang = "hook";
  assert.equal(validateToonTales(shots, lines)[0].props[0].hang, "hook");
  shots[0].props[0].at = "kim";
  assert.throws(() => validateToonTales(shots, lines), /set mark/);
});
