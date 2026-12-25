import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HERO, ifYouCode, maxViews, minViews, readProps, parseCasting, readShot, settleSpeech, validateIfYou, writeIfYou } from "../server/board/ifyou.js";
import { inspectScene, isBoardReel } from "../server/motion-lab/moments.js";
import { spokenLength, writerGuide } from "../server/topic-narration.js";
import { normalize } from "../server/params.js";
import { parseVoiceTranslation } from "../server/multilingual.js";
import * as V from "../shared/ifyou.ts";
import { ITEM_NAMES } from "./fixtures/ifyou-names.mjs";

const max = { id: "max", name: "Max", height: "kid", top: "hoodie", color: "blue", hair: "curly", extra: ["glasses"] };
const people = { you: HERO, max }, places = { gym: { set: "gym" }, bus: { set: "bus" } }, home = { place: "gym", time: "day", note: "" };
const line = "You throw the ball at Max. The ball stops in the air. Max looks at the ball.";
const views = () => [
  { frame: "wide", cast: [{ who: "you", x: 30, pose: "throw", hold: "ball" }, { who: "max", x: 70, then: [{ on: "at Max", emotion: "scared" }] }], crowd: { count: 9 } },
  { on: "The ball stops", frame: "close", cast: [{ who: "max", x: 50, emotion: "shocked" }], say: { who: "max", text: "How?" }, things: [{ item: "ball", x: 55, y: 40, depth: "front", motion: "float" }] },
];
const board = () => { const s = readShot({ views: views() }, line, people, places, home); return [{ ...s, cast: [HERO, max], places }]; };

test("If You Were has its own story guide and a own length", () => {
  assert.match(writerGuide({ theme: "ifyou" }), /told to "you"/);
  assert.doesNotMatch(writerGuide({ theme: "ifyou" }), /suitcase|fridge/);
  assert.match(writerGuide({ theme: "whatif" }), /suitcase/);
  assert.equal(spokenLength({ theme: "ifyou" }).target, 233);
  assert.equal(spokenLength({ theme: "ifyou", durationMode: "manual", durationSeconds: 1800 }).seconds, 1800);
});
test("cuts and changes are timed by exact words in spoken order", () => {
  const { views: [a, b] } = board()[0];
  assert.deepEqual(a.cast[1].then[0].cue, { phrase: "at Max", occurrence: 1 });
  assert.deepEqual(b.cue, { phrase: "The ball stops", occurrence: 1 });
  // A repeated word resolves to the next time it is said.
  const again = views(); again[1].on = "the ball"; again.push({ on: "the ball", cast: [{ who: "you", x: 50 }] });
  const read = readShot({ views: again }, line, people, places, home).views;
  assert.deepEqual(read.map((v) => v.cue?.occurrence), [undefined, 2, 3]);
  const bad = views(); bad[1].on = "the moon";
  assert.throws(() => readShot({ views: bad }, line, people, places, home), /exact words/);
  const none = views(); none[0].cast[0].who = "zoe";
  assert.throws(() => readShot({ views: none }, line, people, places, home), /not in the cast/);
  assert.throws(() => readShot({ views: views().slice(0, 1) }, line + " " + line + " " + line, people, places, home), /at least 4 views/);
  assert.equal(minViews("Four short words here."), 1);
});
test("things never stand in front of a person and nobody lies down in a car seat", () => {
  const [, close] = board()[0].views;
  assert.equal(close.things[0].depth, "front");
  const v = readShot({ views: [{ place: "bus", cast: [{ who: "you", x: 50, depth: "mid", pose: "lie" }], things: [{ item: "bag", x: 52, depth: "front" }] }] }, "You sit.", people, places, home).views[0];
  assert.equal(v.cast[0].pose, "sit");
  assert.equal(v.things[0].depth, "mid");
});
test("a bubble clears every face through the whole view, on both sides and in every frame size", () => {
  const seg = { text: line, start: 0, end: 5 };
  for (const frame of V.FRAMES) for (const move of V.MOVES) for (const x of [20, 49, 51, 80]) for (const pose of ["stand", "jump", "bow", "sit"]) {
    const shot = { place: "gym", views: [{ place: "gym", frame, move, cast: [{ who: "max", x, to: x + 12, pose }, { who: "you", x: 100 - x + (x > 45 && x < 55 ? 30 : 0) }], say: { who: "max", text: "You let me win at everything." } }] };
    const [view] = V.compileViews([shot], [seg], 30, 5), b = V.placeBubble(view, seg, people, 30);
    if (!b) continue;
    for (const f of V.faceBoxes(view, seg, people, 30))
      assert.ok(b.x + b.w <= f.x || f.x + f.w <= b.x || b.y + b.h <= f.y || f.y + f.h <= b.y, `${frame} ${move} ${x} ${pose}`);
  }
});
test("nobody in the crowd stands under the words", () => {
  const seg = { text: line, start: 0, end: 4 };
  let left = 0, all = 0;
  for (const frame of V.FRAMES) for (const move of V.MOVES) for (const x of [15, 40, 70]) {
    const shot = { place: "gym", views: [{ place: "gym", frame, move, crowd: { count: 24, pose: "cheer" }, cast: [{ who: "max", x, to: x + 15 }], say: { who: "max", text: "Who ate all of the cupcakes?" } }] };
    const [view] = V.compileViews([shot], [seg], 30, 4), b = V.placeBubble(view, seg, people, 30);
    if (!b) continue;
    const crowd = V.crowdFor(view, seg, people, 30, b); left += crowd.length; all += 24;
    for (let f = view.frame0; f < view.frame1; f++) { const { camera } = V.sceneAt(view, seg, people, f, 30); for (const c of crowd) {
      const h = V.crowdHead(c, camera); assert.ok(b.x + b.w <= h.x || h.x + h.w <= b.x || b.y + b.h <= h.y || h.y + h.h <= b.y, `${frame} ${move} ${x} ${f}`);
    } }
  }
  assert.ok(left > all / 2, "most of the crowd stays");
});
test("the camera keeps one side for speech: a centred head never jumps across the frame", () => {
  const seg = { text: line, start: 0, end: 4 }, shot = { place: "gym", views: [{ place: "gym", frame: "medium", cast: [{ who: "max", x: 50 }], say: { who: "max", text: "Hey." } }] };
  const [view] = V.compileViews([shot], [seg], 30, 4), xs = V.faceBoxes(view, seg, people, 30).map((f) => f.x);
  assert.ok(Math.max(...xs) - Math.min(...xs) < 60);
  assert.equal(settleSpeech([shot], [line], people), 0);
});
test("casting keeps our hero, caps painted places and reports bad references", () => {
  const good = { cast: [{ ...max }, { id: "you", color: "black", top: "suit" }], places: { gym: { set: "gym" }, pier: { set: "beach", scene: "A pier" }, cave: { set: "forest", scene: "A cave" } }, passages: [{ n: 1, place: "gym", time: "night", note: "ball" }] };
  const sheet = parseCasting(JSON.stringify(good), [line]);
  assert.deepEqual(sheet.cast[0], HERO);
  assert.equal(sheet.cast.length, 2);
  assert.deepEqual(Object.keys(sheet.scenes), ["pier"]);
  assert.throws(() => parseCasting({ ...good, passages: [{ place: "moonbase" }] }, [line]), /not in places/);
});
test("the board renders through the normal path, opens in Motion Lab and survives translation", () => {
  const shots = board(), code = ifYouCode(shots);
  assert.equal(inspectScene(code, "ifyou").kind, "storyboard");
  assert.equal(isBoardReel("ifyou"), true);
  const source = { theme: "ifyou", voiceMode: "silent", text: line, code }, P = normalize(source);
  assert.deepEqual(P.ifYou, { plates: [] });
  assert.equal(P.format, "16:9");
  assert.throws(() => normalize({ ...source, text: line + "\n\n" + line }), /one shot per/);
  assert.throws(() => validateIfYou([{ ...shots[0], places: { gym: { set: "moon" } } }], [line]), /no registered set/);
  const cues = [{ phrase: "a Max", occurrence: 1 }, { phrase: "La pelota se detiene", occurrence: 1 }];
  const out = parseVoiceTranslation(JSON.stringify({ rows: [{ text: "Lanzas la pelota a Max. La pelota se detiene en el aire. Max mira.", cues }] }), source);
  const moved = inspectScene(out.code, "ifyou").shots[0];
  assert.equal(moved.views[1].cue.phrase, "La pelota se detiene");
  assert.equal(moved.views[0].cast[1].then[0].cue.phrase, "a Max");
  assert.equal(moved.views[1].say.text, "How?");
});
test("a rejected group is asked again with the reason, and a failed painting falls back to the drawn set", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ifyou-")); process.env.STUDIO_ARTWORK_CACHE = tmp;
  t.after(() => { delete process.env.STUDIO_ARTWORK_CACHE; fs.rmSync(tmp, { recursive: true, force: true }); });
  const casting = { cast: [max], places: { gym: { set: "gym", scene: "A glass gym" } }, passages: [{ n: 1, place: "gym" }] };
  const bad = views(); bad[1].on = "never said";
  const answers = [casting, { shots: [{ views: bad }] }, { shots: [{ views: views() }] }], asked = [];
  const result = await writeIfYou({ text: line }, {}, () => {}, async (p) => { asked.push(p); return { text: JSON.stringify(answers.shift()), model: "m", cost: 1 }; }, async () => { throw Error("limit"); });
  assert.equal(asked.length, 3);
  assert.match(asked[2], /never said/);
  assert.equal(result.cost, 3);
  assert.deepEqual(result.shots[0].places, { gym: { set: "gym" } });
});
test("props drawn for one film are plain shapes in their own box", () => {
  const trumpet = { w: 150, h: 70, parts: [{ d: "M-70 -30L40 -44Q60 -60 74 -66L74 -4Q60 -14 40 -24Z", fill: "yellow" }, { ellipse: [0, -30, 8, 8], fill: "#FFFFFF" }, { d: "M-20 -20L20 -20", line: 4 }] };
  const props = readProps({ trumpet });
  assert.deepEqual(props.trumpet, trumpet);
  assert.throws(() => readProps({ trumpet: { ...trumpet, parts: [{ d: "M0 0L900 -10" }] } }), /leaves the box/);
  assert.throws(() => readProps({ trumpet: { ...trumpet, parts: [{ d: "M0 0l5 5\"/><script>" }] } }), /absolute/);
  const shot = [{ cast: [{ who: "you", x: 50, pose: "hold", hold: "trumpet" }] }];
  assert.equal(readShot({ views: shot }, "You play.", people, places, home, 1, props).views[0].cast[0].hold, "trumpet");
  assert.equal(readShot({ views: shot }, "You play.", people, places, home).views[0].cast[0].hold, undefined);
});
test("weather stays outside and a passage is not chopped up", () => {
  const snow = (place) => readShot({ views: [{ place, cast: [{ who: "you", x: 50 }], fx: [{ kind: "snow" }] }] }, "It snows.", people, { ...places, yard: { set: "house" } }, home).views[0].fx;
  assert.equal(snow("gym"), undefined);
  assert.equal(snow("yard").length, 1);
  assert.equal(maxViews(line), 3);
  const many = ["throw", "ball at", "Max", "stops", "in the air"].map((on, i) => ({ ...(i ? { on } : {}), cast: [{ who: "you", x: 50 }] }));
  assert.throws(() => readShot({ views: many }, line, people, places, home), /at most 3 views/);
});
test("every name the director may use is drawn", () => {
  const { sets, items } = ITEM_NAMES();
  for (const s of V.SETS) assert.ok(sets.includes(s), s);
  for (const i of V.ITEMS) assert.ok(items.includes(i), i);
});
